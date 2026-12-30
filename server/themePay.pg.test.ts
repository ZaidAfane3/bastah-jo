/* Paying for a theme by CliQ, from both sides on a real Postgres: the merchant's request (app/api/themes/pay), staff's
   answer (app/api/diwan/theme-requests), what Diwan counts as money, and the free themes' route. It writes rows, so it runs
   only with a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../themepay_test npx vitest run server/themePay.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { storeToday } from "@/components/jordanTime";
import { payOutcome } from "@/components/planPay";
import { PLANS_DEFAULT } from "@/components/plans";

const sent = vi.hoisted(() => [] as { subject: string; text: string }[]);
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => undefined, sendEmailSoon: (m: { subject: string; text: string }) => void sent.push(m), sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PASSWORD = "Theme-test-1!";
type Who = { cookie: string };
type Said = { status: number; data: Record<string, any> };

describe.skipIf(!ok)("paying for a theme by CliQ", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  let one: Who;
  let two: Who;
  const today = storeToday();
  const setting = (key: string, value: unknown) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  const price = (id: string, jod: number, status = "live") => pool.query(`UPDATE catalog_themes SET price = $2, status = $3 WHERE id = $1`, [id, jod, status]);
  const rowsOf = async (sql: string, v: unknown[] = []) => (await pool.query(sql, v)).rows;

  const call = async (route: unknown, method: string, who: Who, body?: unknown, params: object = {}, url = "x", headers: Record<string, string> = {}): Promise<Said> => {
    const r = await (route as Record<string, (r: NextRequest, c: object) => Promise<Response>>)[method](
      new NextRequest(`http://${HOST}/${url}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie: who.cookie, "content-type": "application/json", "x-forwarded-for": `10.6.${(ipN >> 8) % 250}.${++ipN % 250}`, ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
      { params: Promise.resolve(params) },
    );
    return { status: r.status, data: await r.json() };
  };
  const cookies = (res: NextResponse): Who => ({ cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") });
  const staff = async (): Promise<Who> => {
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const [s] = await rowsOf(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`tp${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.id), hash, true);
    return cookies(res);
  };
  const store = async () => {
    const k = ++n;
    const [a] = await rowsOf(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`tp${k}@shop.test`, `+9627${k}`]);
    const id = String(a.id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published) VALUES ($1, $2, $2, 9, true) ON CONFLICT (account_id) DO NOTHING`, [id, `tp-${k}`]);
    await (await import("./storeNumber")).giveStoreNumber(pool, id);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), id);
    return { id, ...cookies(res) };
  };

  /* the receipt every request needs (server/transferReceipts.ts): one of his own */
  const receipts = new Map<string, string>();
  const receiptFor = async (account: string) => {
    if (!receipts.has(account)) receipts.set(account, ((await (await import("./transferReceipts")).keepReceipt(account, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id);
    return receipts.get(account)!;
  };
  const pay = async (method: "GET" | "POST" | "DELETE", who: Who & { id?: string }, body?: unknown, headers?: Record<string, string>) =>
    call(await import("@/app/api/themes/pay/route"), method, who, method === "POST" && who.id && body && typeof body === "object" && "reference" in body ? { receipt: await receiptFor(who.id), ...body } : body, {}, "api/themes/pay", headers);
  const form = (reference: string, o: object = {}) => ({ theme: "lamma", price: 39, reference, cliq: "TESTNAME", ...o });
  /** A store and its waiting request */
  const ask = async (o: object = {}, reference = `TH-${++n}`) => {
    const s = await store();
    const r = await pay("POST", s, form(reference, o));
    expect(r, JSON.stringify(r)).toMatchObject({ status: 200, data: { result: "ok", request: { status: "waiting" } } });
    return { ...s, shop: s.id, request: r.data.request.id as string, reference };
  };
  const answerTo = async (id: string, body: object, who: Who = one) => call(await import("@/app/api/diwan/theme-requests/[id]/route"), "POST", who, { myPassword: PASSWORD, ...body }, { id });
  const answerPlan = async (id: string, body: object) => call(await import("@/app/api/diwan/plan-requests/[id]/route"), "POST", one, { myPassword: PASSWORD, ...body }, { id });
  const byHand = async (shop: string, o: object = {}) => call(await import("@/app/api/diwan/shops/[id]/payments/route"), "POST", one, { myPassword: PASSWORD, amount: 39, method: "cliq", paidOn: today, months: 0, ...o }, { id: shop });
  const paid = (shop: string) => rowsOf(`SELECT id, amount::float AS amount, method, reference, months, plan, paid_on::text AS paid_on FROM payments WHERE account_id = $1 ORDER BY id`, [shop]);
  const owned = (shop: string) => rowsOf(`SELECT theme_id, price::float AS price, method, payment_id FROM theme_purchases WHERE account_id = $1 ORDER BY id`, [shop]);
  const requestNow = async (id: string) => (await rowsOf(`SELECT status, reason, payment_id, amount::float AS amount FROM theme_requests WHERE id = $1`, [id]))[0];
  const bell = (shop: string) => rowsOf(`SELECT kind, params FROM notifications WHERE account_id = $1 ORDER BY id`, [shop]);
  const log = async (shop: string) => (await rowsOf(`SELECT action FROM audit_log WHERE target_type = 'shop' AND target_id = $1 ORDER BY id`, [shop])).map((r) => r.action);
  const nothing = async (shop: string) => expect([await paid(shop), await owned(shop), await bell(shop)]).toEqual([[], [], []]);
  /** The Payments page for one store */
  const listed = async (shop: string) => (await call(await import("@/app/api/diwan/payments/route"), "GET", one, undefined, {}, `api/diwan/payments?shop=${shop}`)).data;

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [one, two] = [await staff(), await staff()];
  }, 60_000);
  beforeEach(async () => {
    sent.length = 0;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('plans', 'payment_methods')`);
    await setting("plan_cliq", { cliq: "TESTNAME", name: "Test Holder" });
    await price("lamma", 39);
    await price("atelier", 19.99);
  });

  it("the database's change can be run again and keeps every row", async () => {
    const a = await ask();
    await pool.query(`INSERT INTO theme_purchases (account_id, theme_id, price, method) VALUES ($1, 'atelier', 19.99, 'card')`, [a.shop]);
    const { DIWAN_SCHEMA } = await import("./schema");
    await pool.query(DIWAN_SCHEMA);
    await pool.query(DIWAN_SCHEMA);
    expect((await requestNow(a.request)).status).toBe("waiting");
    expect(await owned(a.shop)).toEqual([{ theme_id: "atelier", price: 19.99, method: "card", payment_id: null }]);
  });

  it("the request waits, at the store's price, and gives nothing; one waits at a time, also when sent at the same moment", async () => {
    const s = await store();
    expect((await pay("GET", s)).data).toMatchObject({ cliq: { cliq: "TESTNAME", name: "Test Holder" }, storeNumber: expect.stringMatching(/^\d{5}$/), request: null });
    const both = await Promise.all([pay("POST", s, form("٥٥٠ ١٢")), pay("POST", s, form("٥٥٠ ١٢"))]);
    expect(both.map((r) => r.data.result).sort()).toEqual(["ok", "waiting"]);
    expect((await pay("POST", s, form("OTHER 1", { theme: "atelier", price: 19.99 }))).data).toEqual({ result: "waiting" });
    expect((await pay("GET", s)).data.request).toMatchObject({ theme: "lamma", amount: 39, reference: "550 12", status: "waiting" });
    await nothing(s.id);
    expect((await pay("GET", { cookie: "" })).status).toBe(401);
    const { themeOwner } = await import("./themeOwnership");
    expect((await themeOwner(pool, s.id))("lamma")).toBe(false);
  });

  it("refuses what is not right, and keeps nothing", async () => {
    const s = await store();
    for (const b of [{}, form("ab"), form("x".repeat(41)), form("REF 1", { price: "39" }), form("REF 1", { theme: 5 }), form("REF 1", { cliq: undefined })]) expect(await pay("POST", s, b), JSON.stringify(b)).toMatchObject({ status: 400, data: { result: "invalid" } });
    expect((await pay("POST", s, form("REF 1", { price: 1 }))).data).toEqual({ result: "price-changed", price: 39 });
    expect((await pay("POST", s, form("REF 1", { cliq: "OLDNAME" }))).data).toEqual({ result: "cliq-changed" });
    const t = await store();
    for (const theme of ["nosuch", "mine-1"]) expect((await pay("POST", t, form("REF 1", { theme }))).data).toEqual({ result: "gone" });
    await price("lamma", 39, "hidden");
    expect((await pay("POST", t, form("REF 1"))).data).toEqual({ result: "gone" });
    await price("lamma", 0);
    expect((await pay("POST", t, form("REF 1"))).data).toEqual({ result: "price-changed", price: 0 });
    /* a theme he has already */
    await price("lamma", 39);
    await pool.query(`INSERT INTO theme_purchases (account_id, theme_id, price) VALUES ($1, 'lamma', 0)`, [t.id]);
    expect((await pay("POST", t, form("REF 1"))).data).toEqual({ result: "owned" });
    /* another site */
    expect((await pay("POST", s, form("REF 1"), { origin: "https://evil.example" })).status).toBe(403);
    expect(await rowsOf(`SELECT 1 FROM theme_requests WHERE account_id = ANY($1::bigint[])`, [[s.id, t.id]])).toEqual([]);
  });

  it("paying is not open without a CliQ name, or with CliQ switched off in Diwan", async () => {
    const s = await store();
    const { SETTING_DEFAULTS } = await import("@/components/diwan/platformSettings");
    const off = { ...SETTING_DEFAULTS.payment_methods, cliq: { ...SETTING_DEFAULTS.payment_methods.cliq, on: false } };
    for (const [key, value] of [["plan_cliq", { cliq: "", name: "" }], ["payment_methods", off]] as const) {
      await setting(key, value);
      expect((await pay("GET", s)).data.cliq).toEqual({ cliq: "", name: "" });
      expect((await pay("POST", s, form("REF 1"))).data).toEqual({ result: "not-open" });
      await setting("plan_cliq", { cliq: "TESTNAME", name: "Test Holder" });
    }
    await nothing(s.id);
  });

  it("the free themes' route never gives a paid theme, whatever the page sends", async () => {
    const s = await store();
    const route = await import("@/app/api/themes/purchase/route");
    const take = (body: object) => call(route, "POST", s, body, {}, "api/themes/purchase");
    for (const b of [{ themeId: "lamma" }, { themeId: "lamma", price: 39 }, { themeId: "lamma", price: 39, method: "cliq" }]) expect(await take(b)).toEqual({ status: 409, data: { result: "pay-first" } });
    expect(await take({ themeId: "lamma", price: 0 })).toEqual({ status: 409, data: { result: "price-changed", price: 39 } });
    await nothing(s.id);
    expect(await take({ themeId: "riwaq", price: 0 })).toEqual({ status: 200, data: { result: "ok" } });
    expect(await take({ themeId: "riwaq", price: 0 })).toEqual({ status: 200, data: { result: "ok" } });
    expect(await owned(s.id)).toEqual([{ theme_id: "riwaq", price: 0, method: null, payment_id: null }]);
  });

  it("confirmed: one payment, the theme, the log, the bell and the email; gone from the list, and counted once", async () => {
    const a = await ask();
    const list = async () => (await call(await import("@/app/api/diwan/plan-requests/route"), "GET", one)).data;
    const waits = (await list()).themes.find((r: { id: string }) => r.id === a.request);
    expect(waits).toMatchObject({ shopId: a.shop, theme: "lamma", themeName: { en: "Lamma", ar: "لَمّة" }, reference: a.reference, suspended: false });
    expect(JSON.stringify(waits)).not.toContain("@shop.test");
    expect(JSON.stringify((await list()).rows)).not.toContain(a.reference);
    expect(await answerTo(a.request, { confirm: true })).toEqual({ status: 200, data: { result: "ok" } });
    const [p, ...more] = await paid(a.shop);
    expect(more).toEqual([]);
    expect(p).toMatchObject({ amount: 39, method: "cliq", reference: a.reference, months: 0, plan: null, paid_on: today });
    expect(await owned(a.shop)).toEqual([{ theme_id: "lamma", price: 39, method: "cliq", payment_id: p.id }]);
    expect(await requestNow(a.request)).toMatchObject({ status: "received", payment_id: p.id });
    expect(await log(a.shop)).toEqual(["shop.payment"]);
    expect(await bell(a.shop)).toEqual([{ kind: "themePaid", params: expect.objectContaining({ theme: "lamma", nameEn: "Lamma", nameAr: "لَمّة" }) }]);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(sent[0])).toContain("/themes/mine");
    await vi.waitFor(async () => expect(await rowsOf(`SELECT 1 FROM merchant_log WHERE account_id = $1 AND action = 'theme.bought'`, [a.shop])).toHaveLength(1));
    expect((await list()).themes.map((r: { id: string }) => r.id)).not.toContain(a.request);
    const page = await listed(a.shop);
    expect(page.rows).toMatchObject([{ kind: "theme", charged: true, theme_id: "lamma", reference: a.reference, id: p.id }]);
    expect(page).toMatchObject({ count: 1, paid: 1 });
    expect(Number(page.total)).toBe(39);
    expect((await pay("GET", a)).data.request).toMatchObject({ status: "received", theme: "lamma" });
    /* the theme can go on his store now */
    const { themeOwner } = await import("./themeOwnership");
    expect((await themeOwner(pool, a.shop))("lamma")).toBe(true);
  });

  it("refused: the reason in his bell and email, nothing paid or given; he sends another", async () => {
    const a = await ask();
    expect((await answerTo(a.request, { refuse: true, reason: "abc" })).data).toEqual({ result: "reason-needed" });
    const reason = "No transfer with this number arrived";
    expect(await answerTo(a.request, { refuse: true, reason })).toEqual({ status: 200, data: { result: "ok" } });
    expect(await requestNow(a.request)).toMatchObject({ status: "refused", payment_id: null });
    expect([await paid(a.shop), await owned(a.shop), await log(a.shop)]).toEqual([[], [], ["shop.payment_refused"]]);
    expect(await bell(a.shop)).toEqual([{ kind: "themePaymentRefused", params: { theme: "lamma", nameEn: "Lamma", nameAr: "لَمّة", reason } }]);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(sent[0])).toContain(reason);
    expect(JSON.stringify(sent[0])).toContain("/themes?theme=lamma");
    expect((await pay("GET", a)).data.request).toMatchObject({ status: "refused", reason });
    expect((await answerTo(a.request, { confirm: true })).data).toEqual({ result: "decided", status: "refused" });
    expect((await pay("POST", a, form(a.reference))).data).toMatchObject({ result: "ok", request: { status: "waiting" } });
    const { rows } = (await call(await import("@/app/api/diwan/activity/route"), "GET", one)).data;
    expect(rows.find((r: { action: string; targetId: string }) => r.action === "shop.payment_refused" && r.targetId === a.shop).detail).toMatchObject({ theme: { id: "lamma", en: "Lamma", ar: "لَمّة" }, reference: a.reference });
  });

  it("pressed twice, by two staff at once, or confirmed and refused together: one answer", async () => {
    const a = await ask();
    const all = await Promise.all([one, two, one, two].map((who) => answerTo(a.request, { confirm: true }, who)));
    expect(all.map((r) => r.data.result).sort()).toEqual(["decided", "decided", "decided", "ok"]);
    expect([await paid(a.shop), await owned(a.shop), await bell(a.shop)].map((x) => x.length)).toEqual([1, 1, 1]);
    const b = await ask();
    const [yes, no] = await Promise.all([answerTo(b.request, { confirm: true }), answerTo(b.request, { refuse: true, reason: "No such transfer" }, two)]);
    expect([yes.status, no.status].sort()).toEqual([200, 409]);
    expect([await paid(b.shop), await owned(b.shop)].map((x) => x.length)).toEqual(yes.status === 200 ? [1, 1] : [0, 0]);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
  });

  it("a wrong or missing password, a half answer, or no sign-in changes nothing", async () => {
    const a = await ask();
    expect(await answerTo(a.request, { confirm: true, myPassword: "wrong" })).toEqual({ status: 403, data: { result: "password", why: "wrong" } });
    expect(await answerTo(a.request, { confirm: true, myPassword: undefined })).toEqual({ status: 403, data: { result: "password", why: "missing" } });
    for (const bad of [{}, { confirm: true, refuse: true, reason: "Both at once" }, { confirm: true, same: true }]) expect((await answerTo(a.request, bad)).status).toBe(400);
    expect((await answerTo(a.request, { confirm: true }, { cookie: "" })).status).toBe(401);
    /* the merchant's own sign-in is no staff member's */
    expect((await answerTo(a.request, { confirm: true }, a)).status).toBe(401);
    for (const id of ["0", "x", "999999999"]) expect((await answerTo(id, { confirm: true })).status).toBe(404);
    expect((await requestNow(a.request)).status).toBe("waiting");
    await nothing(a.shop);
  });

  it("the price changed, or the theme left the store, while it waited: he gets it for what he paid", async () => {
    const a = await ask();
    await price("lamma", 55, "hidden");
    expect((await pay("GET", a)).data.request).toMatchObject({ amount: 39 });
    expect((await answerTo(a.request, { confirm: true })).status).toBe(200);
    expect(await owned(a.shop)).toMatchObject([{ theme_id: "lamma", price: 39 }]);
    expect(await paid(a.shop)).toMatchObject([{ amount: 39 }]);
  });

  it("another request takes the place of the one that waits: a new id, the first one's moment, and only that one", async () => {
    const [a, b] = [await ask({}, "WRONG 1"), await ask({}, "THEIRS")];
    await pool.query(`UPDATE theme_requests SET created_at = now() - interval '2 hours' WHERE id = $1`, [a.request]);
    const at = (await pay("GET", a)).data.request.sentAt;
    const kept = async (shop: string) => (await rowsOf(`SELECT id, reference, status FROM theme_requests WHERE account_id = $1 ORDER BY id`, [shop])).map((r) => [String(r.id), r.reference, r.status]);

    /* refused for any reason: the first stays as it was */
    for (const [o, status, result] of [
      [{ replaces: b.request }, 409, "waiting"], [{}, 409, "waiting"], [{ replaces: "1; DROP" }, 400, "invalid"], [{ replaces: 7 }, 400, "invalid"],
      [{ price: 5, replaces: a.request }, 409, "price-changed"], [{ cliq: "OLDNAME", replaces: a.request }, 409, "cliq-changed"], [{ theme: "no-such-theme", replaces: a.request }, 409, "gone"],
    ] as const)
      expect(await pay("POST", a, form("RIGHT 1", o)), JSON.stringify(o)).toMatchObject({ status, data: { result } });
    expect(await kept(a.shop)).toEqual([[a.request, "WRONG 1", "waiting"]]);

    /* sent twice, its first answer lost, and from another tab: one new request */
    const { REQUEST_KEY } = await import("@/components/sendChange");
    const right = form("RIGHT 1", { replaces: a.request });
    const key = { [REQUEST_KEY]: `again-theme-${a.id}-0123456789` };
    const both = await Promise.all([pay("POST", a, right, key), pay("POST", a, right, key)]);
    for (const r of both) expect(r).toMatchObject({ status: 200, data: { result: "ok", request: { theme: "lamma", amount: 39, reference: "RIGHT 1", sentAt: at, status: "waiting" } } });
    const id = both[0].data.request.id as string;
    expect([both[1].data.request.id, id === a.request]).toEqual([id, false]);
    expect(await pay("POST", a, { ...right, reference: "OTHER TAB" })).toMatchObject({ status: 409, data: { result: "waiting" } });
    expect(await kept(a.shop)).toEqual([[id, "RIGHT 1", "waiting"]]);
    expect(await kept(b.shop)).toEqual([[b.request, "THEIRS", "waiting"]]);

    /* staff with the old one open confirm nothing; the new one gives the theme once */
    expect((await answerTo(a.request, { confirm: true })).status).toBe(404);
    await nothing(a.shop);
    expect((await answerTo(id, { confirm: true })).status).toBe(200);
    expect(await paid(a.shop)).toMatchObject([{ amount: 39, reference: "RIGHT 1" }]);
    expect(await owned(a.shop)).toHaveLength(1);

    /* staff answered it meanwhile: nothing is saved */
    expect((await answerTo(b.request, { refuse: true, reason: "No such transfer" })).status).toBe(200);
    expect(await pay("POST", b, form("RIGHT 2", { replaces: b.request }))).toMatchObject({ status: 409, data: { result: "decided" } });
    expect(await kept(b.shop)).toEqual([[b.request, "THEIRS", "refused"]]);
  });

  /* DELETE: only for pages opened before another request replaced withdrawing (app/api/themes/pay) */
  it("another merchant's request: never read or taken back, and only its own waiting one", async () => {
    const [a, b] = [await ask(), await store()];
    expect((await pay("GET", b)).data.request).toBeNull();
    await pay("DELETE", b, { id: a.request });
    expect((await requestNow(a.request)).status).toBe("waiting");
    expect((await pay("DELETE", a, { id: "1; DROP" })).status).toBe(400);
    expect((await pay("DELETE", a, { id: a.request })).data).toEqual({ result: "ok" });
    expect(await requestNow(a.request)).toBeUndefined();
    expect((await answerTo(a.request, { confirm: true })).status).toBe(404);
    const c = await ask();
    await answerTo(c.request, { confirm: true });
    expect(await pay("DELETE", c, { id: c.request })).toEqual({ status: 409, data: { result: "decided" } });
  });

  const askPlan = async (shop: string, reference: string, plan: "basic" | "growth" = "basic") => {
    const [r] = await rowsOf(`INSERT INTO plan_requests (account_id, plan, amount, reference) VALUES ($1, $2, $3, $4) RETURNING id`, [shop, plan, PLANS_DEFAULT.plans[plan].price, reference]);
    return { id: String(r.id), until: payOutcome(PLANS_DEFAULT, { plan: null, paidUntil: null, planDay: null }, plan, today).until };
  };

  it("one transfer number for a plan and for a theme: whichever is second is asked about, and can't be given for the same money", async () => {
    /* the theme first */
    const a = await ask();
    const planA = await askPlan(a.shop, a.reference.toLowerCase());
    expect((await answerTo(a.request, { confirm: true })).status).toBe(200);
    const [p] = await paid(a.shop);
    expect((await answerPlan(planA.id, { confirm: true, until: planA.until })).data).toMatchObject({ result: "same-payment", payments: [{ id: p.id, other: false, theme: true, why: "number" }] });
    expect((await answerPlan(planA.id, { confirm: true, same: true, payment: p.id, until: planA.until })).data).toEqual({ result: "no-payment" });
    expect((await rowsOf(`SELECT plan FROM shops WHERE account_id = $1`, [a.shop]))[0].plan).toBeNull();
    expect(await paid(a.shop)).toHaveLength(1);
    /* the plan first, its number typed in Arabic digits */
    const b = await ask({}, `٧٧ ${++n}`);
    const planB = await askPlan(b.shop, b.reference.replace("٧٧ ", "77-"));
    expect((await answerPlan(planB.id, { confirm: true, until: planB.until })).status).toBe(200);
    const [q] = await paid(b.shop);
    expect((await answerTo(b.request, { confirm: true })).data).toMatchObject({ result: "same-payment", payments: [{ id: q.id, months: 1, plan: "basic" }] });
    expect((await answerTo(b.request, { confirm: true, same: true, payment: q.id })).data).toEqual({ result: "no-payment" });
    expect(await owned(b.shop)).toEqual([]);
    /* really two transfers */
    expect((await answerTo(b.request, { confirm: true, others: [q.id] })).status).toBe(200);
    expect([await paid(b.shop), await owned(b.shop)].map((x) => x.length)).toEqual([2, 1]);
  });

  it("another store's transfer number is asked about; at the same moment too", async () => {
    const reference = `BOTH-${++n}`;
    const [a, b] = [await ask({}, reference), await ask({}, reference)];
    const r = await Promise.all([answerTo(a.request, { confirm: true }), answerTo(b.request, { confirm: true }, two)]);
    expect(r.map((x) => x.data.result).sort()).toEqual(["ok", "same-payment"]);
    expect([...(await paid(a.shop)), ...(await paid(b.shop))]).toHaveLength(1);
    expect(r.find((x) => x.status === 409)!.data.payments).toMatchObject([{ other: true, theme: true }]);
  });

  it("a payment typed by hand: it gives the theme once, and the same transfer is not recorded by hand again", async () => {
    const a = await ask();
    expect((await byHand(a.shop, { reference: a.reference })).status).toBe(200);
    const [p] = await paid(a.shop);
    expect((await requestNow(a.request)).status).toBe("waiting");
    expect((await answerTo(a.request, { confirm: true })).data).toMatchObject({ result: "same-payment", payments: [{ id: p.id, months: 0, plan: null }] });
    expect((await answerTo(a.request, { confirm: true, same: true, payment: p.id })).status).toBe(200);
    expect(await paid(a.shop)).toHaveLength(1);
    expect(await owned(a.shop)).toMatchObject([{ theme_id: "lamma", payment_id: p.id }]);
    expect(await log(a.shop)).toEqual(["shop.payment", "shop.payment_linked"]);
    /* corrected, the store's page says the same of the theme as of its payment */
    const right = { amount: 15, method: "cash", paidOn: today, reference: a.reference, note: "", version: Number((await rowsOf(`SELECT version FROM payments WHERE id = $1`, [p.id]))[0].version), reason: "Recorded wrong", myPassword: PASSWORD };
    expect((await call(await import("@/app/api/diwan/payments/[id]/route"), "PATCH", one, right, { id: p.id })).status).toBe(200);
    const of = (r: { amount?: string; price?: string; method: string }) => [Number(r.amount ?? r.price), r.method];
    const store = (await call(await import("@/app/api/diwan/shops/[id]/route"), "GET", one, undefined, { id: a.shop })).data;
    expect([of(store.payments.rows[0]), of(store.themes.rows[0])]).toEqual([[15, "cash"], [15, "cash"]]);
    /* that money is spent: a second theme is not bought with it */
    const again = (await pay("POST", a, form(a.reference, { theme: "atelier", price: 19.99 }))).data.request.id;
    expect((await answerTo(again, { confirm: true, same: true, payment: p.id })).data).toEqual({ result: "no-payment" });
    expect(await owned(a.shop)).toHaveLength(1);
    /* confirmed, then typed by hand with no number */
    const b = await ask();
    expect((await answerTo(b.request, { confirm: true })).status).toBe(200);
    for (const o of [{}, { reference: b.reference }]) expect((await byHand(b.shop, o)).data).toMatchObject({ result: "same-payment", payments: [{ theme: true }] });
    expect(await paid(b.shop)).toHaveLength(1);
  });

  it("typed by hand with no number and the answer lost, then used for the theme: pressed again, it is the same payment", async () => {
    const a = await ask();
    const press = () => byHand(a.shop, { key: `lost-answer-key-${a.shop}` });
    expect((await press()).status).toBe(200);
    const [p] = await paid(a.shop);
    expect((await answerTo(a.request, { confirm: true, same: true, payment: p.id })).status).toBe(200);
    expect(await press()).toEqual({ status: 200, data: { result: "ok" } });
    expect(await paid(a.shop)).toHaveLength(1);
  });

  it("a theme's payment does not settle a refused plan request", async () => {
    const a = await ask();
    const plan = await askPlan(a.shop, `PLAN-${n}`);
    await answerPlan(plan.id, { refuse: true, reason: "No such transfer" });
    await answerTo(a.request, { confirm: true });
    const info = await (await import("./planPay")).planPayInfo(a.shop);
    expect(info?.request).toMatchObject({ status: "refused", reason: "No such transfer" });
  });

  it("a theme taken before themes were paid for stays his, not charged, and is never money received", async () => {
    const s = await store();
    await pool.query(`INSERT INTO theme_purchases (account_id, theme_id, price, method) VALUES ($1, 'atelier', 19.99, 'cliq')`, [s.id]);
    const page = await listed(s.id);
    expect(page.rows).toMatchObject([{ kind: "theme", charged: false, theme_id: "atelier" }]);
    expect(page).toMatchObject({ count: 1, paid: 0 });
    expect(Number(page.total)).toBe(0);
    const { themeOwner } = await import("./themeOwnership");
    expect((await themeOwner(pool, s.id))("atelier")).toBe(true);
    /* beside a paid one, only that one counts */
    const id = (await pay("POST", s, form(`OLD-${n}`))).data.request.id;
    expect((await answerTo(id, { confirm: true })).status).toBe(200);
    const both = await listed(s.id);
    expect(both).toMatchObject({ count: 2, paid: 1 });
    expect(Number(both.total)).toBe(39);
    const themes = (await call(await import("@/app/api/diwan/themes/route"), "GET", one)).data;
    const money = async (theme: string) => Number((await rowsOf(`SELECT COALESCE(sum(p.amount), 0)::float AS t FROM theme_purchases tp JOIN payments p ON p.id = tp.payment_id WHERE tp.theme_id = $1`, [theme]))[0].t);
    expect(JSON.stringify(themes)).toContain(`"revenue":${await money("lamma")}`);
    expect(await money("atelier")).toBe(0);
  });

  it("taken with no payment while the transfer waited: confirming makes that one the paid one; one paid already is told", async () => {
    const a = await ask();
    await pool.query(`INSERT INTO theme_purchases (account_id, theme_id, price) VALUES ($1, 'lamma', 0)`, [a.shop]);
    expect((await answerTo(a.request, { confirm: true })).status).toBe(200);
    expect(await owned(a.shop)).toEqual([{ theme_id: "lamma", price: 39, method: "cliq", payment_id: (await paid(a.shop))[0].id }]);
    const [r] = await rowsOf(`INSERT INTO theme_requests (account_id, theme_id, amount, reference) VALUES ($1, 'lamma', 39, $2) RETURNING id`, [a.shop, `TWICE-${n}`]);
    expect((await answerTo(String(r.id), { confirm: true, others: [(await paid(a.shop))[0].id] })).data).toEqual({ result: "owned" });
    expect(await paid(a.shop)).toHaveLength(1);
    expect((await requestNow(String(r.id))).status).toBe("waiting");
  });

  it("the overview, and the red number beside Payments, count waiting themes", async () => {
    const overview = async () => (await call(await import("@/app/api/diwan/overview/route"), "GET", one)).data;
    const count = (d: Record<string, any>) => JSON.stringify(d).match(/"transfers":(\d+)/)?.[1];
    const before = Number(count(await overview()));
    const badges = async () => (await call(await import("@/app/api/diwan/badges/route"), "GET", two)).data.counts.payments as number;
    const was = await badges();
    const a = await ask();
    expect(Number(count(await overview()))).toBe(before + 1);
    expect(await badges()).toBe(was + 1);
    /* seen, then another number sent in its place: new again */
    await rowsOf(`UPDATE theme_requests SET created_at = now() - interval '2 hours' WHERE id = $1`, [a.request]);
    await rowsOf(`UPDATE staff_seen SET seen_at = now() WHERE tab = 'payments'`);
    const seen = await badges();
    const again = await pay("POST", a, form("RIGHT AGAIN", { replaces: a.request }));
    expect([again.status, await badges()]).toEqual([200, seen + 1]);
    a.request = again.data.request.id as string;
    await answerTo(a.request, { refuse: true, reason: "No such transfer" });
    expect(Number(count(await overview()))).toBe(before);
  });

  it("a suspended store is marked, and the same number after a refusal is a new request", async () => {
    const a = await ask();
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [a.shop]);
    const { themes } = (await call(await import("@/app/api/diwan/plan-requests/route"), "GET", one)).data;
    expect(themes.find((r: { id: string }) => r.id === a.request).suspended).toBe(true);
    const s = await store();
    const { REQUEST_KEY } = await import("@/components/sendChange");
    const key = { [REQUEST_KEY]: `lost-theme-${s.id}-0123456789` };
    const first = (await pay("POST", s, form("LOST 1"), key)).data.request.id;
    expect((await pay("POST", s, form("LOST 1"), key)).data.request.id).toBe(first);
    await pool.query(`UPDATE theme_requests SET status = 'refused', decided_at = now() WHERE id = $1`, [first]);
    expect((await pay("POST", s, form("LOST 1"), key)).data.request.id).not.toBe(first);
  });
});
