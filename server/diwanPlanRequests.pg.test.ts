/* Staff's answer to a merchant's CliQ transfer for a plan, and the lock on where that money goes. On a real Postgres:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_plan_test npx vitest run server/diwanPlanRequests.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { payOutcome } from "@/components/planPay";
import { extendPaidUntil, PLANS_DEFAULT, type PlanId } from "@/components/plans";
import { dateText, storeToday } from "@/components/jordanTime";

const sent = vi.hoisted(() => [] as { to: string; subject: string; text: string }[]);
/* a confirmed plan is emailed too, after its answer: a test on a refusal looks at refusals only */
const refusals = () => sent.filter((m) => /wasn't confirmed|لم يُؤكَّد/.test(m.subject));
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => undefined, sendEmailSoon: (m: { to: string; subject: string; text: string }) => void sent.push(m), sendEmailBatch: async () => 200 }));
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
    const gives = payOutcome({ plan: now?.plan ?? null, paidUntil: now?.paidUntil ?? null, planDay: null }, plan, today);
    return { shop, id, reference, until: gives.until, gives };
  };
  const shopNow = async (id: string) => (await rowsOf(`SELECT plan, plan_paid_until::text AS until, plan_since::text AS since, plan_day, next_plan, next_months FROM shops WHERE account_id = $1`, [id]))[0];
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
    expect(r).toMatchObject({ shopId: a.shop, shop: "S", plan: "pro", reference: a.reference, current: { plan: "growth", paidUntil: at(20) }, gives: { kind: "change", until: a.until, starts: at(21) }, suspended: false });
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [a.shop]);
    expect((await row()).suspended).toBe(true);
    expect(Number(r.amount)).toBe(PLANS_DEFAULT.plans.pro.price);
    expect(JSON.stringify(r)).not.toContain("@shop.test");
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    expect(await row()).toBeUndefined();
    /* the plan he is on goes on, and Growth waits for it to end */
    expect(await shopNow(a.shop)).toMatchObject({ plan: "growth", until: at(20), next_plan: "pro", next_months: 1 });
  });

  it("confirmed: one payment, the plan, the log and the merchant's bell, all linked", async () => {
    const [a, b] = [await ask("basic"), await ask("basic")];
    expect(await answerTo(a.id, { confirm: true, until: a.until })).toEqual({ status: 200, body: { result: "ok" } });
    const [p, ...more] = await paid(a.shop);
    expect(more).toEqual([]);
    expect(p).toMatchObject({ method: "cliq", reference: a.reference, months: 1, plan: "basic", paid_on: today });
    expect(Number(p.amount)).toBe(PLANS_DEFAULT.plans.basic.price);
    expect(await shopNow(a.shop)).toMatchObject({ plan: "basic", until: a.until, since: today, plan_day: a.gives.planDay });
    expect(await requestNow(a.id)).toMatchObject({ status: "received", payment_id: p.id });
    expect(await log(a.shop)).toEqual(["shop.plan", "shop.payment"]);
    expect(await bell(a.shop)).toEqual([{ kind: "paymentReceived", params: { amount: PLANS_DEFAULT.plans.basic.price.toFixed(3), method: "cliq", plan: "basic", until: a.until } }]);
    /* and by email, in his language (Arabic while none is saved): the plan and its last paid day */
    await pool.query(`UPDATE accounts SET lang = 'en' WHERE id = $1`, [b.shop]);
    expect((await answerTo(b.id, { confirm: true, until: b.until })).status).toBe(200);
    const says = (words: string) => sent.filter((m) => m.text.includes(words)).length;
    await vi.waitFor(() => expect([says(`آخر يوم مدفوع هو ${dateText(a.until, "ar", "day")}.`), says(`the Start plan.\nIts last paid day is ${dateText(b.until, "en", "day")}.`)]).toEqual([1, 1]));
  });

  it("a renewal goes on from the last paid day and keeps the day the plan began", async () => {
    const a = await ask("growth", { plan: "growth", paidUntil: at(5) });
    await pool.query(`UPDATE shops SET plan_since = '2026-01-05' WHERE account_id = $1`, [a.shop]);
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    expect(await shopNow(a.shop)).toMatchObject({ plan: "growth", until: a.until, since: "2026-01-05" });
    expect(a.until > at(30)).toBe(true);
  });

  /** A transfer sent on a day `days` from today, at a time in Jordan */
  const sentOn = (id: string, days: number, time: string) => pool.query(`UPDATE plan_requests SET created_at = $2 WHERE id = $1`, [id, `${at(days)}T${time}+03:00`]);

  it("a renewal sent a minute before its last day ended, confirmed after it: from the old last day, once; sent a minute after: from today", async () => {
    const list = await import("@/app/api/diwan/plan-requests/route");
    const row = async (id: string) => (await call(list, "GET")).body.rows.find((r: { id: string }) => r.id === id);
    const { planPayInfo } = await import("./planPay");
    const [intime, late, hand] = [await ask("growth", { plan: "growth", paidUntil: at(-2) }), await ask("growth", { plan: "growth", paidUntil: at(-2) }), await ask("growth", { plan: "growth", paidUntil: at(-2) })];
    await sentOn(intime.id, -2, "23:59:00");
    await sentOn(hand.id, -2, "23:59:00");
    await sentOn(late.id, -1, "00:01:00");
    const [fromOld, fromToday] = [extendPaidUntil(at(-2), 1, at(-2)), extendPaidUntil(null, 1, today)];
    expect(fromOld < fromToday).toBe(true);
    /* the list, the payment page and what is saved say the same day */
    expect([(await row(intime.id)).gives.until, (await row(late.id)).gives.until]).toEqual([fromOld, fromToday]);
    expect((await planPayInfo(intime.shop)).plans.find((p) => p.id === "growth")?.until).toBe(fromOld);
    /* the date of a confirmation day is refused, with the right one */
    expect(await answerTo(intime.id, { confirm: true, until: fromToday })).toMatchObject({ status: 409, body: { result: "changed", until: fromOld } });
    const both = await Promise.all([one, two].map((who) => answerTo(intime.id, { confirm: true, until: fromOld }, who)));
    expect(both.map((r) => r.body.result).sort()).toEqual(["decided", "ok"]);
    expect((await answerTo(intime.id, { confirm: true, until: fromOld })).body.result).toBe("decided");
    expect([await paid(intime.shop), (await shopNow(intime.shop)).until]).toMatchObject([[{ months: 1 }], fromOld]);
    expect((await answerTo(late.id, { confirm: true, until: fromToday })).status).toBe(200);
    expect((await shopNow(late.shop)).until).toBe(fromToday);
    /* the same money recorded by hand on the store's page gives the same day */
    expect((await byHand(hand, { plan: "growth", reference: hand.reference })).status).toBe(200);
    expect([(await shopNow(hand.shop)).until, (await requestNow(hand.id)).status]).toEqual([fromOld, "received"]);
  });

  it("plans that ended are first in the list, longest wait first, however many wait", async () => {
    const list = await import("@/app/api/diwan/plan-requests/route");
    const mine: string[] = [];
    for (const [plan, now, days] of [["growth", { plan: "growth", paidUntil: at(9) }, -9], ["basic", null, -8], ["growth", { plan: "growth", paidUntil: at(-1) }, -1], ["growth", { plan: "growth", paidUntil: at(-3) }, -4], ["growth", { plan: "growth", paidUntil: today }, -7]] as [PlanId, { plan: PlanId; paidUntil: string } | null, number][]) {
      const a = await ask(plan, now);
      await sentOn(a.id, days, "12:00:00");
      mine.push(a.id);
    }
    const rows = (await call(list, "GET")).body.rows.filter((r: { id: string }) => mine.includes(r.id));
    expect(rows.map((r: { id: string; ended: boolean }) => [mine.indexOf(r.id), r.ended])).toEqual([[3, true], [2, true], [0, false], [1, false], [4, false]]);
    await pool.query(`DELETE FROM plan_requests WHERE id = ANY($1)`, [mine]);
  });

  it("pressed twice, or by two staff at the same moment: one payment", async () => {
    const a = await ask("basic");
    const go = { confirm: true, until: a.until };
    expect((await answerTo(a.id, go)).status).toBe(200);
    expect(await answerTo(a.id, { ...go, others: [] })).toEqual({ status: 409, body: { result: "decided", status: "received" } });
    const b = await ask("growth");
    const all = await Promise.all([one, two, one, two].map((who) => answerTo(b.id, { confirm: true, until: b.until }, who)));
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
    if (r.status === 200) await vi.waitFor(() => expect(refusals()).toHaveLength(1));
  });

  it("refused: the reason to the merchant in his bell and email, nothing paid; after a confirm it is too late", async () => {
    const a = await ask("growth");
    expect((await answerTo(a.id, { refuse: true, reason: "abc" })).body).toEqual({ result: "reason-needed" });
    expect(await answerTo(a.id, { refuse: true, reason: "No transfer with this number arrived" })).toEqual({ status: 200, body: { result: "ok" } });
    expect(await requestNow(a.id)).toMatchObject({ status: "refused", reason: "No transfer with this number arrived", payment_id: null });
    expect(await bell(a.shop)).toEqual([{ kind: "planPaymentRefused", params: { plan: "growth", reason: "No transfer with this number arrived" } }]);
    await vi.waitFor(() => expect(refusals()).toHaveLength(1));
    expect(JSON.stringify(refusals()[0])).toContain("No transfer with this number arrived");
    expect(JSON.stringify(refusals()[0])).toContain("/settings/plan");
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
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on) VALUES ($1, 1, 'cash', $2, $3)`, [a.shop, ` ${a.reference.toLowerCase()} `, today]);
    const go = { confirm: true, until: a.until };
    expect(await answerTo(a.id, go)).toEqual({ status: 409, body: { result: "same-payment", payments: [{ id: expect.any(String), other: false, amount: "1.000", paidOn: today, method: "cash", reference: ` ${a.reference.toLowerCase()} `, why: "number", months: null, plan: null }] } });
    expect((await requestNow(a.id)).status).toBe("waiting");
    expect((await shopNow(a.shop)).plan).toBeNull();
    /* only the payments he was shown are passed over */
    expect((await answerTo(a.id, { ...go, others: ["1"], again: true })).body.result).toBe("same-payment");
    expect((await answerTo(a.id, { ...go, others: [(await paid(a.shop))[0].id] })).status).toBe(200);
    expect(await paid(a.shop)).toHaveLength(2);
  });

  it("another store's payment has that number: asked about too", async () => {
    const [a, b] = [await ask("basic"), await ask("basic")];
    await pool.query(`UPDATE plan_requests SET reference = (SELECT reference FROM plan_requests WHERE id = $2) WHERE id = $1`, [b.id, a.id]);
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    expect(await answerTo(b.id, { confirm: true, until: b.until })).toEqual({ status: 409, body: { result: "same-payment", payments: [{ id: (await paid(a.shop))[0].id, other: true, amount: "9.990", paidOn: today, method: "cliq", reference: a.reference, why: "number", months: 1, plan: "basic" }] } });
    expect((await shopNow(b.shop)).plan).toBeNull();
    expect(await paid(b.shop)).toEqual([]);
  });

  /** "Mark as paid" on the store's page: one month of the plan it asked for, unless told */
  const byHand = async (a: { shop: string }, o: object = {}) => {
    const s = await shopNow(a.shop);
    return call(await import("@/app/api/diwan/shops/[id]/payments/route"), "POST", { myPassword: PASSWORD, amount: PLANS_DEFAULT.plans.basic.price, method: "cliq", paidOn: today, months: 1, plan: "basic", was: { plan: s.plan, paidUntil: s.until }, ...o }, one, { id: a.shop });
  };
  const logged = async (shop: string, action: string) => (await rowsOf(`SELECT meta FROM audit_log WHERE target_id = $1 AND target_type = 'shop' AND action = $2 ORDER BY id DESC LIMIT 1`, [shop, action]))[0];

  it("marked as paid by hand: the waiting transfer that is this money closes with it, once", async () => {
    /* no number typed; its number in Arabic digits, in groups */
    const [a, b] = [await ask("basic"), await ask("basic")];
    await pool.query(`UPDATE plan_requests SET reference = 'FT-٧٨٤٥ ٢٣٦٩ ${b.id}' WHERE id = $1`, [b.id]);
    expect(await byHand(a)).toEqual({ status: 200, body: { result: "ok" } });
    expect((await byHand(b, { reference: `ft78452369${b.id}`, method: "cash", amount: 5 })).status).toBe(200);
    for (const x of [a, b]) {
      const [p, ...more] = await paid(x.shop);
      expect(more).toEqual([]);
      expect(await requestNow(x.id)).toMatchObject({ status: "received", payment_id: p.id });
      expect((await logged(x.shop, "shop.payment")).meta).toMatchObject({ payment: String(p.id), request: x.id });
      expect((await answerTo(x.id, { confirm: true, until: x.until })).body).toEqual({ result: "decided", status: "received" });
      expect((await bell(x.shop)).map((n) => n.kind)).toEqual(["paymentReceived"]);
    }
  });

  it("marked by hand without its number: the number typed or sent later is still that money", async () => {
    const [a, b] = [await ask("basic"), await ask("basic")];
    expect((await byHand(a)).status).toBe(200);
    const [p] = await paid(a.shop);
    const it_ = { id: p.id, amount: "9.990", paidOn: today, method: "cliq", reference: a.reference, months: 1, plan: "basic", why: "number" };
    expect(p.reference).toBe(a.reference);
    /* staff find the number at the bank, or another store sends it */
    expect((await byHand(a, { reference: a.reference })).body).toEqual({ result: "same-payment", payments: [{ ...it_, other: false }] });
    await pool.query(`UPDATE plan_requests SET reference = $2 WHERE id = $1`, [b.id, a.reference]);
    expect((await answerTo(b.id, { confirm: true, until: b.until })).body).toEqual({ result: "same-payment", payments: [{ ...it_, other: true }] });
    expect(await paid(a.shop)).toHaveLength(1);
    /* another number, or another way, for the same amount in the same days: asked about, as numbers are mistyped */
    for (const [i, o] of [{ reference: `OTHER-${++n}` }, { method: "cash" }, { paidOn: at(-3) }].entries()) {
      expect((await byHand(a, o)).body, JSON.stringify(o)).toEqual({ result: "same-payment", payments: [{ ...it_, other: false, why: "amount" }] });
      expect((await byHand(a, { ...o, amount: 11 + i })).body, JSON.stringify(o)).toEqual({ result: "ok" });
    }
    /* a payment of that day with no number at all */
    const c = await ask("basic");
    await pool.query(`DELETE FROM plan_requests WHERE id = $1`, [c.id]);
    expect((await byHand(c)).status).toBe(200);
    expect((await byHand(c, { reference: `BANK-${++n}` })).body).toMatchObject({ result: "same-payment", payments: [{ other: false, why: "amount" }] });
  });

  it("marked as paid by hand: a transfer that may be other money keeps waiting", async () => {
    for (const o of [{ reference: `OTHER-${++n}` }, { method: "cash" }, { amount: 9 }, { paidOn: at(-4) }, { months: 0, plan: null, was: undefined }]) {
      const a = await ask("basic");
      expect((await byHand(a, o)).status, JSON.stringify(o)).toBe(200);
      expect(await requestNow(a.id), JSON.stringify(o)).toMatchObject({ status: "waiting", payment_id: null });
    }
    /* not saved at all: it waits too */
    const a = await ask("basic");
    expect((await byHand(a, { was: { plan: "pro", paidUntil: at(3) } })).status).toBe(409);
    expect((await requestNow(a.id)).status).toBe("waiting");
  });

  it("the same money with no number is asked about, and can be closed as that payment, which gets the number", async () => {
    const a = await ask("basic");
    await pool.query(`INSERT INTO payments (account_id, amount, method, paid_on) VALUES ($1, 9.99, 'cliq', $2)`, [a.shop, at(-3)]);
    const [p] = await paid(a.shop);
    const go = { confirm: true, until: a.until };
    expect(await answerTo(a.id, go)).toEqual({ status: 409, body: { result: "same-payment", payments: [{ id: p.id, other: false, amount: "9.990", paidOn: at(-3), method: "cliq", reference: "", why: "amount", months: null, plan: null }] } });
    expect((await answerTo(a.id, { confirm: true, same: true })).status).toBe(400);
    expect((await answerTo(a.id, { confirm: true, same: true, payment: p.id, myPassword: "wrong" })).status).toBe(403);
    const before = await shopNow(a.shop);
    expect(await answerTo(a.id, { confirm: true, same: true, payment: p.id })).toEqual({ status: 200, body: { result: "ok" } });
    expect(await requestNow(a.id)).toMatchObject({ status: "received", payment_id: p.id, reason: "" });
    expect(await paid(a.shop)).toMatchObject([{ id: p.id, reference: a.reference }]);
    expect(await shopNow(a.shop)).toEqual(before);
    expect(await bell(a.shop)).toEqual([]);
    const [{ email }] = await rowsOf(`SELECT email FROM accounts WHERE id = $1`, [a.shop]);
    expect(sent.filter((m) => m.to === email)).toEqual([]);
    expect(await log(a.shop)).toEqual(["shop.payment_linked"]);
    /* the next month sent in the same days: asked about, and another payment once he says so */
    const next = String((await rowsOf(`INSERT INTO plan_requests (account_id, plan, amount, reference) VALUES ($1, 'basic', 9.99, $2) RETURNING id`, [a.shop, `NEXT-${a.shop}`]))[0].id);
    expect((await answerTo(next, go)).body).toMatchObject({ result: "same-payment", payments: [{ id: p.id, why: "amount" }] });
    expect((await answerTo(next, { ...go, others: [p.id] })).status).toBe(200);
  });

  it("a payment of an earlier month doesn't close the request that alone keeps a store open", async () => {
    /* the plan ended yesterday; he sent the renewal in time, with last month's number */
    const a = await ask("growth", { plan: "growth", paidUntil: at(-1) });
    await pool.query(`UPDATE plan_requests SET created_at = now() - interval '1 day' WHERE id = $1`, [a.id]);
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on, months, plan) VALUES ($1, 19.99, 'cliq', $2, $3, 1, 'growth')`, [a.shop, a.reference, at(-31)]);
    const [p] = await paid(a.shop);
    const listed = async () => (await call(await import("@/app/api/diwan/plan-requests/route"), "GET")).body.rows.find((r: { id: string }) => r.id === a.id);
    const r = await listed();
    expect(r).toMatchObject({ ended: true, held: true, live: false });
    await pool.query(`UPDATE shops SET published = true WHERE account_id = $1`, [a.shop]);
    expect((await listed()).live).toBe(true);
    for (const off of [`paused = true`, `status = 'suspended'`]) {
      await pool.query(`UPDATE shops SET ${off} WHERE account_id = $1`, [a.shop]);
      expect((await listed()).live, off).toBe(false);
      await pool.query(`UPDATE shops SET paused = false, status = 'active' WHERE account_id = $1`, [a.shop]);
    }
    /* a box opened before the plan ended did not say that refusing closes the store */
    expect(await answerTo(a.id, { refuse: true, reason: "No such transfer", held: false })).toEqual({ status: 409, body: { result: "closes" } });
    expect((await requestNow(a.id)).status).toBe("waiting");
    expect((await answerTo(a.id, { confirm: true, until: r.gives.until })).body).toMatchObject({ result: "same-payment", payments: [{ id: p.id, months: 1 }] });
    expect(await answerTo(a.id, { confirm: true, same: true, payment: p.id })).toEqual({ status: 409, body: { result: "spent" } });
    expect((await requestNow(a.id)).status).toBe("waiting");
    /* he paid twice: confirmed as other money, from the old last day */
    expect((await answerTo(a.id, { confirm: true, until: r.gives.until, others: [p.id] })).status).toBe(200);
    expect(await shopNow(a.shop)).toMatchObject({ until: payOutcome({ plan: "growth", paidUntil: at(-1), planDay: null, sentInTime: true }, "growth", today).until });
    /* sent after the end: the store is closed already */
    const late = await ask("growth", { plan: "growth", paidUntil: at(-1) });
    expect((await call(await import("@/app/api/diwan/plan-requests/route"), "GET")).body.rows.find((x: { id: string }) => x.id === late.id)).toMatchObject({ ended: true, held: false });
    await pool.query(`UPDATE shops SET published = true WHERE account_id = $1`, [late.shop]);
    expect((await answerTo(late.id, { refuse: true, reason: "No such transfer", held: false })).status).toBe(200);
    /* told that it closes the store, or a page from before this */
    for (const held of [true, undefined]) {
      const b = await ask("growth", { plan: "growth", paidUntil: at(-1) });
      await pool.query(`UPDATE plan_requests SET created_at = now() - interval '1 day' WHERE id = $1`, [b.id]);
      await pool.query(`UPDATE shops SET published = true WHERE account_id = $1`, [b.shop]);
      expect((await answerTo(b.id, { refuse: true, reason: "No such transfer", held })).status).toBe(200);
    }
  });

  it("a number sent in place of another is news to staff who saw the first, though it keeps its moment", async () => {
    const { askPlan } = await import("./planPay");
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plan_cliq', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ cliq: "BASTAH", name: "Bastah" })]);
    const a = await ask("basic");
    await pool.query(`UPDATE plan_requests SET created_at = now() - interval '2 hours' WHERE id = $1`, [a.id]);
    const third = await staff();
    const news = async () => (await call(await import("@/app/api/diwan/badges/route"), "GET", undefined, third)).body.counts.payments;
    expect(await news()).toBe(0);
    expect((await askPlan(a.shop, { plan: "basic", price: PLANS_DEFAULT.plans.basic.price, reference: `RIGHT-${++n}`, cliq: "BASTAH", replaces: a.id, receipt: ((await (await import("./transferReceipts")).keepReceipt(a.shop, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id })).result).toBe("ok");
    expect(await news()).toBe(1);
    await pool.query(`DELETE FROM platform_settings WHERE key = 'plan_cliq'`);
  });

  it("no question about a payment that can't be it, and it can't be closed as one", async () => {
    for (const [amount, method, reference, day] of [[9.99, "cliq", "", -4], [8, "cliq", "", 0], [8, "cash", `OTHER-${++n}`, 0]]) {
      const a = await ask("basic");
      await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on) VALUES ($1, $2, $3, $4, $5)`, [a.shop, amount, method, reference, at(day as number)]);
      const [p] = await paid(a.shop);
      expect(await answerTo(a.id, { confirm: true, same: true, payment: p.id })).toEqual({ status: 409, body: { result: "no-payment" } });
      expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    }
    /* another store's payment is never this store's */
    const [a, b] = [await ask("basic"), await ask("basic")];
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on) VALUES ($1, 9.99, 'cliq', $2, $3)`, [b.shop, a.reference, today]);
    expect((await answerTo(a.id, { confirm: true, same: true, payment: (await paid(b.shop))[0].id })).body).toEqual({ result: "no-payment" });
    expect((await requestNow(a.id)).status).toBe("waiting");
  });

  it("by hand for another plan than the transfer asks for: nothing saved and the plan told, then as he decides", async () => {
    for (const reference of ["", "typed"]) {
      /* he paid for Growth; the form has the plan he is on */
      const a = await ask("pro", { plan: "growth", paidUntil: at(20) });
      const form = { amount: PLANS_DEFAULT.plans.pro.price, plan: "growth", reference: reference && a.reference.toLowerCase() };
      expect(await byHand(a, form)).toEqual({ status: 409, body: { result: "other-plan", plan: "pro", until: a.until, starts: at(21) } });
      expect([await paid(a.shop), await shopNow(a.shop), (await requestNow(a.id)).status]).toMatchObject([[], { plan: "growth", until: at(20) }, "waiting"]);
      /* the plan asked for closes it */
      expect((await byHand(a, { ...form, plan: "pro" })).status).toBe(200);
      expect(await requestNow(a.id)).toMatchObject({ status: "received", payment_id: (await paid(a.shop))[0].id });
      expect(await shopNow(a.shop)).toMatchObject({ plan: "growth", until: at(20), next_plan: "pro", next_months: 1 });
      /* his own choice is recorded, and the request waits on */
      const b = await ask("pro", { plan: "growth", paidUntil: at(20) });
      expect((await byHand(b, { ...form, reference: "", keep: "basic" })).body).toEqual({ result: "other-plan", plan: "pro", until: b.until, starts: at(21) });
      expect((await byHand(b, { ...form, reference: "", keep: "pro" })).status).toBe(200);
      expect(await paid(b.shop)).toMatchObject([{ plan: "growth", months: 1 }]);
      expect(await requestNow(b.id)).toMatchObject({ status: "waiting", payment_id: null });
      /* the plan he is on goes on as ever */
      expect((await shopNow(b.shop)).until).toBe(extendPaidUntil(at(20), 1, today));
    }
  });

  it("by hand gives what confirming the transfer gives: up, down, the same plan, a first one, several months, and he sees the date first", async () => {
    for (const [plan, now, months] of [
      ["pro", { plan: "growth", paidUntil: at(20) }, 1], ["basic", { plan: "pro", paidUntil: at(20) }, 1], ["growth", { plan: "growth", paidUntil: at(20) }, 1], ["basic", null, 1],
      ["basic", { plan: "pro", paidUntil: at(20) }, 3], ["growth", { plan: "growth", paidUntil: at(20) }, 2], ["pro", { plan: "basic", paidUntil: at(-3) }, 1],
    ] as [PlanId, { plan: PlanId; paidUntil: string } | null, number][]) {
      const a = await ask(plan, now);
      const as = `${now?.plan} to ${plan}, ${months}`;
      const { until, planDay, starts } = payOutcome({ plan: now?.plan ?? null, paidUntil: now?.paidUntil ?? null, planDay: null }, plan, today, months);
      const after = starts ? { ...now && { plan: now.plan, until: now.paidUntil }, next_plan: plan, next_months: months } : { plan, until, plan_day: planDay, next_plan: null };
      if (months === 1) expect([until, planDay], as).toEqual([a.until, a.gives.planDay]);
      const form = { plan, months, amount: PLANS_DEFAULT.plans[plan].price };
      /* another date than he saw: nothing saved, and the right one told */
      expect(await byHand(a, { ...form, until: at(400) }), as).toEqual({ status: 409, body: { result: "date", plan, until, starts } });
      expect([await paid(a.shop), (await requestNow(a.id)).status, (await shopNow(a.shop)).until], as).toEqual([[], "waiting", now?.paidUntil ?? null]);
      expect(await byHand(a, { ...form, until }), as).toEqual({ status: 200, body: { result: "ok" } });
      expect(await shopNow(a.shop), as).toMatchObject(after);
      expect((await requestNow(a.id)).status, as).toBe("received");
      /* and the same with no transfer waiting */
      const b = await ask(plan, now);
      await pool.query(`DELETE FROM plan_requests WHERE id = $1`, [b.id]);
      expect((await byHand(b, { ...form, until })).status, as).toBe(200);
      expect(await shopNow(b.shop), as).toMatchObject(after);
    }
  });

  it("by hand, money recorded already is asked about: its number at any date and store, or a transfer just confirmed", async () => {
    const [a, b, c] = [await ask("basic"), await ask("basic"), await ask("basic")];
    await pool.query(`UPDATE plan_requests SET created_at = created_at - interval '1 day' WHERE id = $1`, [a.id]);
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    const [p] = await paid(a.shop);
    const it_ = { id: p.id, amount: "9.990", paidOn: today, method: "cliq", reference: a.reference, months: 1, plan: "basic" };
    /* the bank's date is the day before, the number typed another way; a payment that moves no plan too */
    for (const o of [{ paidOn: at(-1) }, { paidOn: at(-60) }, { amount: 5, method: "cash" }, { months: 0, plan: null, was: undefined }])
      expect(await byHand(a, { reference: ` ${a.reference.toLowerCase()}`, ...o }), JSON.stringify(o)).toEqual({ status: 409, body: { result: "same-payment", payments: [{ ...it_, other: false, why: "number" }] } });
    /* no number typed */
    for (const o of [{}, { paidOn: at(-1) }, { paidOn: at(-4) }]) expect((await byHand(a, o)).body, JSON.stringify(o)).toEqual({ result: "same-payment", payments: [{ ...it_, other: false, why: "amount" }] });
    /* on another store */
    expect((await byHand(b, { reference: a.reference })).body).toEqual({ result: "same-payment", payments: [{ ...it_, other: true, why: "number" }] });
    expect([await paid(a.shop), await paid(b.shop), (await requestNow(b.id)).status, (await shopNow(a.shop)).until]).toMatchObject([[{ id: p.id }], [], "waiting", a.until]);
    /* other money is not asked about: another amount, a date long before it was sent, or confirmed long ago */
    for (const o of [{ amount: 9 }, { paidOn: at(-5) }, { amount: 8, reference: `OTHER-${++n}` }]) expect((await byHand(a, { months: 0, plan: null, was: undefined, ...o })).status, JSON.stringify(o)).toBe(200);
    expect((await answerTo(c.id, { confirm: true, until: c.until })).status).toBe(200);
    await pool.query(`UPDATE plan_requests SET created_at = created_at - interval '30 days', decided_at = decided_at - interval '30 days' WHERE id = $1`, [c.id]);
    await pool.query(`UPDATE payments SET paid_on = $2 WHERE account_id = $1`, [c.shop, at(-30)]);
    expect((await byHand(c)).status).toBe(200);
    /* on purpose */
    const all = (await byHand(a, { reference: a.reference })).body.payments.map((x: { id: string }) => x.id);
    expect((await byHand(a, { reference: a.reference, others: all })).status).toBe(200);
    expect((await rowsOf(`SELECT repeats FROM payments WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [a.shop]))[0].repeats).toBe(true);
  });

  it("\"it is this payment\", one that gave no plan: the plan starts or goes on, without a second payment", async () => {
    for (const now of [null, { plan: "growth" as const, paidUntil: at(5) }]) {
      const a = await ask("growth", now);
      expect((await byHand(a, { amount: PLANS_DEFAULT.plans.growth.price, reference: a.reference, months: 0, plan: null, was: undefined })).status).toBe(200);
      const [p] = await paid(a.shop);
      expect((await requestNow(a.id)).status).toBe("waiting");
      expect((await answerTo(a.id, { confirm: true, until: a.until })).body).toMatchObject({ result: "same-payment", payments: [{ id: p.id, months: 0, plan: null }] });
      /* only as the date he was shown */
      for (const until of [undefined, at(3)]) expect(await answerTo(a.id, { confirm: true, same: true, payment: p.id, until })).toEqual({ status: 409, body: { result: "changed", until: a.until } });
      expect([(await requestNow(a.id)).status, (await shopNow(a.shop)).until]).toEqual(["waiting", now?.paidUntil ?? null]);
      expect((await answerTo(a.id, { confirm: true, same: true, payment: p.id, until: a.until })).status).toBe(200);
      expect(await shopNow(a.shop)).toMatchObject({ plan: "growth", until: a.until, plan_day: a.gives.planDay });
      expect(await paid(a.shop)).toMatchObject([{ id: p.id, months: 1, plan: "growth" }]);
      expect(await requestNow(a.id)).toMatchObject({ status: "received", payment_id: p.id });
      expect(await log(a.shop)).toEqual(["shop.payment", "shop.plan", "shop.payment_linked"]);
      /* told of the money when it was recorded, and now of the plan it pays for; by email too */
      expect((await bell(a.shop)).map((x) => [x.kind, x.params.plan, x.params.until])).toEqual([["paymentReceived", undefined, undefined], ["paymentReceived", "growth", a.until]]);
      await vi.waitFor(() => expect(sent.filter((m) => m.subject === "تأكدت دفعة باقتك" && m.text.includes(dateText(a.until, "ar", "day"))).length).toBeGreaterThan(0));
    }
    /* one that gave its month already gives no other */
    const b = await ask("basic");
    expect((await byHand(b, { method: "cash" })).status).toBe(200);
    expect((await requestNow(b.id)).status).toBe("waiting");
    await pool.query(`UPDATE payments SET reference = $2 WHERE account_id = $1`, [b.shop, b.reference]);
    const until = (await shopNow(b.shop)).until;
    expect((await answerTo(b.id, { confirm: true, same: true, payment: (await paid(b.shop))[0].id })).status).toBe(200);
    expect((await shopNow(b.shop)).until).toBe(until);
  });

  it("another store's use of the number is told, before or beside this store's own payment", async () => {
    const [a, b] = [await ask("basic"), await ask("basic")];
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on) VALUES ($1, 9.99, 'cliq', '', $3), ($2, 9.99, 'cliq', $4, $3)`, [b.shop, a.shop, at(-2), b.reference]);
    const seen = async () => (await answerTo(b.id, { confirm: true, until: b.until })).body.payments.map((p: { other: boolean; why: string }) => [p.other, p.why]);
    expect(await seen()).toEqual([[true, "number"], [false, "amount"]]);
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on, repeats) VALUES ($1, 1, 'cash', $2, $3, true)`, [b.shop, b.reference, at(-90)]);
    expect(await seen()).toEqual([[false, "number"], [true, "number"], [false, "amount"]]);
  });

  it("the number's digits are kept as 0-9, by hand and confirmed", async () => {
    const a = await ask("basic");
    await pool.query(`UPDATE plan_requests SET reference = $2 WHERE id = $1`, [a.id, `٥٥٠ ١٢ ${a.id}`]);
    expect((await answerTo(a.id, { confirm: true, until: a.until })).status).toBe(200);
    expect((await paid(a.shop))[0].reference).toBe(`550 12 ${a.id}`);
    const b = await ask("basic");
    expect((await byHand(b, { reference: `٩٩٠ ${b.id}`, months: 0, plan: null, was: undefined })).status).toBe(200);
    expect((await paid(b.shop))[0].reference).toBe(`990 ${b.id}`);
  });

  it("a number is the same however it is typed, here and in the database", async () => {
    const { foldReference, foldReferenceSql } = await import("./planTransfers");
    const same = ["ft784512369", "FT784512369", "FT 784 512 369", " ft-784-512\u2011369 ", "\u200fFT٧٨٤٥١٢٣٦٩\u200e", "FT۷۸۴۵۱۲۳۶۹", "FT\u00a0784\u2013512\u2212369", "\ufeffF\u00adT784512369\u202c"];
    for (const v of [...same, "", "- -", "رقم ١٢", "FT784512368"]) {
      expect((await rowsOf(`SELECT ${foldReferenceSql("x.v")} AS f FROM (SELECT $1::text AS v) x`, [v]))[0].f, v).toBe(foldReference(v));
      expect(foldReference(v) === "ft784512369", v).toBe(same.includes(v));
    }
    expect(foldReference("- -")).toBe("");
    const a = await ask("basic");
    await pool.query(`UPDATE plan_requests SET reference = '٧٨٤ ٥١٢ ٣٦٩ ${a.id}' WHERE id = $1`, [a.id]);
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on) VALUES ($1, 1, 'cash', $2, $3)`, [a.shop, `784512369-${a.id}`, today]);
    expect((await answerTo(a.id, { confirm: true, until: a.until })).body).toMatchObject({ result: "same-payment", payments: [{ why: "number" }] });
  });

  it("one number, two stores, two staff at the same moment: the second is asked", async () => {
    for (let i = 0; i < 5; i++) {
      const [a, b] = [await ask("basic"), await ask("basic")];
      await pool.query(`UPDATE plan_requests SET reference = $2 WHERE id = $1`, [b.id, a.reference.toLowerCase().replace("-", " ")]);
      const r = await Promise.all([answerTo(a.id, { confirm: true, until: a.until }), answerTo(b.id, { confirm: true, until: b.until }, two)]);
      expect(r.map((x) => x.body.result).sort()).toEqual(["ok", "same-payment"]);
      expect([...(await paid(a.shop)), ...(await paid(b.shop))]).toHaveLength(1);
    }
  });

  it("the whole reason in the email, and which transfer it was in the activity log", async () => {
    const a = await ask("growth");
    const reason = `${"No transfer with this number arrived. ".repeat(12)}Send it again.`;
    expect((await answerTo(a.id, { refuse: true, reason })).status).toBe(200);
    await vi.waitFor(() => expect(refusals()).toHaveLength(1));
    expect(refusals()[0].text).toContain(reason);
    const { rows } = (await call(await import("@/app/api/diwan/activity/route"), "GET")).body;
    expect(rows.find((r: { action: string; targetId: string }) => r.action === "shop.payment_refused" && r.targetId === a.shop).detail).toMatchObject({ plan: "growth", reference: a.reference, method: "cliq" });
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
