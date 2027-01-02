/* A merchant's own payments to Bastah (app/api/plan/payments), the pop-up of a confirmed CliQ transfer (app/api/plan/accepted)
   and the same payment number in Diwan (app/api/diwan/payments). On a real Postgres; it writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../paid_test npx vitest run server/bastahPayments.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { paymentNumber } from "@/components/paidToBastah";
import { PHOTO_AI_DEFAULT } from "@/components/photoAi";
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
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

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
  const until = payOutcome({ plan: null, paidUntil: null, planDay: null }, "growth", today).until;
  const answerPlan = async (id: string, body: object) => call(await import("@/app/api/diwan/plan-requests/[id]/route"), "POST", staff, { myPassword: PASSWORD, ...body }, { id });
  const answerTheme = async (id: string, body: object) => call(await import("@/app/api/diwan/theme-requests/[id]/route"), "POST", staff, { myPassword: PASSWORD, ...body }, { id });
  /* a pack of photo credits, bought through his own page's route with its receipt */
  const upload = async (s: Shop, name: string) => (await call(await import("@/app/api/plan/receipt/route"), "POST", s.cookie, { name, data: PNG })).body.receipt as { id: string; name: string };
  const sendCredits = async (s: Shop, reference: string) => {
    const receipt = await upload(s, `${reference}.png`);
    const r = await call(await import("@/app/api/photo-credits/route"), "POST", s.cookie, { credits: 50, price: 7.5, reference, cliq: "PAIDTEST", receipt: receipt.id });
    expect(r.body).toMatchObject({ result: "ok" });
    return { id: r.body.request.id as string, receipt: { ...receipt, picture: true } };
  };
  const answerCredits = async (id: string, body: object) => call(await import("@/app/api/diwan/photo-credit-requests/[id]/route"), "POST", staff, { myPassword: PASSWORD, ...body }, { id });
  const creditsOpen = async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-only");
    for (const [key, value] of [["photo_ai", { ...PHOTO_AI_DEFAULT, on: true }], ["plan_cliq", { cliq: "PAIDTEST", name: "T" }]])
      await pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, JSON.stringify(value)]);
  };

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ||= randomBytes(32).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('plans', 'plan_cliq', 'photo_ai', 'photo_credits')`);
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
    expect(p).toEqual({ key: `p${ids[0]}`, number: paymentNumber(ids[0]), status: "received", plan: "growth", months: 1, theme: null, credits: null, amount: 19.99, day: today, method: "cliq", reference: "CLQ-1", receipt: null, reason: "" });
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

  it("the transfer receipt he uploaded opens from its payment, waiting, refused or paid, for his own store alone", async () => {
    const [a, b] = [await store("A"), await store("B")];
    const open = async (id: string, cookie: string) =>
      (await import("@/app/api/plan/receipt/[id]/route")).GET(new NextRequest(`http://${HOST}/api/x`, { headers: { host: HOST, cookie, "x-forwarded-for": `10.6.0.${++ipN % 250}` } }), { params: Promise.resolve({ id }) });
    /* the send routes keep it so (server/planPay.ts, server/themePay.ts) */
    const takes = (table: string, request: string, id: string) => pool.query(`UPDATE ${table} SET receipt_id = (SELECT id FROM transfer_receipts WHERE public_id = $2) WHERE id = $1`, [request, id]);
    const [one, two, three] = [await upload(a, "first.png"), await upload(a, "second.png"), await upload(a, "theme.png")];
    const paid = async () => Object.fromEntries((await list(a)).body.payments.map((p: { reference: string; status: string; receipt: unknown }) => [p.reference, [p.status, p.receipt]]));
    const refused = await sendPlan(a, "R-1");
    await takes("plan_requests", refused, one.id);
    expect(await paid()).toEqual({ "R-1": ["waiting", { ...one, picture: true }] });
    expect((await answerPlan(refused, { refuse: true, reason: "No such transfer" })).status).toBe(200);
    const plan = await sendPlan(a, "R-2");
    await takes("plan_requests", plan, two.id);
    expect((await answerPlan(plan, { confirm: true, until })).status).toBe(200);
    const theme = await sendTheme(a, "R-3");
    await takes("theme_requests", theme, three.id);
    expect((await answerTheme(theme, { confirm: true })).status).toBe(200);
    expect(await paid()).toEqual({ "R-1": ["refused", { ...one, picture: true }], "R-2": ["received", { ...two, picture: true }], "R-3": ["received", { ...three, picture: true }] });

    for (const { id } of [one, two, three]) {
      const mine = await open(id, a.cookie);
      expect([mine.status, mine.headers.get("content-type"), mine.headers.get("cache-control"), mine.headers.get("content-security-policy")]).toEqual([200, "image/png", "private, no-store", expect.stringContaining("sandbox")]);
      expect(Buffer.from(await mine.arrayBuffer()).subarray(1, 4).toString()).toBe("PNG");
      /* another store with the whole address gets what a made-up one gets */
      const [other, made] = [await open(id, b.cookie), await open("f".repeat(64), b.cookie)];
      expect([other.status, await other.text()]).toEqual([404, await made.text()]);
      for (const cookie of ["", staff]) expect((await open(id, cookie)).status).toBe(401);
    }
    for (const bad of ["1", "", "' OR 1=1"]) expect((await open(bad, a.cookie)).status).toBe(404);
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

  it("a refused transfer is told once, with why; not once he sent another, paid or has the theme", async () => {
    const [s, other] = [await store("No"), await store("Else")];
    const refuse = { refuse: true, reason: "No such transfer" };
    const first = await sendPlan(s, "NO-1");
    expect((await answerPlan(first, refuse)).status).toBe(200);
    const { planForMerchant } = await import("./plans");
    expect((await planForMerchant(s.id)).refused).toBe(true);
    expect((await planForMerchant(other.id)).refused).toBe(false);
    expect((await next(s)).body.accepted).toMatchObject({ kind: "plan", id: first, until: null, payment: { key: `r${first}`, number: null, status: "refused", reference: "NO-1", reason: "No such transfer" } });
    expect((await next(other)).body.accepted).toBeNull();
    expect((await shows(other, { kind: "plan", id: first })).status).toBe(404);
    /* he sent another before he saw it: that one's answer is the news */
    const second = await sendPlan(s, "NO-2");
    expect(await planForMerchant(s.id)).toMatchObject({ refused: false, checking: true });
    expect((await next(s)).body.accepted).toBeNull();
    expect((await answerPlan(second, refuse)).status).toBe(200);
    expect((await next(s)).body.accepted.id).toBe(second);
    expect((await shows(s, { kind: "plan", id: second })).status).toBe(200);
    expect((await next(s)).body.accepted).toBeNull();

    const theme = await sendTheme(s, "NO-3");
    expect((await answerTheme(theme, refuse)).status).toBe(200);
    expect((await next(s)).body.accepted).toMatchObject({ kind: "theme", id: theme, payment: { key: `t${theme}`, status: "refused", theme: { id: "lamma" } } });
    const again = await sendTheme(s, "NO-4");
    expect((await answerTheme(again, { confirm: true })).status).toBe(200);
    expect((await next(s)).body.accepted).toMatchObject({ id: again, payment: { status: "received" } });
    await shows(s, { kind: "theme", id: again });
    expect((await next(s)).body.accepted).toBeNull();
  });

  it("no pop-up for a transfer answered over a month ago", async () => {
    for (const how of [{ refuse: true, reason: "No such transfer" }, { confirm: true, until }]) {
      const s = await store();
      const id = await sendPlan(s, "OLD-1");
      expect((await answerPlan(id, how)).status).toBe(200);
      await pool.query(`UPDATE plan_requests SET decided_at = now() - interval '31 days' WHERE id = $1`, [id]);
      expect((await next(s)).body.accepted).toBeNull();
    }
  });

  it("a pack of photo credits is a payment of its own: waiting, refused, then paid with its number, photos and receipt", async () => {
    await creditsOpen();
    const [s, other] = [await store("Photos"), await store("Other")];
    const no = await sendCredits(s, "PIC-1");
    expect((await list(s)).body.payments).toEqual([{ key: `c${no.id}`, number: null, status: "waiting", plan: null, months: null, theme: null, credits: 50, amount: 7.5, day: today, method: "cliq", reference: "PIC-1", receipt: no.receipt, reason: "" }]);
    expect((await answerCredits(no.id, { refuse: true, reason: "No such transfer" })).body).toEqual({ result: "ok" });
    expect((await list(s)).body.payments[0].over).toBeUndefined();
    const yes = await sendCredits(s, "PIC-2");
    expect((await answerCredits(yes.id, { confirm: true })).body).toEqual({ result: "ok" });
    const [paid, refused, ...more] = (await list(s)).body.payments;
    const { id } = await one(`SELECT id FROM payments WHERE account_id = $1`, [s.id]);
    expect(paid).toEqual({ key: `p${id}`, number: paymentNumber(id), status: "received", plan: null, months: null, theme: null, credits: 50, amount: 7.5, day: today, method: "cliq", reference: "PIC-2", receipt: yes.receipt, reason: "" });
    /* he bought some later: nothing asks him to send the refused one again */
    expect(refused).toMatchObject({ key: `c${no.id}`, number: null, status: "refused", credits: 50, receipt: no.receipt, reason: "No such transfer", over: true });
    expect(more).toEqual([]);
    expect((await list(other)).body.payments).toEqual([]);
  });

  it("the pop-up tells of bought photo credits once, only their own store, and never of refused ones", async () => {
    await creditsOpen();
    const [s, other] = [await store("Photos"), await store("Other")];
    const no = await sendCredits(s, "PICPOP-1");
    expect((await next(s)).body.accepted).toBeNull();
    expect((await answerCredits(no.id, { refuse: true, reason: "No such transfer" })).status).toBe(200);
    expect((await next(s)).body.accepted).toMatchObject({ kind: "credits", id: String(no.id), payment: { key: `c${no.id}`, status: "refused", credits: 50, reason: "No such transfer" } });
    const { id } = await sendCredits(s, "PICPOP-2");
    expect((await shows(s, { kind: "credits", id })).status).toBe(404);
    expect((await answerCredits(id, { confirm: true })).status).toBe(200);
    expect((await next(s)).body.accepted).toMatchObject({ kind: "credits", id, until: null, payment: { credits: 50, plan: null, theme: null, amount: 7.5, reference: "PICPOP-2" } });
    expect((await next(other)).body.accepted).toBeNull();
    expect((await shows(other, { kind: "credits", id })).status).toBe(404);
    expect((await next(s)).body.accepted.id).toBe(id);
    expect((await shows(s, { kind: "credits", id })).status).toBe(200);
    expect((await next(s)).body.accepted).toBeNull();
  });

  it("credits staff add or remove by hand are no payment: not in the list, and no pop-up", async () => {
    const s = await store("By hand");
    const hand = await import("@/app/api/diwan/shops/[id]/credits/route");
    for (const change of [30, -10]) expect((await call(hand, "POST", staff, { change, was: change > 0 ? 0 : 30, reason: "Sorry for the bad photos", myPassword: PASSWORD }, { id: s.id })).body.result).toBe("ok");
    expect((await one(`SELECT count(*)::int AS n, sum(amount)::int AS left FROM photo_credits WHERE account_id = $1`, [s.id]))).toEqual({ n: 2, left: 20 });
    expect((await list(s)).body.payments).toEqual([]);
    expect((await next(s)).body.accepted).toBeNull();
  });

  it("one transfer sent twice and answered as the same payment is told once", async () => {
    const s = await store();
    const id = await sendPlan(s, "TWICE-1");
    expect((await answerPlan(id, { confirm: true, until })).status).toBe(200);
    expect((await next(s)).body.accepted.id).toBe(id);
    expect((await shows(s, { kind: "plan", id })).status).toBe(200);
    const again = await sendPlan(s, "TWICE-1");
    const { payment_id: payment } = await one(`SELECT payment_id::text FROM plan_requests WHERE id = $1`, [id]);
    expect((await answerPlan(again, { confirm: true, same: true, payment })).status).toBe(200);
    expect((await next(s)).body.accepted).toBeNull();
  });

  it("a refused transfer is over once he paid, or has the theme", async () => {
    const s = await store();
    const over = async (reference: string) => (await list(s)).body.payments.filter((p: { reference: string; status: string }) => p.reference === reference && p.status === "refused").map((p: { over?: boolean }) => p.over === true);
    expect((await answerPlan(await sendPlan(s, "LATER-1"), { refuse: true, reason: "Not found" })).status).toBe(200);
    expect((await answerTheme(await sendTheme(s, "LATER-2"), { refuse: true, reason: "Not found" })).status).toBe(200);
    expect([await over("LATER-1"), await over("LATER-2")]).toEqual([[false], [false]]);
    expect((await answerTheme(await sendTheme(s, "LATER-2"), { confirm: true })).status).toBe(200);
    /* the theme's payment is not the plan's */
    expect([await over("LATER-1"), await over("LATER-2")]).toEqual([[false], [true]]);
    expect((await answerPlan(await sendPlan(s, "LATER-1"), { confirm: true, until })).status).toBe(200);
    expect(await over("LATER-1")).toEqual([true]);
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
