/* Another plan paid for while one runs (server/nextPlan.ts), on a real Postgres. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../nextplan_test npx vitest run server/nextPlan.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { dateText, storeToday } from "@/components/jordanTime";
import { extendPaidUntil, PLANS_DEFAULT, type PlanId } from "@/components/plans";

const mails = vi.hoisted(() => [] as { subject: string; text: string }[]);
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async (e: { subject: string; text: string }) => void mails.push(e), sendEmailSoon: (e: { subject: string; text: string }) => void mails.push(e), sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PASSWORD = "Next-test-1!";

describe.skipIf(!ok)("another plan waits for the one he is on", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let staff = "";
  const today = storeToday();
  const at = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

  const store = async (plan: PlanId | null, until: string | null) => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash, lang) VALUES ('T', $1, $2, 'none', 'en') RETURNING id`, [`np${k}@shop.test`, `+9626${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, 'S') ON CONFLICT (account_id) DO NOTHING`, [id]);
    await pool.query(`UPDATE shops SET slug = $4, setup_done = 9, published = true, plan = $2, plan_paid_until = $3 WHERE account_id = $1`, [id, plan, until, `next-${k}`]);
    return id;
  };
  const row = async (id: string) => (await pool.query(`SELECT plan, plan_paid_until::text AS until, plan_since::text AS since, next_plan, next_months FROM shops WHERE account_id = $1`, [id])).rows[0];
  const post = async (route: unknown, id: string, body: object) => {
    const r = await (route as { POST: (r: NextRequest, c: object) => Promise<Response> }).POST(
      new NextRequest(`http://${HOST}/api/diwan/x`, { method: "POST", headers: { host: HOST, origin: `http://${HOST}`, cookie: staff, "content-type": "application/json", "x-forwarded-for": `10.6.${(++n >> 8) % 250}.${n % 250}` }, body: JSON.stringify({ myPassword: PASSWORD, ...body }) }),
      { params: Promise.resolve({ id }) },
    );
    return { status: r.status, body: await r.json() };
  };
  /** His transfer for a month of `plan`, sent as his page sends it */
  const ask = async (shop: string, plan: PlanId) => {
    const receipt = ((await (await import("./transferReceipts")).keepReceipt(shop, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id;
    return (await import("./planPay")).askPlan(shop, { plan, price: PLANS_DEFAULT.plans[plan].price, reference: `NP-${++n}`, receipt });
  };
  /** The same, confirmed by staff as their page shows it */
  const pay = async (shop: string, plan: PlanId) => {
    const r = await ask(shop, plan);
    if (r.result !== "ok") throw new Error(r.result);
    const offer = (await (await import("./planPay")).planPayInfo(shop)).plans.find((p) => p.id === plan);
    expect(await post(await import("@/app/api/diwan/plan-requests/[id]/route"), r.request.id, { confirm: true, until: offer?.until })).toEqual({ status: 200, body: { result: "ok" } });
    return offer;
  };
  /** The days pass: `days` of them */
  const later = (shop: string, days: number) => pool.query(`UPDATE shops SET plan_paid_until = plan_paid_until - $2::int WHERE account_id = $1`, [shop, days]);
  const open = async (shop: string) => (await pool.query(`SELECT NOT ${(await import("./planEnd")).shutSql("shops")} AS open FROM shops WHERE account_id = $1`, [shop])).rows[0].open;

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await pool.query(`DELETE FROM platform_settings WHERE key = 'plans'`);
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plan_cliq', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ cliq: "BASTAHTEST", name: "Bastah Test" })]);
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`np${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.rows[0].id), hash, true);
    staff = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);
  beforeEach(() => void (mails.length = 0));

  it("bigger or smaller: he keeps his plan to its last day, then the other starts for a month, with no day added or lost", async () => {
    const { planOf } = await import("./plans");
    const { startNextPlans } = await import("./nextPlan");
    for (const [now, to] of [["growth", "pro"], ["pro", "basic"]] as const) {
      const s = await store(now, at(30));
      expect(await pay(s, to)).toMatchObject({ starts: at(31), until: extendPaidUntil(at(30), 1, today) });
      expect(await row(s)).toMatchObject({ plan: now, until: at(30), next_plan: to, next_months: 1 });
      await startNextPlans();
      expect((await planOf(s)).plan).toBe(now);
      /* its last day is today: still the old plan */
      await later(s, 30);
      await startNextPlans();
      expect(await row(s)).toMatchObject({ plan: now, until: today });
      /* the day after: open before the sweep comes, and the other plan after it, once */
      await later(s, 1);
      expect(await open(s)).toBe(true);
      await Promise.all([startNextPlans(), startNextPlans()]);
      expect(await row(s)).toEqual({ plan: to, until: extendPaidUntil(at(-1), 1, at(-1)), since: today, next_plan: null, next_months: null });
      expect(await open(s)).toBe(true);
    }
  });

  it("is told by email and shown on his pages; he is not asked to renew, and can't pay again until it starts", async () => {
    const { planForMerchant } = await import("./plans");
    const { planPayInfo } = await import("./planPay");
    const s = await store("pro", at(2));
    expect((await planForMerchant(s)).renewal?.state).toBe("ending");
    const offer = await pay(s, "basic");
    const next = { plan: "basic", from: at(3), until: offer?.until };
    expect(await planForMerchant(s)).toMatchObject({ plan: "pro", next, renewal: null });
    expect((await planPayInfo(s)).next).toEqual(next);
    await vi.waitFor(() => expect(mails.map((m) => m.text).join()).toContain(`It starts on ${dateText(at(3), "en", "day")}, when your plan now ends.`));
    mails.length = 0;
    await (await import("./planRenewals")).sweepRenewals(new Date(`${today}T12:00:00+03:00`));
    expect((await pool.query(`SELECT 1 FROM notifications WHERE account_id = $1 AND kind IN ('planEnding', 'planClosed')`, [s])).rows).toEqual([]);
    for (const plan of ["pro", "basic", "growth"] as const) expect(await ask(s, plan)).toEqual({ result: "next" });
  });

  it("free days staff give, and take back, move the plan that waits too", async () => {
    const days = await import("@/app/api/diwan/shops/[id]/days/route");
    const s = await store("growth", at(10));
    await pay(s, "pro");
    const { planForMerchant } = await import("./plans");
    expect((await post(days, s, { days: 7, reason: "A gift", until: at(17), was: { plan: "growth", last: at(10) } })).status).toBe(200);
    expect((await planForMerchant(s)).next).toEqual({ plan: "pro", from: at(18), until: extendPaidUntil(at(17), 1, at(17)) });
    expect((await post(days, s, { back: true, days: 7, reason: "By mistake", until: at(10), was: { plan: "growth", last: at(17) } })).status).toBe(200);
    expect((await planForMerchant(s)).next?.from).toBe(at(11));
  });

  it("starts at once when his plan ended or he has none", async () => {
    for (const [plan, until] of [["growth", at(-3)], [null, null]] as const) {
      const s = await store(plan, until);
      expect(await pay(s, "pro")).toMatchObject({ starts: null });
      expect(await row(s)).toMatchObject({ plan: "pro", since: today, next_plan: null });
    }
  });

  it("staff can't leave a plan without a last day while another waits for it; taking the plan away takes both", async () => {
    const route = await import("@/app/api/diwan/shops/[id]/plan/route");
    const s = await store("growth", at(10));
    await pay(s, "pro");
    const was = { plan: "growth", paidUntil: at(10), next: "pro" };
    expect(await post(route, s, { plan: "growth", paidUntil: null, was })).toEqual({ status: 409, body: { result: "next" } });
    expect((await post(route, s, { plan: null, paidUntil: null, was })).status).toBe(200);
    expect(await row(s)).toMatchObject({ plan: null, next_plan: null, next_months: null });
  });

  it("two staff at once: a plan paid for since the form opened is never wiped or given twice by it", async () => {
    const route = await import("@/app/api/diwan/shops/[id]/plan/route");
    for (const to of [{ plan: null, paidUntil: null }, { plan: "pro", paidUntil: at(30) }]) {
      const s = await store("growth", at(10));
      /* what the form of the first showed, before the second confirmed the transfer */
      const was = { plan: "growth", paidUntil: at(10), next: null };
      await pay(s, "pro");
      expect(await post(route, s, { ...to, was })).toMatchObject({ status: 409, body: { result: "changed", next: "pro" } });
      expect(await row(s)).toMatchObject({ plan: "growth", until: at(10), next_plan: "pro", next_months: 1 });
    }
  });

  it("a last day typed wrong never uses up the plan that waits; yesterday starts it now, for its whole month", async () => {
    const route = await import("@/app/api/diwan/shops/[id]/plan/route");
    const { startNextPlans } = await import("./nextPlan");
    const s = await store("growth", at(10));
    await pay(s, "pro");
    const was = { plan: "growth", paidUntil: at(10), next: "pro" };
    for (const day of [at(-355), at(-2)]) expect(await post(route, s, { plan: "growth", paidUntil: day, was })).toEqual({ status: 409, body: { result: "next-past" } });
    await startNextPlans();
    expect(await row(s)).toMatchObject({ plan: "growth", until: at(10), next_plan: "pro" });
    expect((await post(route, s, { plan: "growth", paidUntil: at(-1), was })).status).toBe(200);
    await startNextPlans();
    expect(await row(s)).toMatchObject({ plan: "pro", since: today, until: extendPaidUntil(at(-1), 1, at(-1)), next_plan: null });
  });

  it("taking the plan away leaves in the activity log that a paid one went with it", async () => {
    const s = await store("growth", at(10));
    await pay(s, "pro");
    expect((await post(await import("@/app/api/diwan/shops/[id]/plan/route"), s, { plan: null, paidUntil: null, was: { plan: "growth", paidUntil: at(10), next: "pro" } })).status).toBe(200);
    const { rows } = await pool.query(`SELECT meta FROM audit_log WHERE action = 'shop.plan' AND target_id = $1 ORDER BY id DESC LIMIT 1`, [s]);
    expect(rows[0].meta).toMatchObject({ before: { plan: "growth", nextPlan: "pro" }, after: { plan: null } });
  });

  it("free days taken back to today don't say that the store closes: his paid plan starts tomorrow", async () => {
    const { takeDays } = await import("./extraDays");
    const { planOf } = await import("./plans");
    const s = await store("growth", at(5));
    expect(takeDays(await planOf(s), 5, 5, true)).toMatchObject({ until: today, ends: "store" });
    await pay(s, "pro");
    expect(takeDays(await planOf(s), 5, 5, true)).toMatchObject({ until: today, ends: null });
  });

  it("the activity log says which plan waits and its first day", async () => {
    const s = await store("growth", at(10));
    await pay(s, "pro");
    const { rows } = await pool.query(`SELECT meta FROM audit_log WHERE action = 'shop.plan' AND target_id = $1`, [s]);
    expect(rows).toHaveLength(1);
    expect(rows[0].meta.after).toMatchObject({ plan: "growth", paidUntil: at(10), nextPlan: "pro", nextFrom: at(11) });
  });
});
