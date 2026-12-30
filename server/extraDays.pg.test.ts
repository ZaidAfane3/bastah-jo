/* Free days staff give one store (server/extraDays.ts, app/api/diwan/shops/[id]/days), on a real Postgres. It writes rows,
   so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database
   on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_extradays_test npx vitest run server/extraDays.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { payOutcome } from "@/components/planPay";
import { PLANS_DEFAULT, type PlanId, type PlansSetting } from "@/components/plans";
import { REQUEST_KEY } from "@/components/sendChange";
import { storeToday } from "@/components/jordanTime";

const mails = vi.hoisted(() => [] as { to?: string; subject: string; text?: string }[]);
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async (e: { subject: string }) => void mails.push(e),
  sendEmailSoon: (e: { subject: string }) => void mails.push(e),
  sendEmailBatch: async () => 200,
}));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const HOST = "localhost:3999";
const PASSWORD = "Plans-test-1!";
const products = (n: number, from = 1) => Array.from({ length: n }, (_, i) => ({ id: from + i, name: `P${from + i}`, price: 5, unlimited: true, quantity: 500, kind: "physical" }));

describe.skipIf(!ok)("free days for one store on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let staffCookie = "";
  let ipN = 0;

  const setPlans = async (s: Partial<PlansSetting> = {}) =>
    void (await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...PLANS_DEFAULT, ...s })]));

  const req = (path: string, method = "GET", body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.1.${Math.floor(++ipN / 250)}.${ipN % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const cookieOf = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");

  /* an open store with pickup and cash, and `list` for its products */
  async function store(plan: PlanId | null = null, list: unknown[] = products(1)) {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`t${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const slug = `shop-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $3, 9, true, $4)
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $3, published = true, plan = $4`,
      [id, slug, slug, plan],
    );
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", list], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug, email: `t${k}@example.test` };
  }
  let who = 0;
  const order = async (slug: string) => {
    const { placeStoreOrder } = await import("./storeOrders");
    const p = String(1_000_000 + (++who % 8_999_999));
    return placeStoreOrder(slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Test Person", phone: `079${p}`, email: `c${p}@example.test`, fulfil: "pickup", pay: "cash" }, lang: "en" });
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const { hashPassword } = await import("./auth");
    const hash = await hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`s${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    const { startStaffSession } = await import("./staff");
    expect(await startStaffSession(res, req("/"), String(s.rows[0].id), hash, true)).toBe(true);
    staffCookie = cookieOf(res);
  }, 60_000);
  beforeEach(() => setPlans());
  afterAll(() => setPlans());

  const one = async (sql: string, args: unknown[] = []) => (await pool.query(sql, args)).rows[0];
  const plus = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
  const real = (k: number) => plus(storeToday(), k);
  const paidTo = (id: string, until: string | null, day: number | null = null) => pool.query(`UPDATE shops SET plan_paid_until = $2::date, plan_day = $3 WHERE account_id = $1`, [id, until, day]);
  /* its last free order came `d` days ago */
  const freeAt = (id: string, d: number) => pool.query(`UPDATE shops SET free_used_at = now() - make_interval(days => $2), free_used_of = 5 WHERE account_id = $1`, [id, d]);
  const row = (id: string) => one(`SELECT plan, plan_paid_until::text AS until, plan_day, free_until, free_paused_told, free_untold FROM shops WHERE account_id = $1`, [id]);
  const transfer = (id: string, sent: string | null = null) => pool.query(`INSERT INTO plan_requests (account_id, plan, amount, reference, created_at) VALUES ($1, 'growth', 19.99, $2, COALESCE($3::timestamptz, now()))`, [id, `TR-${++n}`, sent]);
  const bell = async (id: string) => (await pool.query(`SELECT kind, params FROM notifications WHERE account_id = $1 ORDER BY id`, [id])).rows as { kind: string; params: Record<string, unknown> }[];
  const log = async (id: string) => (await pool.query(`SELECT action, reason, meta FROM audit_log WHERE target_id = $1 AND action LIKE 'shop.%' ORDER BY id`, [id])).rows;
  const payments = async () => (await one(`SELECT count(*)::int AS n, COALESCE(sum(amount), 0)::text AS total FROM payments`)) as { n: number; total: string };

  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
  const ask = async (id: string, days: number | string, cookie = staffCookie) => {
    const r = await (await import("@/app/api/diwan/shops/[id]/days/route")).GET(req(`/api/diwan/shops/${id}/days?days=${days}`, "GET", undefined, cookie), ctx(id));
    return { status: r.status, ...(await r.json()) };
  };
  const last = async (id: string) => {
    const { planOf } = await import("./plans");
    const { lastOf } = await import("./extraDays");
    const p = await planOf(id);
    return { plan: p.given ? p.plan : null, last: lastOf(p) };
  };
  const send = async (id: string, body: object, cookie = staffCookie, key = "") => {
    const r0 = req(`/api/diwan/shops/${id}/days`, "POST", body, cookie);
    if (key) r0.headers.set(REQUEST_KEY, key);
    const r = await (await import("@/app/api/diwan/shops/[id]/days/route")).POST(r0, ctx(id));
    return { status: r.status, ...(await r.json()) };
  };
  /* as the panel does it: the date asked for first, then sent back with what the store was */
  const give = async (id: string, days: number, more: object = {}) => {
    const { until } = await ask(id, days);
    return send(id, { days, until, reason: "Opening trouble", was: await last(id), myPassword: PASSWORD, ...more });
  };
  const mailed = async (s: { email: string }, count: number) => {
    const his = () => mails.filter((m) => m.to === s.email);
    await vi.waitFor(() => expect(his().length).toBe(count));
    return his();
  };

  it("a plan still paid: the days go on its last day, the merchant is told once in the bell and by email, and no payment is made", async () => {
    const s = await store("growth");
    await paidTo(s.id, real(10));
    const before = await payments();
    expect(await ask(s.id, 7)).toEqual({ status: 200, result: "ok", days: 7, from: real(10), until: real(17), fromToday: false, back: null });
    expect(await give(s.id, 7)).toEqual({ status: 200, result: "ok" });
    /* the date shown is the date saved, and the plan's day of the month is that day's */
    expect(await row(s.id)).toMatchObject({ plan: "growth", until: real(17), plan_day: Number(real(17).slice(8)) });
    expect(await bell(s.id)).toEqual([{ kind: "extraDays", params: { days: 7, until: real(17), plan: "growth" } }]);
    const [mail] = await mailed(s, 1);
    const { extraDaysEmail } = await import("./emailWords");
    expect(mail).toMatchObject(extraDaysEmail("ar", { days: 7, until: real(17), plan: "growth", back: "" }));
    expect(await payments()).toEqual(before);
    expect(await log(s.id)).toMatchObject([{ action: "shop.days", reason: "Opening trouble", meta: { days: 7, plan: "growth", before: { lastDay: real(10) }, after: { lastDay: real(17) } } }]);
    /* the store's page: in its plan history as free days, never among its payments */
    const page = await (await (await import("@/app/api/diwan/shops/[id]/route")).GET(req(`/api/diwan/shops/${s.id}`, "GET", undefined, staffCookie), ctx(s.id))).json();
    expect(page.planHistory).toMatchObject({ count: 1, rows: [{ action: "shop.days", reason: "Opening trouble", detail: { count: 7, changes: [{ field: "lastDay", from: real(10), to: real(17) }] } }] });
    expect(page.payments).toMatchObject({ count: 0, rows: [] });
    expect(page.plan.paidUntil).toBe(real(17));
  });

  it("a plan that ended: the days count from today and the store opens again; not said of one that stays closed for another reason", async () => {
    const { ordersPaused, planEnded, planOf } = await import("./plans");
    const s = await store("basic");
    await paidTo(s.id, real(-20));
    expect(planEnded(await planOf(s.id))).toBe(true);
    expect(await order(s.slug)).not.toMatchObject({ status: 200 });
    expect(await ask(s.id, 7)).toMatchObject({ from: real(-20), until: real(7), fromToday: true, back: "store" });
    expect((await give(s.id, 7)).status).toBe(200);
    expect(ordersPaused(await planOf(s.id))).toBe(false);
    expect(await order(s.slug)).toMatchObject({ status: 200 });
    expect((await bell(s.id))[0]).toEqual({ kind: "extraDays", params: { days: 7, until: real(7), plan: "basic", back: "store" } });
    for (const why of ["status = 'suspended'", "paused = true", "published = false"]) {
      const x = await store("basic");
      await paidTo(x.id, real(-20));
      await pool.query(`UPDATE shops SET ${why} WHERE account_id = $1`, [x.id]);
      expect(await ask(x.id, 7)).toMatchObject({ until: real(7), fromToday: true, back: null });
      expect((await give(x.id, 7)).status).toBe(200);
      expect((await bell(x.id))[0].params).toEqual({ days: 7, until: real(7), plan: "basic" });
    }
  });

  it("the plan's day of the month is the new last day's: a renewal after it ends on that day, not on the old one's", async () => {
    const s = await store("growth");
    /* paid to the 31st, kept through February (plan_day 31) */
    await paidTo(s.id, "2031-02-21", 31);
    expect((await give(s.id, 7)).status).toBe(200);
    const r = await row(s.id);
    expect(r).toMatchObject({ until: "2031-02-28", plan_day: 28 });
    expect(payOutcome(PLANS_DEFAULT, { plan: "growth", paidUntil: r.until, planDay: r.plan_day }, "growth", "2031-02-01")).toMatchObject({ kind: "renew", until: "2031-03-28" });
  });

  it("a transfer sent before or after the days, confirmed later: its month starts from the new last day", async () => {
    const { POST } = await import("@/app/api/diwan/plan-requests/[id]/route");
    const { planEnded, planOf } = await import("./plans");
    /* [last day, when he sent it] : waiting for a plan near its end, and sent late, after it closed */
    for (const [until, sent] of [[real(2), null], [real(-5), `${real(-1)}T10:00:00Z`]] as const) {
      const s = await store("growth");
      await paidTo(s.id, until);
      await transfer(s.id, sent);
      expect((await give(s.id, 7)).status).toBe(200);
      const to = until > real(0) ? plus(until, 7) : real(7);
      expect((await row(s.id)).until).toBe(to);
      expect(planEnded(await planOf(s.id))).toBe(false);
      const id = String((await one(`SELECT id FROM plan_requests WHERE account_id = $1`, [s.id])).id);
      const gives = payOutcome(PLANS_DEFAULT, { plan: "growth", paidUntil: to, planDay: Number(to.slice(8)) }, "growth", storeToday());
      const r = await POST(req(`/api/diwan/plan-requests/${id}`, "POST", { confirm: true, until: gives.until, myPassword: PASSWORD }, staffCookie), { params: Promise.resolve({ id }) });
      expect(await r.json()).toMatchObject({ result: "ok" });
      expect((await row(s.id)).until).toBe(gives.until);
      expect(gives.until > plus(to, 27)).toBe(true);
    }
  });

  it("a store open only because its renewal is checked: the transfer is answered first, so the days it waited are not given away", async () => {
    const s = await store("growth");
    await paidTo(s.id, real(-20));
    await transfer(s.id, `${real(-21)}T10:00:00Z`);
    expect(await ask(s.id, 7)).toEqual({ status: 409, result: "waiting" });
    expect(await give(s.id, 7, { until: real(7) })).toEqual({ status: 409, result: "waiting" });
    expect((await row(s.id)).until).toBe(real(-20));
    const id = String((await one(`SELECT id FROM plan_requests WHERE account_id = $1`, [s.id])).id);
    const { until } = payOutcome(PLANS_DEFAULT, { plan: "growth", paidUntil: real(-20), planDay: Number(real(-20).slice(8)), sentInTime: true }, "growth", storeToday());
    const { POST } = await import("@/app/api/diwan/plan-requests/[id]/route");
    const r = await POST(req(`/api/diwan/plan-requests/${id}`, "POST", { confirm: true, until, myPassword: PASSWORD }, staffCookie), { params: Promise.resolve({ id }) });
    expect([r.status, await r.json()]).toMatchObject([200, { result: "ok" }]);
    expect((await give(s.id, 7)).status).toBe(200);
    expect((await row(s.id)).until).toBe(plus(until, 7));
  });

  it("a store choosing a plan: its own days go on, to the end of the new last day in Jordan, whatever Diwan's number becomes", async () => {
    const { planForMerchant } = await import("./plans");
    const s = await store();
    await freeAt(s.id, 1);
    /* 3 days from yesterday: the day after tomorrow */
    expect(await ask(s.id, 7)).toMatchObject({ status: 200, from: real(2), until: real(9), fromToday: false, back: null });
    expect(await give(s.id, 7)).toMatchObject({ status: 200 });
    const end = (await row(s.id)).free_until as Date;
    expect(end.toISOString()).toBe(new Date(Date.parse(`${real(10)}T00:00:00+03:00`) - 1_000).toISOString());
    expect((await planForMerchant(s.id)).free).toMatchObject({ done: true, paused: false, endsAt: end.toISOString() });
    expect(await bell(s.id)).toEqual([{ kind: "extraDays", params: { days: 7, until: real(9) } }]);
    await setPlans({ chooseDays: 1 });
    expect((await planForMerchant(s.id)).free).toMatchObject({ endsAt: end.toISOString(), paused: false });
    await setPlans({ chooseDays: 60 });
    expect((await planForMerchant(s.id)).free!.endsAt! > end.toISOString()).toBe(true);
    /* another store keeps Diwan's days */
    await setPlans();
    const other = await store();
    await freeAt(other.id, 4);
    expect((await planForMerchant(other.id)).free?.paused).toBe(true);
  });

  it("a store paused for having no plan: its orders start again at once, it is in the right list, and it pauses and is told again when they end", async () => {
    const { freePausedSql, sweepFreeStarts } = await import("./freeStart");
    const pausedSql = async (id: string) => (await one(`SELECT ${freePausedSql(PLANS_DEFAULT, "s")} AS p FROM shops s WHERE account_id = $1`, [id])).p;
    const { GET: plans } = await import("@/app/api/diwan/plans/route");
    const s = await store();
    await freeAt(s.id, 10);
    await sweepFreeStarts();
    expect((await bell(s.id)).map((x) => x.kind)).toEqual(["freePaused"]);
    expect(await order(s.slug)).not.toMatchObject({ status: 200 });
    expect(await ask(s.id, 7)).toMatchObject({ from: real(-7), until: real(7), fromToday: true, back: "orders" });
    expect((await give(s.id, 7)).status).toBe(200);
    expect(await pausedSql(s.id)).toBe(false);
    expect(await order(s.slug)).toMatchObject({ status: 200 });
    const listed = async (state: string) => (await (await plans(req(`/api/diwan/plans?state=${state}&q=${s.slug}`, "GET", undefined, staffCookie))).json()).rows.length;
    expect([await listed("choosing"), await listed("paused")]).toEqual([1, 0]);
    await sweepFreeStarts();
    expect((await bell(s.id)).map((x) => [x.kind, x.params.back])).toEqual([["freePaused", undefined], ["extraDays", "orders"], ["orderPlaced", undefined]]);
    /* the days given end */
    await pool.query(`UPDATE shops SET free_until = now() - interval '1 minute' WHERE account_id = $1`, [s.id]);
    expect(await pausedSql(s.id)).toBe(true);
    await sweepFreeStarts();
    expect((await bell(s.id)).filter((x) => x.kind === "freePaused")).toHaveLength(2);
  });

  it("a store with no plan whose transfer is confirmed after the days were given: its month starts that day, as always", async () => {
    const s = await store();
    await freeAt(s.id, 10);
    await transfer(s.id);
    expect((await give(s.id, 14)).status).toBe(200);
    const id = String((await one(`SELECT id FROM plan_requests WHERE account_id = $1`, [s.id])).id);
    const gives = payOutcome(PLANS_DEFAULT, { plan: null, paidUntil: null, planDay: null }, "growth", storeToday());
    const { POST } = await import("@/app/api/diwan/plan-requests/[id]/route");
    expect((await POST(req(`/api/diwan/plan-requests/${id}`, "POST", { confirm: true, until: gives.until, myPassword: PASSWORD }, staffCookie), { params: Promise.resolve({ id }) })).status).toBe(200);
    expect(await row(s.id)).toMatchObject({ plan: "growth", until: gives.until });
  });

  it("not for a plan with no last day, nor before the free orders are used", async () => {
    const open = await store("growth");
    const fresh = await store();
    for (const [s, why] of [[open, "no-date"], [fresh, "not-started"]] as const) {
      expect(await ask(s.id, 7)).toEqual({ status: 409, result: why });
      expect(await send(s.id, { days: 7, until: real(7), reason: "Opening trouble", was: await last(s.id), myPassword: PASSWORD })).toEqual({ status: 409, result: why });
      expect(await row(s.id)).toMatchObject({ until: null, free_until: null });
      expect(await bell(s.id)).toEqual([]);
    }
  });

  it("sent twice under one key: given once, told once; with no key the repeat is refused", async () => {
    const s = await store("growth");
    await paidTo(s.id, real(10));
    const b = { days: 7, until: real(17), reason: "Opening trouble", was: await last(s.id), myPassword: PASSWORD };
    const keyed = () => send(s.id, b, staffCookie, `days-${s.id}-000000`);
    expect(await Promise.all([keyed(), keyed()])).toEqual([{ status: 200, result: "ok" }, { status: 200, result: "ok" }]);
    expect(await keyed()).toEqual({ status: 200, result: "ok" });
    expect(await send(s.id, b)).toEqual({ status: 409, result: "changed" });
    expect((await row(s.id)).until).toBe(real(17));
    expect(await bell(s.id)).toHaveLength(1);
    expect(await log(s.id)).toHaveLength(1);
    /* a store with no plan too */
    const f = await store();
    await freeAt(f.id, 1);
    const fb = { ...b, until: real(9), was: await last(f.id) };
    expect((await send(f.id, fb)).status).toBe(200);
    expect(await send(f.id, fb)).toEqual({ status: 409, result: "changed" });
  });

  it("refused: signed out, a wrong password, no reason, another number of days, a plan changed meanwhile, another date", async () => {
    const s = await store("growth");
    await paidTo(s.id, real(10));
    const b = { days: 7, until: real(17), reason: "Opening trouble", was: await last(s.id), myPassword: PASSWORD };
    expect((await send(s.id, b, "")).status).toBe(401);
    expect((await ask(s.id, 7, "")).status).toBe(401);
    expect(await send(s.id, { ...b, myPassword: "nope" })).toMatchObject({ status: 403, result: "password", why: "wrong" });
    expect(await send(s.id, { ...b, myPassword: undefined })).toMatchObject({ status: 403, result: "password", why: "missing" });
    expect(await send(s.id, { ...b, reason: "no" })).toEqual({ status: 400, result: "reason-needed" });
    for (const days of [0, -7, 91, 1.5, "7x", null]) expect(await send(s.id, { ...b, days })).toEqual({ status: 400, result: "invalid" });
    for (const days of ["0", "91", "1.5", ""]) expect(await ask(s.id, days)).toEqual({ status: 400, result: "invalid" });
    expect(await send(s.id, { ...b, was: { plan: "basic", last: real(10) } })).toEqual({ status: 409, result: "changed" });
    expect(await send(s.id, { ...b, was: { plan: "growth", last: real(9) } })).toEqual({ status: 409, result: "changed" });
    expect(await send(s.id, { ...b, until: real(18) })).toEqual({ status: 409, result: "date", until: real(17) });
    expect((await row(s.id)).until).toBe(real(10));
    expect([await bell(s.id), await log(s.id)]).toEqual([[], []]);
    expect(mails.filter((m) => m.to === s.email)).toEqual([]);
  });

  const most = async (id: string) => (await (await (await import("@/app/api/diwan/shops/[id]/days/route")).GET(req(`/api/diwan/shops/${id}/days?back=1`, "GET", undefined, staffCookie), ctx(id))).json()).most as number;
  const look = async (id: string, days: number) => {
    const r = await (await import("@/app/api/diwan/shops/[id]/days/route")).GET(req(`/api/diwan/shops/${id}/days?back=1&days=${days}`, "GET", undefined, staffCookie), ctx(id));
    return { status: r.status, ...(await r.json()) };
  };
  const take = async (id: string, days: number, more: object = {}, key = "") => send(id, { back: true, days, until: (await look(id, days)).until ?? "", reason: "Typed 90 for 9", was: await last(id), myPassword: PASSWORD, ...more }, staffCookie, key);

  it("taken back from a plan: never a day he paid for, the merchant is not told, and the history has the line", async () => {
    const s = await store("growth");
    await paidTo(s.id, real(10));
    expect(await most(s.id)).toBe(0);
    expect(await take(s.id, 1)).toEqual({ status: 409, result: "too-many", most: 0 });
    await give(s.id, 90);
    await give(s.id, 5);
    await mailed(s, 2);
    const told = await bell(s.id);
    const paid = await payments();
    expect(await most(s.id)).toBe(95);
    expect(await look(s.id, 86)).toEqual({ status: 200, result: "ok", days: 86, from: real(105), until: real(19), ends: null });
    expect(await take(s.id, 96)).toEqual({ status: 409, result: "too-many", most: 95 });
    expect(await take(s.id, 86, { myPassword: "nope" })).toMatchObject({ status: 403 });
    expect(await take(s.id, 86, { reason: "" })).toEqual({ status: 400, result: "reason-needed" });
    expect(await take(s.id, 86, { until: real(20) })).toEqual({ status: 409, result: "date", until: real(19) });
    expect(await take(s.id, 86, { was: { plan: "growth", last: real(10) } })).toEqual({ status: 409, result: "changed" });
    const body = { back: true, days: 86, until: real(19), reason: "Typed 90 for 9", was: await last(s.id), myPassword: PASSWORD };
    const both = await Promise.all([send(s.id, body, staffCookie, "back-1-key-0000001"), send(s.id, body, staffCookie, "back-1-key-0000002")]);
    expect(both.map((r) => r.result).sort()).toEqual(["changed", "ok"]);
    expect(await row(s.id)).toMatchObject({ until: real(19), plan_day: Number(real(19).slice(8)) });
    expect(await take(s.id, 9)).toEqual({ status: 200, result: "ok" });
    expect(await row(s.id)).toMatchObject({ until: real(10) });
    expect(await most(s.id)).toBe(0);
    expect(await bell(s.id)).toEqual(told);
    expect(mails.filter((m) => m.to === s.email).length).toBe(2);
    expect(await payments()).toEqual(paid);
    expect((await log(s.id)).slice(2)).toMatchObject([{ action: "shop.days_back", reason: "Typed 90 for 9", meta: { days: 86, before: { lastDay: real(105) }, after: { lastDay: real(19) } } }, { action: "shop.days_back", meta: { days: 9 } }]);
  });

  it("only days still to come go back, down to today; none after another plan, a date typed by staff, or a plan that ended", async () => {
    const s = await store("growth");
    await paidTo(s.id, real(-3));
    await give(s.id, 9);
    expect(await most(s.id)).toBe(9);
    expect(await look(s.id, 9)).toMatchObject({ until: real(0), ends: "store" });
    await paidTo(s.id, real(4), null);
    expect(await most(s.id)).toBe(4);
    await paidTo(s.id, real(-1));
    expect(await most(s.id)).toBe(0);
    /* given again after it ended: the old ones are over */
    await give(s.id, 7);
    expect(await most(s.id)).toBe(7);
    expect(Number((await one(`SELECT extra_days FROM shops WHERE account_id = $1`, [s.id])).extra_days)).toBe(7);
    const plan = await (await import("@/app/api/diwan/shops/[id]/plan/route")).POST(req(`/api/diwan/shops/${s.id}/plan`, "POST", { plan: "growth", paidUntil: real(20), was: { plan: "growth", paidUntil: real(7) }, myPassword: PASSWORD }, staffCookie), ctx(s.id));
    expect(plan.status).toBe(200);
    expect(await most(s.id)).toBe(0);
  });

  it("once a payment is confirmed nothing given before it goes back: no day he paid for is ever taken", async () => {
    const { POST } = await import("@/app/api/diwan/plan-requests/[id]/route");
    const confirm = async (id: string, plan: PlanId, amount: number) => {
      const was = await row(id);
      const gives = payOutcome(PLANS_DEFAULT, { plan: was.plan, paidUntil: was.until, planDay: was.plan_day }, plan, storeToday());
      const r = await one(`INSERT INTO plan_requests (account_id, plan, amount, reference) VALUES ($1, $2, $3, $4) RETURNING id`, [id, plan, amount, `TB-${++n}`]);
      const res = await POST(req(`/api/diwan/plan-requests/${r.id}`, "POST", { confirm: true, until: gives.until, myPassword: PASSWORD }, staffCookie), ctx(String(r.id)));
      expect(await res.json()).toMatchObject({ result: "ok" });
    };
    for (const [plan, amount] of [["growth", 19.99], ["pro", 39.99]] as const) {
      const s = await store("growth");
      /* given 30 days, 29 of them used by now */
      await paidTo(s.id, real(1));
      await pool.query(`UPDATE shops SET extra_days = 30 WHERE account_id = $1`, [s.id]);
      expect(await most(s.id)).toBe(1);
      await confirm(s.id, plan, amount);
      const { until } = await row(s.id);
      expect(until > real(27)).toBe(true);
      expect(await most(s.id)).toBe(0);
      expect(await take(s.id, 1)).toEqual({ status: 409, result: "too-many", most: 0 });
      expect((await row(s.id)).until).toBe(until);
      /* given after it, they can */
      await give(s.id, 7);
      expect(await take(s.id, 7)).toEqual({ status: 200, result: "ok" });
      expect((await row(s.id)).until).toBe(until);
    }
  });

  it("taken back from a store with no plan: its own days to choose stay, and paused orders pause again only after today", async () => {
    const s = await store();
    await freeAt(s.id, 1);
    const own = (await last(s.id)).last;
    await give(s.id, 90);
    expect(await most(s.id)).toBe(90);
    expect(await take(s.id, 81)).toEqual({ status: 200, result: "ok" });
    expect(await most(s.id)).toBe(9);
    expect(await take(s.id, 9)).toEqual({ status: 200, result: "ok" });
    expect(await last(s.id)).toEqual({ plan: null, last: own });
    expect((await row(s.id)).free_until).toBe(null);
    const late = await store();
    await freeAt(late.id, 20);
    await give(late.id, 90);
    expect(await look(late.id, 90)).toMatchObject({ until: real(0), ends: "orders" });
    expect(await take(late.id, 90)).toEqual({ status: 200, result: "ok" });
    expect(await order(late.slug)).toMatchObject({ status: 200 });
  });

  it("the bell says the days and the last day in both languages", async () => {
    const { serverNotificationText } = await import("@/components/notifications");
    const say = (params: Record<string, string>) => (["en", "ar"] as const).map((l) => serverNotificationText({ id: "1", kind: "extraDays", params, ts: 0, read: false } as never, l));
    expect(say({ days: "7", until: "2027-01-10", plan: "growth", back: "store" })).toEqual([
      "Bastah added 7 days to your plan for free. Its last day is now 10 January 2027. Your store is open again.",
      "أضافت بسطة 7 أيام إلى باقتك مجانًا. آخر يوم فيها الآن هو 10 يناير 2027. عاد متجرك مفتوحًا أمام العملاء.",
    ]);
    expect(say({ days: "14", until: "2027-01-10" })).toEqual([
      "Bastah added 14 days to your time to choose a plan. The last day is now 10 January 2027.",
      "أضافت بسطة 14 يومًا إلى مدتك لاختيار باقة. آخر يوم الآن هو 10 يناير 2027.",
    ]);
  });
});
