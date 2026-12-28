/* Staff's answer to a merchant's CliQ transfer for a plan, and the lock on where that money goes. On a real Postgres:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_plan_test npx vitest run server/diwanPlanRequests.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { payOutcome } from "@/components/planPay";
import { PLANS_DEFAULT, type PlanId } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";

const sent = vi.hoisted(() => [] as { subject: string; text: string }[]);
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => undefined, sendEmailSoon: (m: { subject: string; text: string }) => void sent.push(m), sendEmailBatch: async () => 200 }));
/* every staff member is an owner today (components/diwan/perms.ts); the lock must hold if roles come back */
const as = vi.hoisted(() => ({ role: "" }));
vi.mock("./staff", async (real) => {
  const m = await real<typeof import("./staff")>();
  return { ...m, staffRoute: ((perm, fn, still) => m.staffRoute(perm, (req, me, ctx) => fn(req, as.role ? { ...me, role: as.role as never } : me, ctx), still)) as typeof m.staffRoute };
});

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PASSWORD = "Plan-test-1!";

describe.skipIf(!ok)("a plan's CliQ transfer in Diwan", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  let one = "";
  let two = "";
  const staff = async () => {
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`pr${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.rows[0].id), hash, true);
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  };
  const call = async (route: unknown, method: "GET" | "POST" | "PUT" | "DELETE", body?: object, cookie = one, params: object = {}) => {
    const r = await (route as Record<string, (r: NextRequest, c: object) => Promise<Response>>)[method](
      new NextRequest(`http://${HOST}/api/diwan/x`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.5.0.${++ipN % 250}` }, ...(body ? { body: JSON.stringify(body) } : {}) }),
      { params: Promise.resolve(params) },
    );
    return { status: r.status, body: await r.json() };
  };
  const answerTo = async (id: string, body: object, cookie = one) => call(await import("@/app/api/diwan/plan-requests/[id]/route"), "POST", { myPassword: PASSWORD, ...body }, cookie, { id });
  const rowsOf = async (sql: string, v: unknown[] = []) => (await pool.query(sql, v)).rows;
  const today = storeToday();
  const at = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

  /** A store and its waiting transfer; `now`: the plan it has */
  const ask = async (plan: PlanId, now: { plan: PlanId; paidUntil: string } | null = null) => {
    const k = ++n;
    const shop = String((await rowsOf(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`pr${k}@shop.test`, `+9627${k}`]))[0].id);
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, 'S') ON CONFLICT (account_id) DO NOTHING`, [shop]);
    if (now) await pool.query(`UPDATE shops SET plan = $2, plan_paid_until = $3 WHERE account_id = $1`, [shop, now.plan, now.paidUntil]);
    const reference = `TR-${k}`;
    const id = String((await rowsOf(`INSERT INTO plan_requests (account_id, plan, amount, reference) VALUES ($1, $2, $3, $4) RETURNING id`, [shop, plan, PLANS_DEFAULT.plans[plan].price, reference]))[0].id);
    const gives = payOutcome(PLANS_DEFAULT, { plan: now?.plan ?? null, paidUntil: now?.paidUntil ?? null, planDay: null }, plan, today);
    return { shop, id, reference, until: gives.until, gives };
  };
  const shopNow = async (id: string) => (await rowsOf(`SELECT plan, plan_paid_until::text AS until, plan_since::text AS since, plan_day FROM shops WHERE account_id = $1`, [id]))[0];
  const requestNow = async (id: string) => (await rowsOf(`SELECT status, reason, decided_by, decided_at, payment_id FROM plan_requests WHERE id = $1`, [id]))[0];
  const paid = (shop: string) => rowsOf(`SELECT id, amount::text AS amount, method, reference, months, plan, paid_on::text AS paid_on FROM payments WHERE account_id = $1`, [shop]);
  const bell = (shop: string) => rowsOf(`SELECT kind, params FROM notifications WHERE account_id = $1 ORDER BY id`, [shop]);
  const log = async (shop: string) => (await rowsOf(`SELECT action FROM audit_log WHERE target_type = 'shop' AND target_id = $1 ORDER BY id`, [shop])).map((r) => r.action);

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('plans', 'plan_cliq')`);
    one = await staff();
    two = await staff();
  }, 60_000);
  beforeEach(() => {
    as.role = "";
    sent.length = 0;
  });

  it("is listed with what confirming gives, and gone from the list once answered", async () => {
    const list = await import("@/app/api/diwan/plan-requests/route");
    const a = await ask("pro", { plan: "growth", paidUntil: at(20) });
    const row = async () => (await call(list, "GET")).body.rows.find((r: { id: string }) => r.id === a.id);
    const r = await row();
    expect(r).toMatchObject({ shopId: a.shop, shop: "S", plan: "pro", reference: a.reference, current: { plan: "growth", paidUntil: at(20) }, gives: { kind: "change", until: a.until, credit: a.gives.credit } });
    expect(Number(r.amount)).toBe(PLANS_DEFAULT.plans.pro.price);
    expect(a.gives.credit).toBeGreaterThan(0);
    expect(JSON.stringify(r)).not.toContain("@shop.test");
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    expect(await row()).toBeUndefined();
    expect(await shopNow(a.shop)).toMatchObject({ plan: "pro", until: a.until, since: today });
  });

  it("confirmed: one payment, the plan, the log and the merchant's bell, all linked", async () => {
    const a = await ask("basic");
    expect(await answerTo(a.id, { confirm: true, until: a.until })).toEqual({ status: 200, body: { result: "ok" } });
    const [p, ...more] = await paid(a.shop);
    expect(more).toEqual([]);
    expect(p).toMatchObject({ method: "cliq", reference: a.reference, months: 1, plan: "basic", paid_on: today });
    expect(Number(p.amount)).toBe(PLANS_DEFAULT.plans.basic.price);
    expect(await shopNow(a.shop)).toMatchObject({ plan: "basic", until: a.until, since: today, plan_day: a.gives.planDay });
    expect(await requestNow(a.id)).toMatchObject({ status: "received", payment_id: p.id });
    expect(await log(a.shop)).toEqual(["shop.plan", "shop.payment"]);
    expect((await bell(a.shop)).map((x) => x.kind)).toEqual(["paymentReceived"]);
  });

  it("a renewal goes on from the last paid day and keeps the day the plan began", async () => {
    const a = await ask("growth", { plan: "growth", paidUntil: at(5) });
    await pool.query(`UPDATE shops SET plan_since = '2026-01-05' WHERE account_id = $1`, [a.shop]);
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    expect(await shopNow(a.shop)).toMatchObject({ plan: "growth", until: a.until, since: "2026-01-05" });
    expect(a.until > at(30)).toBe(true);
  });

  it("pressed twice, or by two staff at the same moment: one payment", async () => {
    const a = await ask("basic");
    const go = { confirm: true, until: a.until };
    expect((await answerTo(a.id, go)).status).toBe(200);
    expect(await answerTo(a.id, { ...go, again: true })).toEqual({ status: 409, body: { result: "decided", status: "received" } });
    const b = await ask("growth");
    const all = await Promise.all([one, two, one, two].map((who) => answerTo(b.id, { confirm: true, until: b.until, again: true }, who)));
    expect(all.map((r) => r.body.result).sort()).toEqual(["decided", "decided", "decided", "ok"]);
    for (const x of [a, b]) {
      expect(await paid(x.shop)).toHaveLength(1);
      expect(await bell(x.shop)).toHaveLength(1);
      expect((await shopNow(x.shop)).until).toBe(x.until);
    }
  });

  it("confirmed and refused at the same moment: only one of the two happens", async () => {
    const a = await ask("basic");
    const [c, r] = await Promise.all([answerTo(a.id, { confirm: true, until: a.until }), answerTo(a.id, { refuse: true, reason: "No such transfer" }, two)]);
    expect([c.status, r.status].sort()).toEqual([200, 409]);
    expect(await paid(a.shop)).toHaveLength(c.status === 200 ? 1 : 0);
    expect((await requestNow(a.id)).status).toBe(c.status === 200 ? "received" : "refused");
    /* a refusal's email goes after the answer: waited for, so it never lands in the next test */
    if (r.status === 200) await vi.waitFor(() => expect(sent).toHaveLength(1));
  });

  it("refused: the reason to the merchant in his bell and email, nothing paid; after a confirm it is too late", async () => {
    const a = await ask("growth");
    expect((await answerTo(a.id, { refuse: true, reason: "abc" })).body).toEqual({ result: "reason-needed" });
    expect(await answerTo(a.id, { refuse: true, reason: "No transfer with this number arrived" })).toEqual({ status: 200, body: { result: "ok" } });
    expect(await requestNow(a.id)).toMatchObject({ status: "refused", reason: "No transfer with this number arrived", payment_id: null });
    expect(await bell(a.shop)).toEqual([{ kind: "planPaymentRefused", params: { plan: "growth", reason: "No transfer with this number arrived" } }]);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(sent[0])).toContain("No transfer with this number arrived");
    expect(JSON.stringify(sent[0])).toContain("/settings/plan");
    expect(await paid(a.shop)).toEqual([]);
    expect((await shopNow(a.shop)).plan).toBeNull();
    expect(await log(a.shop)).toEqual(["shop.payment_refused"]);
    expect(await answerTo(a.id, { confirm: true, until: a.until })).toEqual({ status: 409, body: { result: "decided", status: "refused" } });
    const b = await ask("basic");
    await answerTo(b.id, { confirm: true, until: b.until });
    expect(await answerTo(b.id, { refuse: true, reason: "Changed my mind" })).toEqual({ status: 409, body: { result: "decided", status: "received" } });
    expect((await shopNow(b.shop)).plan).toBe("basic");
  });

  it("a wrong or missing password, a half answer, or no sign-in changes nothing", async () => {
    const a = await ask("basic");
    const go = { confirm: true, until: a.until };
    expect(await answerTo(a.id, { ...go, myPassword: "wrong" })).toEqual({ status: 403, body: { result: "password", why: "wrong" } });
    expect(await answerTo(a.id, { ...go, myPassword: undefined })).toEqual({ status: 403, body: { result: "password", why: "missing" } });
    expect(await answerTo(a.id, { refuse: true, reason: "No such transfer", myPassword: "wrong" })).toMatchObject({ status: 403 });
    for (const bad of [{}, { confirm: true }, { ...go, refuse: true, reason: "Both at once" }, { ...go, until: "soon" }]) expect((await answerTo(a.id, bad)).status).toBe(400);
    expect((await answerTo(a.id, go, "")).status).toBe(401);
    for (const id of ["0", "x", "999999999"]) expect((await answerTo(id, go)).status).toBe(404);
    expect((await requestNow(a.id)).status).toBe("waiting");
    expect(await paid(a.shop)).toEqual([]);
    expect(await bell(a.shop)).toEqual([]);
  });

  it("the date changed since it was shown: nothing saved, and the new one told", async () => {
    const a = await ask("growth");
    await pool.query(`UPDATE shops SET plan = 'growth', plan_paid_until = $2 WHERE account_id = $1`, [a.shop, at(10)]);
    const r = await answerTo(a.id, { confirm: true, until: a.until });
    expect(r).toMatchObject({ status: 409, body: { result: "changed" } });
    expect(r.body.until > a.until).toBe(true);
    expect(await paid(a.shop)).toEqual([]);
    expect((await shopNow(a.shop)).until).toBe(at(10));
    expect((await answerTo(a.id, { confirm: true, until: r.body.until })).status).toBe(200);
    expect((await shopNow(a.shop)).until).toBe(r.body.until);
  });

  it("its number is on a recorded payment already: asked about, saved only when it is another", async () => {
    const a = await ask("basic");
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on) VALUES ($1, 1, 'bank', $2, $3)`, [a.shop, ` ${a.reference.toLowerCase()} `, today]);
    const go = { confirm: true, until: a.until };
    expect(await answerTo(a.id, go)).toEqual({ status: 409, body: { result: "same-payment", other: false } });
    expect((await requestNow(a.id)).status).toBe("waiting");
    expect((await shopNow(a.shop)).plan).toBeNull();
    expect((await answerTo(a.id, { ...go, again: true })).status).toBe(200);
    expect(await paid(a.shop)).toHaveLength(2);
  });

  it("another store's payment has that number: asked about too", async () => {
    const [a, b] = [await ask("basic"), await ask("basic")];
    await pool.query(`UPDATE plan_requests SET reference = (SELECT reference FROM plan_requests WHERE id = $2) WHERE id = $1`, [b.id, a.id]);
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    expect(await answerTo(b.id, { confirm: true, until: b.until })).toEqual({ status: 409, body: { result: "same-payment", other: true } });
    expect((await shopNow(b.shop)).plan).toBeNull();
    expect(await paid(b.shop)).toEqual([]);
  });

  it("where the money goes: only an owner, only after his password, whole or in part, locked again by the save", async () => {
    const settings = await import("@/app/api/diwan/settings/route");
    const unlock = await import("@/app/api/diwan/settings/unlock/route");
    const [value, thief] = [{ cliq: "BASTAH1", name: "Bastah Co" }, { cliq: "THIEF", name: "Someone" }];
    const kept = async () => (await import("./settings")).readSetting("plan_cliq");
    const put = async (body: object, cookie = one) => call(settings, "PUT", { key: "plan_cliq", was: await kept(), ...body }, cookie);
    for (const body of [{ value }, { part: { cliq: "THIEF" } }]) expect(await put(body)).toEqual({ status: 403, body: { result: "locked" } });
    expect(await call(unlock, "POST", { password: "wrong", for: "plan_cliq" })).toEqual({ status: 403, body: { result: "wrong" } });
    expect((await put({ value })).body).toEqual({ result: "locked" });
    expect((await call(unlock, "POST", { password: PASSWORD, for: "plan_cliq" })).status).toBe(200);
    /* the unlock is this sign-in's own */
    expect((await put({ value: thief }, two)).body).toEqual({ result: "locked" });
    expect((await put({ value: { cliq: "has space", name: "x" } })).status).toBe(400);
    expect(await put({ value })).toEqual({ status: 200, body: { result: "ok", value } });
    expect((await put({ value: thief })).body).toEqual({ result: "locked" });
    /* saved unchanged: locked again too */
    await call(unlock, "POST", { password: PASSWORD, for: "plan_cliq" });
    expect((await put({ value })).status).toBe(200);
    expect((await put({ value: thief })).body).toEqual({ result: "locked" });
    /* unlocked, then no longer an owner */
    await call(unlock, "POST", { password: PASSWORD, for: "plan_cliq" });
    as.role = "support";
    for (const body of [{ value: thief }, { part: { cliq: "THIEF" } }]) expect(await put(body)).toEqual({ status: 403, body: { result: "owner-only" } });
    expect((await call(unlock, "POST", { password: PASSWORD, for: "plan_cliq" })).body).toEqual({ result: "owner-only" });
    expect(await kept()).toEqual(value);
    expect((await rowsOf(`SELECT action FROM audit_log WHERE target_id = 'plan_cliq' ORDER BY id DESC LIMIT 6`)).map((r) => r.action)).toEqual(expect.arrayContaining(["settings.cliq_unlock", "settings.cliq_unlock_failed", "settings.change"]));
  });

  it("it is not among the settings anyone can read", async () => {
    const { PUBLIC_KEYS } = await import("@/components/diwan/platformSettings");
    expect(PUBLIC_KEYS as readonly string[]).not.toContain("plan_cliq");
  });
});
