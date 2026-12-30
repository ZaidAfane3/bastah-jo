/* A merchant's own payments to Bastah (app/api/plan/payments), the pop-up of a confirmed CliQ transfer (app/api/plan/accepted)
   and the same payment number in Diwan (app/api/diwan/payments). On a real Postgres; it writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../paid_test npx vitest run server/bastahPayments.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { paymentNumber } from "@/components/paidToBastah";
import { payOutcome } from "@/components/planPay";
import { PLANS_DEFAULT } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => undefined, sendEmailSoon: () => undefined, sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PASSWORD = "Paid-test-1!";

describe.skipIf(!ok)("a merchant's payments to Bastah", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  let staff = "";
  const today = storeToday();
  const cookies = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  const bare = () => new NextRequest(`http://${HOST}/`, { headers: { host: HOST } });
  const one = async (sql: string, v: unknown[] = []) => (await pool.query(sql, v)).rows[0];
  const call = async (route: unknown, method: "GET" | "POST", cookie: string, body?: object, params: object = {}, query = "") => {
    const r = await (route as Record<string, (r: NextRequest, c: object) => Promise<Response>>)[method](
      new NextRequest(`http://${HOST}/api/x${query}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.6.0.${++ipN % 250}` }, ...(body ? { body: JSON.stringify(body) } : {}) }),
      { params: Promise.resolve(params) },
    );
    return { status: r.status, body: await r.json() };
  };
  async function store(name = "S") {
    const k = ++n;
    const id = String((await one(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`pd${k}@shop.test`, `+9627${k}`])).id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published) VALUES ($1, $2, $3, 9, true) ON CONFLICT (account_id) DO UPDATE SET name = $2`, [id, name, `pd-${k}`]);
    const { startSession } = await import("./auth");
    const res = NextResponse.json({});
    await startSession(res, bare(), id);
    return { id, cookie: cookies(res) };
  }
  type Shop = Awaited<ReturnType<typeof store>>;
  const list = async (s: { cookie: string }) => call(await import("@/app/api/plan/payments/route"), "GET", s.cookie);
  const next = async (s: { cookie: string }) => call(await import("@/app/api/plan/accepted/route"), "GET", s.cookie);
  const shows = async (s: { cookie: string }, body: object) => call(await import("@/app/api/plan/accepted/route"), "POST", s.cookie, body);
  /* a transfer sent, and staff's answer to it through Diwan's own route */
  const sendPlan = async (s: Shop, reference: string) => String((await one(`INSERT INTO plan_requests (account_id, plan, amount, reference) VALUES ($1, 'growth', $2, $3) RETURNING id`, [s.id, PLANS_DEFAULT.plans.growth.price, reference])).id);
  const sendTheme = async (s: Shop, reference: string) => String((await one(`INSERT INTO theme_requests (account_id, theme_id, amount, reference) VALUES ($1, 'lamma', 39, $2) RETURNING id`, [s.id, reference])).id);
  const until = payOutcome(PLANS_DEFAULT, { plan: null, paidUntil: null, planDay: null }, "growth", today).until;
  const answerPlan = async (id: string, body: object) => call(await import("@/app/api/diwan/plan-requests/[id]/route"), "POST", staff, { myPassword: PASSWORD, ...body }, { id });
  const answerTheme = async (id: string, body: object) => call(await import("@/app/api/diwan/theme-requests/[id]/route"), "POST", staff, { myPassword: PASSWORD, ...body }, { id });

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('plans', 'plan_cliq')`);
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await one(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`pd${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, bare(), String(s.id), hash, true);
    staff = cookies(res);
  }, 60_000);

  it("lists what was bought, its amount, day, numbers and state, newest first", async () => {
    const s = await store("My shop");
    expect((await list(s)).body.payments).toEqual([]);
    const refused = await sendPlan(s, "CLQ-NO");
    expect((await list(s)).body.payments).toMatchObject([{ key: `r${refused}`, number: null, status: "waiting", plan: "growth", months: 1, theme: null, amount: 19.99, day: today, method: "cliq", reference: "CLQ-NO", reason: "" }]);
    expect((await answerPlan(refused, { refuse: true, reason: "Not in our account" })).status).toBe(200);
    const plan = await sendPlan(s, "CLQ-1");
    expect((await answerPlan(plan, { confirm: true, until })).status).toBe(200);
    const theme = await sendTheme(s, "CLQ-2");
    expect((await answerTheme(theme, { confirm: true })).status).toBe(200);
    /* a payment staff once wrote by hand, with a note for themselves */
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on, note) VALUES ($1, 10, 'cash', '', '2026-01-02', 'private words')`, [s.id]);

    const { status, body } = await list(s);
    expect(status).toBe(200);
    expect(body.store.name).toBe("My shop");
    const [t, p, no, old] = body.payments;
    expect(body.payments).toHaveLength(4);
    const ids = (await pool.query(`SELECT id FROM payments WHERE account_id = $1 ORDER BY id`, [s.id])).rows.map((r) => String(r.id));
    expect(p).toEqual({ key: `p${ids[0]}`, number: paymentNumber(ids[0]), status: "received", plan: "growth", months: 1, theme: null, amount: 19.99, day: today, method: "cliq", reference: "CLQ-1", reason: "" });
    expect(t).toMatchObject({ key: `p${ids[1]}`, status: "received", plan: null, months: null, theme: { id: "lamma", en: "Lamma" }, amount: 39, reference: "CLQ-2" });
    expect(no).toMatchObject({ key: `r${refused}`, number: null, status: "refused", reason: "Not in our account" });
    expect(old).toMatchObject({ key: `p${ids[2]}`, plan: null, theme: null, amount: 10, day: "2026-01-02", method: "cash" });
    expect(JSON.stringify(body)).not.toContain("private words");
  });

  it("only his own store's: another store sees none of them, signed out sees nothing", async () => {
    const [a, b] = [await store("A"), await store("B")];
    const id = await sendPlan(a, "ONLY-A");
    expect((await answerPlan(id, { confirm: true, until })).status).toBe(200);
    await sendTheme(a, "ONLY-A-2");
    expect((await list(a)).body.payments).toHaveLength(2);
    /* asking for the other store by any name changes nothing */
    const route = await import("@/app/api/plan/payments/route");
    for (const q of ["", `?shop=${a.id}`, `?account=${a.id}`, `?id=${a.id}`]) expect((await call(route, "GET", b.cookie, undefined, {}, q)).body).toMatchObject({ store: { name: "B" }, payments: [] });
    expect((await next(b)).body.accepted).toBeNull();
    expect((await list({ cookie: "" })).status).toBe(401);
    expect((await next({ cookie: "" })).status).toBe(401);
  });

  it("the pop-up: only once staff confirm, once for each, and marked by its own store only", async () => {
    const [a, b] = [await store("A"), await store("B")];
    const id = await sendPlan(a, "POP-1");
    expect((await next(a)).body.accepted).toBeNull();
    expect((await shows(a, { kind: "plan", id })).status).toBe(404);
    expect((await answerPlan(id, { confirm: true, until })).status).toBe(200);
    const themeId = await sendTheme(a, "POP-2");
    expect((await answerTheme(themeId, { confirm: true })).status).toBe(200);

    const first = (await next(a)).body.accepted;
    expect(first).toMatchObject({ kind: "plan", id, until, payment: { plan: "growth", amount: 19.99, reference: "POP-1" } });
    expect(first.payment.number).toBe((await list(a)).body.payments.find((p: { reference: string }) => p.reference === "POP-1").number);
    /* the other store can't take it away from him */
    expect((await shows(b, { kind: "plan", id })).status).toBe(404);
    expect((await one(`SELECT told_at FROM plan_requests WHERE id = $1`, [id])).told_at).toBeNull();
    expect((await next(a)).body.accepted.id).toBe(id);

    expect((await shows(a, { kind: "plan", id })).status).toBe(200);
    const kept = (await one(`SELECT told_at FROM plan_requests WHERE id = $1`, [id])).told_at;
    expect(kept).toBeInstanceOf(Date);
    expect((await next(a)).body.accepted).toMatchObject({ kind: "theme", id: themeId, until: null, payment: { theme: { id: "lamma" }, amount: 39 } });
    expect((await shows(a, { kind: "theme", id: themeId })).status).toBe(200);
    expect((await next(a)).body.accepted).toBeNull();
    /* said twice: the first time stays */
    expect((await shows(a, { kind: "plan", id })).status).toBe(200);
    expect((await one(`SELECT told_at FROM plan_requests WHERE id = $1`, [id])).told_at).toEqual(kept);
    for (const bad of [{}, { kind: "order", id: "1" }, { kind: "plan", id: "1 OR 1=1" }]) expect((await shows(a, bad)).status).toBe(400);
  });

  it("no pop-up for a transfer that was refused, or confirmed over a month ago", async () => {
    const s = await store();
    expect((await answerPlan(await sendPlan(s, "OLD-1"), { refuse: true, reason: "No such transfer" })).status).toBe(200);
    expect((await next(s)).body.accepted).toBeNull();
    const id = await sendPlan(s, "OLD-2");
    expect((await answerPlan(id, { confirm: true, until })).status).toBe(200);
    await pool.query(`UPDATE plan_requests SET decided_at = now() - interval '31 days' WHERE id = $1`, [id]);
    expect((await next(s)).body.accepted).toBeNull();
  });

  it("Diwan finds a payment by the number the merchant sees, and nothing else by it", async () => {
    const s = await store("Numbered");
    expect((await answerPlan(await sendPlan(s, "DIWAN-1"), { confirm: true, until })).status).toBe(200);
    const [p] = (await list(s)).body.payments;
    /* a free theme's row with the same id as the payment is no payment, and has no number */
    await pool.query(`INSERT INTO theme_purchases (id, account_id, theme_id, price) VALUES ($1, $2, 'atelier', 0)`, [p.key.slice(1), s.id]);
    const route = await import("@/app/api/diwan/payments/route");
    const find = async (q: string) => (await call(route, "GET", staff, undefined, {}, `?q=${encodeURIComponent(q)}`)).body.rows as { id: string; reference: string }[];
    for (const q of [p.number, p.number.toLowerCase(), `p${p.key.slice(1)}`]) {
      const rows = await find(q);
      expect(rows.map((r) => [paymentNumber(r.id), r.reference])).toEqual([[p.number, "DIWAN-1"]]);
    }
    expect(await find("P-999999999")).toEqual([]);
  });
});
