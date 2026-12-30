/* «رصيد الصور» / "Photo credits" from both sides on a real Postgres: a pack asked for (app/api/photo-credits), staff's answer
   (app/api/diwan/photo-credit-requests), the credits used and returned by «حسّن الصورة» (server/photoAi.ts), and the record
   nobody can change (server/photoCredits.ts). A fake AI service stands in for OpenRouter: nothing leaves this computer. It
   writes rows, so it runs only with a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../credits_test npx vitest run server/photoCredits.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PHOTO_AI_DEFAULT, type PhotoAiSetting } from "@/components/photoAi";
import { PHOTO_CREDITS_DEFAULT, type PhotoCreditsInfo } from "@/components/photoCredits";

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
const PASSWORD = "Credit-test-1!";
type Who = { cookie: string };
type Store = Who & { id: string };
type Said = { status: number; data: Record<string, any> };

describe.skipIf(!ok)("photo credits", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  let one: Who;
  let two: Who;
  /* what the fake AI service answers, and how often it was asked */
  let calls = 0;
  let reply: () => Promise<Response> | Response;
  const made = async () => {
    const jpg = await sharp({ create: { width: 90, height: 90, channels: 3, background: "#777" } }).jpeg().toBuffer();
    return Response.json({ data: [{ b64_json: jpg.toString("base64") }], usage: { cost: 0.01 } });
  };
  const broken = () => Response.json({ error: { message: "upstream" } }, { status: 502 });

  const rowsOf = async (sql: string, v: unknown[] = []) => (await pool.query(sql, v)).rows;
  const setting = (key: string, value: unknown) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  const photoAi = (o: Partial<PhotoAiSetting> = {}) => setting("photo_ai", { ...PHOTO_AI_DEFAULT, on: true, limits: { basic: 1, growth: 2, pro: 3 }, ...o });
  const call = async (route: unknown, method: string, who: Who, body?: unknown, params: object = {}, url = "x", headers: Record<string, string> = {}): Promise<Said> => {
    const r = await (route as Record<string, (r: NextRequest, c: object) => Promise<Response>>)[method](
      new NextRequest(`http://${HOST}/${url}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie: who.cookie, "content-type": "application/json", "x-forwarded-for": `10.7.${(ipN >> 8) % 250}.${++ipN % 250}`, ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
      { params: Promise.resolve(params) },
    );
    return { status: r.status, data: await r.json() };
  };
  const cookies = (res: NextResponse): Who => ({ cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") });
  const staff = async (): Promise<Who> => {
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const [s] = await rowsOf(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Rana', 'owner', $2) RETURNING id`, [`pc${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.id), hash, true);
    return cookies(res);
  };
  const store = async (plan: string | null = "basic"): Promise<Store> => {
    const k = ++n;
    const [a] = await rowsOf(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`pc${k}@shop.test`, `+9627${k}`]);
    const id = String(a.id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan, plan_paid_until) VALUES ($1, $2, $2, 9, true, $3, current_date + 20) ON CONFLICT (account_id) DO UPDATE SET name = $2, plan = $3, plan_paid_until = current_date + 20`, [id, `pc-${k}`, plan]);
    await (await import("./storeNumber")).giveStoreNumber(pool, id);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), id);
    return { id, ...cookies(res) };
  };
  const receiptOf = async (account: string) => ((await (await import("./transferReceipts")).keepReceipt(account, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id;
  const receipts = new Map<string, string>();
  const receiptFor = async (account: string) => receipts.get(account) ?? (receipts.set(account, await receiptOf(account)), receipts.get(account)!);

  /* the merchant's side */
  const route = () => import("@/app/api/photo-credits/route");
  const info = async (who: Who, query = "") => (await call(await route(), "GET", who, undefined, {}, `api/photo-credits${query}`)).data as unknown as PhotoCreditsInfo;
  const form = (o: object = {}) => ({ credits: 50, price: 7.5, reference: `PC-${++n}`, cliq: "TESTNAME", ...o });
  const pay = async (who: Store, o: object = {}, headers?: Record<string, string>) => call(await route(), "POST", who, { receipt: await receiptFor(who.id), ...form(o) }, {}, "x", headers);
  const asked = async (o: object = {}, s?: Store) => {
    const who = s ?? (await store());
    const r = await pay(who, o);
    expect(r, JSON.stringify(r)).toMatchObject({ status: 200, data: { result: "ok", request: { status: "waiting" } } });
    return { ...who, request: r.data.request.id as string, reference: r.data.request.reference as string };
  };
  /* Diwan's */
  const answerTo = async (id: string, body: object, who: Who = one) => call(await import("@/app/api/diwan/photo-credit-requests/[id]/route"), "POST", who, { myPassword: PASSWORD, ...body }, { id });
  const waiting = async () => (await call(await import("@/app/api/diwan/plan-requests/route"), "GET", one)).data.credits as Record<string, any>[];
  const photosPage = async (query: string, who: Who = one) => call(await import("@/app/api/diwan/photos/route"), "GET", who, undefined, {}, `api/diwan/photos${query}`);
  const lines = (id: string) => rowsOf(`SELECT kind, amount, balance FROM photo_credits WHERE account_id = $1 ORDER BY id`, [id]);
  const paid = (id: string) => rowsOf(`SELECT id, amount::float AS amount, method, reference, months, plan FROM payments WHERE account_id = $1 ORDER BY id`, [id]);
  const bell = (id: string) => rowsOf(`SELECT kind, params FROM notifications WHERE account_id = $1 ORDER BY id`, [id]);
  const nothing = async (id: string) => expect([await lines(id), await paid(id), await bell(id)]).toEqual([[], [], []]);
  /** A store that has credits: bought, and confirmed */
  const withCredits = async (credits = 20, plan = "basic") => {
    const s = await asked({ credits, price: credits * 0.15 }, await store(plan));
    expect((await answerTo(s.request, { confirm: true })).data).toEqual({ result: "ok" });
    return s;
  };

  /* «حسّن الصورة» */
  const photoOf = async (who: Store) => {
    const r = await (await import("./media")).putMedia(pool, who.id, "product", new Uint8Array(await sharp(randomBytes(40 * 40 * 3), { raw: { width: 40, height: 40, channels: 3 } }).png().toBuffer()));
    if (!r.ok) throw new Error(r.problem);
    return r.url;
  };
  const improve = async (who: Store, photo: string) => call(await import("@/app/api/photo-edits/route"), "POST", who, { photo, style: "studio", accept: true });
  const editOf = async (id: string) => (await rowsOf(`SELECT status, paid FROM photo_edits WHERE id = $1`, [id]))[0];
  const makeOne = async (who: Store, photo: string) => {
    const r = await improve(who, photo);
    expect(r).toMatchObject({ status: 200, data: { result: "ok" } });
    const id = r.data.edit.id as string;
    await vi.waitFor(async () => expect((await editOf(id)).status).not.toBe("running"), { timeout: 15_000, interval: 30 });
    return { id, ...(await editOf(id)) };
  };

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [one, two] = [await staff(), await staff()];
  }, 60_000);
  afterAll(async () => void (await pool?.end()));
  beforeEach(async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-key");
    sent.length = 0;
    calls = 0;
    reply = made;
    vi.stubGlobal("fetch", async () => (calls++, reply()));
    await setting("plan_cliq", { cliq: "TESTNAME", name: "Test Holder" });
    await setting("photo_credits", PHOTO_CREDITS_DEFAULT);
    await pool.query(`DELETE FROM platform_settings WHERE key = 'payment_methods'`);
    await photoAi();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("his page: the packs at the server's prices, his free photos and where to pay", async () => {
    const s = await store("growth");
    expect(await info(s)).toMatchObject({ on: true, limit: 2, used: 0, credits: 0, cliq: { cliq: "TESTNAME", name: "Test Holder" }, packs: [{ credits: 20, price: 3 }, { credits: 50, price: 7.5 }, { credits: 100, price: 15 }], request: null, history: [], next: null });
    expect((await call(await route(), "GET", { cookie: "" })).status).toBe(401);
    /* another price in Diwan: every pack follows */
    await setting("photo_credits", { each: 0.125, min: 10, packs: [10, 30, 60] });
    expect((await info(s)).packs).toEqual([{ credits: 10, price: 1.25 }, { credits: 30, price: 3.75 }, { credits: 60, price: 7.5 }]);
  });

  it("the Improve photo window is told while his payment waits, only his own, and no longer once it is answered", async () => {
    const paying = async (who: Who) => (await call(await import("@/app/api/photo-edits/route"), "GET", who)).data.paying;
    const [a, b, c] = [await asked(), await asked(), await store()];
    expect([await paying(a), await paying(b), await paying(c)]).toEqual([true, true, false]);
    await answerTo(a.request, { confirm: true });
    await answerTo(b.request, { refuse: true, reason: "It did not arrive" });
    expect([await paying(a), await paying(b)]).toEqual([false, false]);
  });

  it("the price is the server's: another amount or another pack is refused, and nothing is kept", async () => {
    let s = await store();
    for (const price of [0.001, 7.499, 7.501, 3, 0, -7.5]) expect((await pay(s, { price })).data, String(price)).toEqual({ result: "price-changed", price: 7.5 });
    for (const credits of [19, 21, 5_000]) expect((await pay(s, { credits, price: credits * 0.15 })).data).toEqual({ result: "pack-gone" });
    await nothing(s.id);
    s = await store();
    for (const o of [{ credits: "50" }, { credits: -50 }, { credits: 50.5 }, { price: "7.5" }, { reference: "ab" }, { cliq: undefined }]) expect(await pay(s, o), JSON.stringify(o)).toMatchObject({ status: 400, data: { result: "invalid" } });
    expect((await pay(s, { cliq: "OTHERNAME" })).data).toEqual({ result: "cliq-changed" });
    expect((await info(s)).request).toBeNull();
    await nothing(s.id);
  });

  it("no request without a receipt of his own", async () => {
    const [s, other] = [await store(), await store()];
    for (const receipt of [undefined, "", "nope", await receiptFor(other.id)]) expect((await pay(s, { receipt })).data, String(receipt)).toEqual({ result: "no-receipt" });
    /* one a request names is never cleared with those sent for nothing */
    const a = await asked();
    await pool.query(`UPDATE transfer_receipts SET created_at = now() - interval '3 days' WHERE account_id = $1`, [a.id]);
    await receiptOf(a.id);
    expect((await info(a)).request?.receipt?.name).toBe("r.png");
  });

  it("the request waits and adds nothing; one at a time, also at the same moment", async () => {
    const s = await store();
    await receiptFor(s.id);
    const both = await Promise.all([pay(s), pay(s)]);
    expect(both.map((r) => r.data.result).sort()).toEqual(["ok", "waiting"]);
    expect(await info(s)).toMatchObject({ credits: 0, request: { credits: 50, amount: 7.5, status: "waiting" } });
    await nothing(s.id);
    expect((await waiting()).filter((r) => r.shopId === s.id)).toMatchObject([{ credits: 50, amount: "7.500", reference: both.find((x) => x.data.result === "ok")!.data.request.reference, sentAt: expect.any(String), receipt: { name: "r.png" } }]);
  });

  it("confirmed: one payment, the credits, who confirmed it, the bell and the email", async () => {
    const s = await asked();
    expect((await answerTo(s.request, { confirm: true })).data).toEqual({ result: "ok" });
    expect(await lines(s.id)).toEqual([{ kind: "added", amount: 50, balance: 50 }]);
    const [p] = await paid(s.id);
    expect(p).toMatchObject({ amount: 7.5, method: "cliq", reference: s.reference, months: 0, plan: null });
    expect(await rowsOf(`SELECT status, payment_id FROM photo_credit_requests WHERE id = $1`, [s.request])).toEqual([{ status: "received", payment_id: p.id }]);
    expect(await bell(s.id)).toMatchObject([{ kind: "creditsAdded", params: { credits: 50 } }]);
    await vi.waitFor(() => expect(sent.map((m) => m.subject).join()).toMatch(/credits were added|أُضيف رصيد الصور/));
    expect(await info(s)).toMatchObject({ credits: 50, request: { status: "received" }, history: [{ kind: "added", amount: 50, balance: 50 }] });
    /* named as credits in Diwan's list, and its plan did not move */
    const list = (await call(await import("@/app/api/diwan/payments/route"), "GET", one, undefined, {}, `api/diwan/payments?shop=${s.id}`)).data;
    expect(list.rows).toMatchObject([{ kind: "payment", credits: 50 }]);
    expect((await waiting()).some((r) => String(r.id) === s.request)).toBe(false);
    const history = (await photosPage(`?view=credits&shop=${s.id}`)).data;
    expect(history.rows).toMatchObject([{ kind: "added", amount: 50, balance: 50, by: "Rana", paid: { jod: 7.5, reference: s.reference } }]);
  });

  it("confirmed twice, by two staff at once, or confirmed and refused together: added once", async () => {
    const a = await asked();
    const r = await Promise.all([answerTo(a.request, { confirm: true }), answerTo(a.request, { confirm: true }, two), answerTo(a.request, { confirm: true })]);
    expect(r.map((x) => x.data.result).sort()).toEqual(["decided", "decided", "ok"]);
    expect((await answerTo(a.request, { confirm: true })).data).toEqual({ result: "decided", status: "received" });
    expect((await answerTo(a.request, { refuse: true, reason: "No transfer arrived" })).data.result).toBe("decided");
    expect([await lines(a.id), (await paid(a.id)).length]).toEqual([[{ kind: "added", amount: 50, balance: 50 }], 1]);
    const b = await asked();
    const mixed = await Promise.all([answerTo(b.request, { confirm: true }), answerTo(b.request, { refuse: true, reason: "No transfer arrived" }, two)]);
    expect(mixed.map((x) => x.data.result).sort()).toEqual(["decided", "ok"]);
    const got = mixed[0].data.result === "ok" ? 1 : 0;
    expect([(await lines(b.id)).length, (await paid(b.id)).length, (await bell(b.id)).length]).toEqual([got, got, 1]);
  });

  it("refused: a reason is needed, he reads it, nothing is added, and he can send again", async () => {
    const s = await asked();
    expect((await answerTo(s.request, { refuse: true })).data).toEqual({ result: "reason-needed" });
    expect((await answerTo(s.request, { refuse: true, reason: "No transfer with this number" })).data).toEqual({ result: "ok" });
    expect([await lines(s.id), await paid(s.id)]).toEqual([[], []]);
    expect(await bell(s.id)).toMatchObject([{ kind: "creditsRefused", params: { credits: 50, reason: "No transfer with this number" } }]);
    expect(await info(s)).toMatchObject({ credits: 0, request: { status: "refused", reason: "No transfer with this number" } });
    await vi.waitFor(() => expect(sent.map((m) => m.text).join()).toContain("No transfer with this number"));
    /* the same number again is a new request, even with the first press's key */
    await asked({ reference: s.reference }, s);
  });

  it("only signed-in staff, with their own password, can answer", async () => {
    const s = await asked();
    expect((await answerTo(s.request, { confirm: true }, { cookie: "" })).status).toBe(401);
    expect((await answerTo(s.request, { confirm: true }, s)).status).toBe(401);
    expect((await answerTo(s.request, { confirm: true, myPassword: "wrong" })).status).toBe(403);
    expect((await answerTo(s.request, {})).status).toBe(400);
    expect((await answerTo("999999999", { confirm: true })).status).toBe(404);
    await nothing(s.id);
    for (const view of ["credits", "stores", "overview"]) expect((await photosPage(`?view=${view}`, s)).status).toBe(401);
  });

  it("the pack and price stay as they were when he paid, whatever Diwan changes since", async () => {
    const s = await asked();
    await setting("photo_credits", { each: 0.3, min: 30, packs: [30, 60, 90] });
    expect((await info(s)).request).toMatchObject({ credits: 50, amount: 7.5 });
    /* a wrong number put right: still at his price; another pack: at today's */
    expect((await pay(s, { price: 15, replaces: s.request })).data).toEqual({ result: "price-changed", price: 7.5 });
    expect((await pay(s, { credits: 60, price: 9, replaces: s.request })).data).toEqual({ result: "price-changed", price: 18 });
    const again = await pay(s, { reference: "PC-RIGHT", replaces: s.request });
    expect(again.data.request).toMatchObject({ credits: 50, amount: 7.5, reference: "PC-RIGHT", status: "waiting" });
    expect((await answerTo(s.request, { confirm: true })).status).toBe(404);
    expect((await answerTo(again.data.request.id, { confirm: true })).data).toEqual({ result: "ok" });
    expect(await lines(s.id)).toEqual([{ kind: "added", amount: 50, balance: 50 }]);
    expect((await pay(s, { replaces: again.data.request.id })).data).toEqual({ result: "decided" });
  });

  it("the receipt of a request is kept, while one no request names is let go after a day", async () => {
    const s = await asked();
    const kept = await receiptFor(s.id);
    await receiptOf(s.id);
    await pool.query(`UPDATE transfer_receipts SET created_at = now() - interval '25 hours' WHERE account_id = $1`, [s.id]);
    await (await import("./transferReceipts")).purgeReceipts();
    expect(await rowsOf(`SELECT public_id FROM transfer_receipts WHERE account_id = $1`, [s.id])).toEqual([{ public_id: kept }]);
  });

  it("one transfer number is one payment: the money of a plan, a theme or other credits is asked about", async () => {
    const a = await withCredits();
    const b = await asked({ reference: a.reference });
    const found = await answerTo(b.request, { confirm: true });
    expect(found).toMatchObject({ status: 409, data: { result: "same-payment", payments: [{ other: true, spent: true }] } });
    expect(await lines(b.id)).toEqual([]);
    /* money that bought credits can't be used again, for credits or by hand for a plan */
    const c = await asked({ credits: 20, price: 3, reference: a.reference }, a);
    const [p] = await paid(a.id);
    expect((await answerTo(c.request, { confirm: true })).data).toMatchObject({ result: "same-payment", payments: [{ id: p.id, other: false, spent: true }] });
    expect((await answerTo(c.request, { confirm: true, same: true, payment: p.id })).data).toEqual({ result: "no-payment" });
    expect((await lines(a.id)).length).toBe(1);
    /* a payment recorded by hand that gave nothing yet buys them, once */
    const d = await asked();
    const byHand = await call(await import("@/app/api/diwan/shops/[id]/payments/route"), "POST", one, { myPassword: PASSWORD, amount: 7.5, method: "cliq", paidOn: new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10), months: 0, reference: d.reference }, { id: d.id });
    expect(byHand.data.result).toBe("ok");
    const [q] = await paid(d.id);
    expect((await answerTo(d.request, { confirm: true })).data).toMatchObject({ result: "same-payment", payments: [{ id: q.id, other: false }] });
    expect((await answerTo(d.request, { confirm: true, same: true, payment: q.id })).data).toEqual({ result: "ok" });
    expect([(await paid(d.id)).length, await lines(d.id)]).toEqual([1, [{ kind: "added", amount: 50, balance: 50 }]]);
  });

  it("another store's credits and requests: never seen, used or replaced", async () => {
    const [a, b] = [await withCredits(), await asked()];
    expect(await info(b)).toMatchObject({ credits: 0, history: [], request: { id: b.request } });
    const [line] = await rowsOf(`SELECT id FROM photo_credits WHERE account_id = $1`, [a.id]);
    expect(await info(b, `?before=${Number(line.id) + 1}`)).toMatchObject({ history: [], next: null });
    /* `replaces` names only his own */
    const c = await store();
    const r = await pay(c, { replaces: b.request });
    expect(r.data).toMatchObject({ result: "ok" });
    expect((await info(b)).request).toMatchObject({ id: b.request, status: "waiting" });
    /* with no free photo and no credit of its own, a store makes nothing, whatever others have */
    await photoAi({ limits: { basic: 0, growth: 0, pro: 0 } });
    expect((await improve(b, await photoOf(b))).data).toEqual({ result: "limit" });
    expect(await lines(a.id)).toHaveLength(1);
  });

  it("the free photos go first, then one credit a photo; Try again uses one too", async () => {
    const s = await withCredits(20, "growth");
    const photo = await photoOf(s);
    expect([(await makeOne(s, photo)).paid, (await makeOne(s, photo)).paid]).toEqual([false, false]);
    expect(await info(s)).toMatchObject({ limit: 2, used: 2, credits: 20 });
    expect([(await makeOne(s, photo)).paid, (await makeOne(s, photo)).paid]).toEqual([true, true]);
    expect(await info(s)).toMatchObject({ limit: 2, used: 2, credits: 18 });
    expect(await lines(s.id)).toEqual([{ kind: "added", amount: 20, balance: 20 }, { kind: "used", amount: -1, balance: 19 }, { kind: "used", amount: -1, balance: 18 }]);
    /* another plan: its free photos come first again, and the credits stay */
    await pool.query(`UPDATE shops SET plan = 'pro' WHERE account_id = $1`, [s.id]);
    expect((await makeOne(s, photo)).paid).toBe(false);
    expect(await info(s)).toMatchObject({ limit: 3, used: 3, credits: 18 });
    /* next month's free ones first too */
    await pool.query(`UPDATE photo_edits SET created_at = created_at - interval '40 days' WHERE account_id = $1`, [s.id]);
    expect((await makeOne(s, photo)).paid).toBe(false);
    expect((await info(s)).credits).toBe(18);
    /* Diwan: free and paid apart, and each store's credits */
    const stores = (await photosPage("?view=stores")).data.rows as Record<string, any>[];
    expect(stores.find((r) => r.id === s.id)).toMatchObject({ used: 1, credits: 18, bought: 20, all: 6 });
    expect((await photosPage(`?shop=${s.id}`)).data.rows.map((r: any) => r.paid)).toEqual([false, false, true, true, false, false]);
  });

  it("Bastah's limit of the month counts only free photos: one who paid is never stopped by it", async () => {
    const [s, free] = [await withCredits(), await store()];
    const used = Number((await rowsOf(`SELECT count(*)::int AS n FROM photo_edits WHERE status <> 'failed' AND NOT paid AND created_at > now() - interval '32 days'`))[0].n);
    await photoAi({ total: used, limits: { basic: 5, growth: 5, pro: 5 } });
    expect((await improve(free, await photoOf(free))).data).toEqual({ result: "full" });
    expect((await makeOne(s, await photoOf(s))).paid).toBe(true);
    await photoAi({ total: used + 1, limits: { basic: 5, growth: 5, pro: 5 } });
    expect((await makeOne(free, await photoOf(free))).paid).toBe(false);
  });

  it("two photos at the same moment never use the same credit, and the balance never goes below zero", async () => {
    await photoAi({ limits: { basic: 0, growth: 0, pro: 0 } });
    const s = await withCredits(20);
    const photo = await photoOf(s);
    const { creditLine } = await import("./photoCredits");
    const { inTransaction } = await import("./tickets");
    /* all but one are spent (as 19 photos would) */
    const spent = await rowsOf(`INSERT INTO photo_edits (account_id, photo, product_name, style, prompt, model, status, paid) SELECT $1, 'x', '', 'studio', 'x', 'x', 'dropped', true FROM generate_series(1, 19) RETURNING id`, [s.id]);
    for (const e of spent) expect(await inTransaction((c) => creditLine(c, { account: s.id, kind: "used", amount: -1, edit: String(e.id) }))).toBe(true);
    expect((await info(s)).credits).toBe(1);
    const both = await Promise.all([improve(s, photo), improve(s, photo), improve(s, photo)]);
    expect(both.filter((r) => r.data.result === "ok")).toHaveLength(1);
    await vi.waitFor(async () => expect((await rowsOf(`SELECT 1 FROM photo_edits WHERE account_id = $1 AND status = 'running'`, [s.id])).length).toBe(0), { timeout: 15_000 });
    expect((await improve(s, photo)).data).toEqual({ result: "limit" });
    expect(await info(s)).toMatchObject({ credits: 0 });
    /* the ledger by itself, without the one-photo-at-a-time rule: ten at once on a store with 1 credit */
    const t = await withCredits(20);
    const edits = await rowsOf(`INSERT INTO photo_edits (account_id, photo, product_name, style, prompt, model, status, paid) SELECT $1, 'x', '', 'studio', 'x', 'x', 'failed', true FROM generate_series(1, 25) RETURNING id`, [t.id]);
    const got = await Promise.all(edits.map((e) => inTransaction((c) => creditLine(c, { account: t.id, kind: "used", amount: -1, edit: String(e.id) }))));
    expect(got.filter(Boolean)).toHaveLength(20);
    const all = await lines(t.id);
    expect([all.length, all[all.length - 1].balance, Math.min(...all.map((l) => l.balance))]).toEqual([21, 0, 0]);
    await expect(pool.query(`INSERT INTO photo_credits (account_id, kind, amount, balance, edit_id) VALUES ($1, 'used', -1, -1, $2)`, [t.id, edits.find((_, i) => !got[i]).id])).rejects.toThrow(/check/);
  }, 90_000);

  it("a photo that fails gives its credit back once, also one that was cut off", async () => {
    await photoAi({ limits: { basic: 0, growth: 0, pro: 0 } });
    const s = await withCredits();
    const photo = await photoOf(s);
    reply = broken;
    const bad = await makeOne(s, photo);
    expect(bad).toMatchObject({ status: "failed", paid: true });
    expect(await lines(s.id)).toEqual([{ kind: "added", amount: 20, balance: 20 }, { kind: "used", amount: -1, balance: 19 }, { kind: "returned", amount: 1, balance: 20 }]);
    /* cut off (the server restarted): found by whoever reads next, by several at once too */
    let go = () => {};
    reply = () => new Promise<Response>((done) => (go = () => void made().then(done)));
    const r = await improve(s, photo);
    const id = r.data.edit.id as string;
    expect((await info(s)).credits).toBe(19);
    await pool.query(`UPDATE photo_edits SET created_at = now() - interval '10 minutes' WHERE id = $1`, [id]);
    const read = await Promise.all([info(s), info(s), info(s), info(s)]);
    expect(read.map((i) => i.credits)).toEqual([20, 20, 20, 20]);
    /* its picture comes after all: it stays failed, and nothing is returned or used again */
    go();
    await new Promise((r) => setTimeout(r, 600));
    expect(await editOf(id)).toMatchObject({ status: "failed" });
    expect((await lines(s.id)).map((l) => l.kind)).toEqual(["added", "used", "returned", "used", "returned"]);
    /* a free photo that fails returns no credit */
    await photoAi();
    reply = broken;
    expect(await makeOne(s, photo)).toMatchObject({ status: "failed", paid: false });
    expect((await lines(s.id)).length).toBe(5);
  });

  it("a plan with 0 free photos keeps the button for who has credits or can buy some; 0 for all of Bastah hides it, and sells and uses none", async () => {
    const button = async (who: Who) => (await call(await import("@/app/api/photo-edits/route"), "GET", who)).data.on;
    const [has, none] = [await withCredits(), await store()];
    const photo = await photoOf(has);
    await photoAi({ limits: { basic: 0, growth: 0, pro: 0 } });
    expect([await button(has), await button(none)]).toEqual([true, true]);
    /* paying is not open yet: only the one who has credits */
    await setting("plan_cliq", { cliq: "", name: "" });
    expect([await button(has), await button(none)]).toEqual([true, false]);
    await setting("plan_cliq", { cliq: "TESTNAME", name: "Test Holder" });
    await photoAi({ total: 0 });
    expect([await button(has), await button(none)]).toEqual([false, false]);
    expect((await pay(none)).data).toEqual({ result: "off" });
    expect((await info(none)).on).toBe(false);
    expect((await improve(has, photo)).data).toEqual({ result: "full" });
    expect((await lines(has.id)).map((l) => l.kind)).toEqual(["added"]);
  });

  it("a photo that can't be sent never uses a credit, and one the service refuses gives it back once, its cost kept for staff", async () => {
    await photoAi({ limits: { basic: 0, growth: 0, pro: 0 } });
    const s = await withCredits();
    const before = calls;
    /* a picture that moves is told at once: no row, no call, no credit */
    const frame = (c: string) => sharp({ create: { width: 30, height: 30, channels: 3, background: c } }).png().toBuffer();
    const moving = await sharp([await frame("#a00"), await frame("#0a0")], { join: { animated: true } }).webp({ loop: 0 }).toBuffer();
    const kept = await (await import("./media")).putMedia(pool, s.id, "product", new Uint8Array(moving));
    if (!kept.ok) throw new Error(kept.problem);
    expect((await improve(s, kept.url)).data).toEqual({ result: "invalid" });
    expect((await improve(s, "/media/none")).data).toEqual({ result: "invalid" });
    expect([calls, await lines(s.id)]).toEqual([before, [{ kind: "added", amount: 20, balance: 20 }]]);
    /* refused by the service, which took money for it */
    reply = () => Response.json({ error: { message: "policy" }, usage: { cost: 0.03 } }, { status: 403 });
    const bad = await makeOne(s, await photoOf(s));
    expect(bad).toMatchObject({ status: "failed", paid: true });
    expect((await lines(s.id)).slice(1)).toEqual([{ kind: "used", amount: -1, balance: 19 }, { kind: "returned", amount: 1, balance: 20 }]);
    expect((await rowsOf(`SELECT cost::float AS cost, problem LIKE 'refused:%' AS refused FROM photo_edits WHERE id = $1`, [bad.id]))[0]).toEqual({ cost: 0.03, refused: true });
  });

  it("the record can't be changed or deleted, only added to; it goes with the account", async () => {
    const s = await withCredits();
    const [line] = await rowsOf(`SELECT id FROM photo_credits WHERE account_id = $1`, [s.id]);
    await expect(pool.query(`UPDATE photo_credits SET amount = 500, balance = 500 WHERE id = $1`, [line.id])).rejects.toThrow(/append-only/);
    await expect(pool.query(`DELETE FROM photo_credits WHERE id = $1`, [line.id])).rejects.toThrow(/append-only/);
    await expect(pool.query(`TRUNCATE photo_credits`)).rejects.toThrow(/append-only/);
    /* a second line for the same payment is refused by the database too */
    const [st] = await rowsOf(`SELECT staff_id, request_id FROM photo_credits WHERE id = $1`, [line.id]);
    await expect(pool.query(`INSERT INTO photo_credits (account_id, kind, amount, balance, request_id, staff_id) VALUES ($1, 'added', 20, 40, $2, $3)`, [s.id, st.request_id, st.staff_id])).rejects.toThrow(/duplicate|unique/);
    expect(await lines(s.id)).toEqual([{ kind: "added", amount: 20, balance: 20 }]);
    const photo = await photoOf(s);
    await makeOne(s, photo);
    await makeOne(s, photo);
    await pool.query(`DELETE FROM accounts WHERE id = $1`, [s.id]);
    expect(await lines(s.id)).toEqual([]);
    const { DIWAN_SCHEMA } = await import("./schema");
    await pool.query(DIWAN_SCHEMA);
  });

  /* added or removed by hand */
  const hand = () => import("@/app/api/diwan/shops/[id]/credits/route");
  const showHand = async (id: string, change?: number | string, who: Who = one) => call(await hand(), "GET", who, undefined, { id }, `api/diwan/shops/${id}/credits${change === undefined ? "" : `?change=${change}`}`);
  const byHand = async (id: string, o: object, who: Who = one, key?: string) => call(await hand(), "POST", who, { reason: "Sorry for the bad photos", myPassword: PASSWORD, ...o }, { id }, `api/diwan/shops/${id}/credits`, key ? { "x-request-key": key } : {});

  it("by hand: added and removed with who and why, told once with the new balance, and never a payment", async () => {
    const [s, other] = [await store(), await withCredits()];
    const income = async () => (await photosPage("?view=overview")).data.incomeJod as number;
    const before = await income();
    expect((await showHand(s.id)).data).toEqual({ result: "ok", balance: 0, change: 0, after: 0 });
    expect((await showHand(s.id, 30)).data).toEqual({ result: "ok", balance: 0, change: 30, after: 30 });
    expect((await byHand(s.id, { change: 30, was: 0 })).data).toEqual({ result: "ok", balance: 30 });
    expect((await showHand(s.id, -12)).data).toEqual({ result: "ok", balance: 30, change: -12, after: 18 });
    expect((await byHand(s.id, { change: -12, was: 30, reason: "Added too many" }, two)).data).toEqual({ result: "ok", balance: 18 });
    expect(await lines(s.id)).toEqual([{ kind: "adjusted", amount: 30, balance: 30 }, { kind: "adjusted", amount: -12, balance: 18 }]);
    /* no money: no payment, and the month's income as it was */
    expect([await paid(s.id), await income()]).toEqual([[], before]);
    /* the merchant: a line with no name and no reason, one notice and one email for each */
    const mine = await info(s);
    expect(mine).toMatchObject({ credits: 18, history: [{ kind: "adjusted", amount: -12, balance: 18 }, { kind: "adjusted", amount: 30, balance: 30 }] });
    expect(JSON.stringify(mine)).not.toMatch(/Rana|too many|bad photos/);
    expect(await bell(s.id)).toEqual([{ kind: "creditsAdjusted", params: { credits: 30, balance: 30 } }, { kind: "creditsAdjusted", params: { credits: -12, balance: 18 } }]);
    await vi.waitFor(() => expect(sent.filter((m) => /أضافت بسطة|خصمت بسطة/.test(m.text))).toHaveLength(2));
    expect(sent.map((m) => m.text).join()).toMatch(/30 صورة[\s\S]*18 صورة/);
    expect(sent.map((m) => m.text).join()).not.toMatch(/Rana|too many|bad photos/);
    /* Diwan: who and why in the history, also by its own filter, and in the activity log; the reason is kept sealed */
    const rows = (await photosPage(`?view=credits&shop=${s.id}&kind=adjusted`)).data.rows;
    expect(rows).toMatchObject([{ kind: "adjusted", amount: -12, by: "Rana", reason: "Added too many", paid: null }, { amount: 30, reason: "Sorry for the bad photos" }]);
    expect((await photosPage(`?view=credits&shop=${s.id}&kind=added`)).data.rows).toEqual([]);
    expect(await rowsOf(`SELECT action, reason, meta->'change' AS change, meta->'after' AS after FROM audit_log WHERE target_type = 'shop' AND target_id = $1 AND action LIKE 'shop.%' ORDER BY id`, [s.id])).toEqual([
      { action: "shop.credits", reason: "Sorry for the bad photos", change: 30, after: { credits: 30 } }, { action: "shop.credits", reason: "Added too many", change: -12, after: { credits: 18 } },
    ]);
    expect((await rowsOf(`SELECT count(*)::int AS n FROM photo_credits WHERE account_id = $1 AND reason LIKE '%too many%'`, [s.id]))[0].n).toBe(0);
    /* bought ones stay counted apart, and the other store is untouched */
    expect(((await photosPage("?view=stores")).data.rows as Record<string, any>[]).find((r) => r.id === s.id)).toMatchObject({ credits: 18, bought: 0 });
    expect(await lines(other.id)).toEqual([{ kind: "added", amount: 20, balance: 20 }]);
    expect((await bell(other.id)).map((b) => b.kind)).toEqual(["creditsAdded"]);
  });

  it("by hand: more than he has is refused, not cut, and so is a wrong number, reason or password", async () => {
    const s = await withCredits(20);
    expect((await showHand(s.id, -21)).data).toEqual({ result: "ok", balance: 20, change: -21, after: null });
    expect(await byHand(s.id, { change: -21, was: 20 })).toMatchObject({ status: 409, data: { result: "too-few", balance: 20 } });
    for (const change of [0, 1.5, "5", 1001, -1001, null]) expect((await byHand(s.id, { change, was: 20 })).data, String(change)).toEqual({ result: "invalid" });
    for (const change of ["0", "1.5", "x", "1001"]) expect((await showHand(s.id, change)).status, change).toBe(400);
    expect((await byHand(s.id, { change: 5 })).data).toEqual({ result: "invalid" });
    expect((await byHand(s.id, { change: 5, was: 20, reason: "no" })).data).toEqual({ result: "reason-needed" });
    expect(await byHand(s.id, { change: 5, was: 20, myPassword: "wrong" })).toMatchObject({ status: 403, data: { result: "password", why: "wrong" } });
    expect((await byHand(s.id, { change: 5, was: 20, myPassword: "" })).data).toEqual({ result: "password", why: "missing" });
    expect([(await byHand(s.id, { change: 5, was: 20 }, { cookie: "" })).status, (await byHand(s.id, { change: 5, was: 20 }, s)).status, (await showHand(s.id, 5, s)).status, (await byHand("999999999", { change: 5, was: 0 })).status]).toEqual([401, 401, 401, 404]);
    expect(await lines(s.id)).toEqual([{ kind: "added", amount: 20, balance: 20 }]);
    expect((await bell(s.id)).map((b) => b.kind)).toEqual(["creditsAdded"]);
    /* all of them may go */
    expect((await byHand(s.id, { change: -20, was: 20 })).data).toEqual({ result: "ok", balance: 0 });
  });

  it("by hand: the same press sent twice, or two staff at once, changes it once; another balance is asked about again", async () => {
    const s = await withCredits(20);
    const key = `credits-${++n}-press`;
    const same = await Promise.all([byHand(s.id, { change: 10, was: 20 }, one, key), byHand(s.id, { change: 10, was: 20 }, one, key)]);
    expect([...same, await byHand(s.id, { change: 10, was: 20 }, one, key)].map((r) => r.data)).toEqual(Array(3).fill({ result: "ok", balance: 30 }));
    expect((await lines(s.id)).map((l) => l.amount)).toEqual([20, 10]);
    const both = await Promise.all([byHand(s.id, { change: -25, was: 30 }), byHand(s.id, { change: 5, was: 30 }, two)]);
    expect(both.filter((r) => r.data.result === "ok")).toHaveLength(1);
    const lost = both.find((r) => r.data.result !== "ok")!;
    expect(lost.data).toEqual({ result: "changed", balance: both[0].data.result === "ok" ? 5 : 35 });
    expect((await lines(s.id)).length).toBe(3);
    /* two removing the same credits: never below zero */
    const t = await withCredits(20);
    const r = await Promise.all([byHand(t.id, { change: -20, was: 20 }), byHand(t.id, { change: -20, was: 20 }, two)]);
    expect(r.map((x) => x.data.result).sort()).toEqual(["ok", "too-few"]);
    expect((await lines(t.id)).map((l) => l.balance)).toEqual([20, 0]);
    expect((await bell(t.id)).map((b) => b.kind)).toEqual(["creditsAdded", "creditsAdjusted"]);
  });

  it("by hand while a photo is being made: its credit is not taken twice, and still comes back if it fails", async () => {
    await photoAi({ limits: { basic: 0, growth: 0, pro: 0 } });
    const s = await withCredits(20);
    const photo = await photoOf(s);
    let go = () => {};
    reply = () => new Promise<Response>((done) => (go = () => done(broken())));
    const id = (await improve(s, photo)).data.edit.id as string;
    expect((await byHand(s.id, { change: -20, was: 20 })).data).toEqual({ result: "too-few", balance: 19 });
    expect((await byHand(s.id, { change: -19, was: 19 })).data).toEqual({ result: "ok", balance: 0 });
    await vi.waitFor(async () => expect((go(), (await editOf(id)).status)).toBe("failed"), { timeout: 15_000, interval: 50 });
    expect((await lines(s.id)).map((l) => [l.kind, l.balance])).toEqual([["added", 20], ["used", 19], ["adjusted", 0], ["returned", 1]]);
    /* at the very same moment: one of them has the last credit */
    reply = made;
    const [x, y] = await Promise.all([improve(s, photo), byHand(s.id, { change: -1, was: 1 })]);
    expect([x.data.result, y.data.result].sort()).toEqual(x.data.result === "ok" ? ["ok", "too-few"] : ["limit", "ok"]);
    expect(Math.min(...(await lines(s.id)).map((l) => l.balance))).toBe(0);
    await vi.waitFor(async () => expect((await rowsOf(`SELECT 1 FROM photo_edits WHERE account_id = $1 AND status = 'running'`, [s.id])).length).toBe(0), { timeout: 15_000 });
  });

  it("by hand: works while Improve photo is off, and its line can't be changed or written without who and why", async () => {
    await photoAi({ on: false });
    const s = await store();
    expect((await byHand(s.id, { change: 5, was: 0 })).data).toEqual({ result: "ok", balance: 5 });
    expect(await info(s)).toMatchObject({ on: false, credits: 5, history: [{ kind: "adjusted" }] });
    const [l] = await rowsOf(`SELECT id, staff_id FROM photo_credits WHERE account_id = $1`, [s.id]);
    await expect(pool.query(`UPDATE photo_credits SET reason = 'x' WHERE id = $1`, [l.id])).rejects.toThrow(/append-only/);
    await expect(pool.query(`DELETE FROM photo_credits WHERE id = $1`, [l.id])).rejects.toThrow(/append-only/);
    const add = (staff: unknown, reason: string | null, amount = 5) => pool.query(`INSERT INTO photo_credits (account_id, kind, amount, balance, staff_id, reason) VALUES ($1, 'adjusted', $2, 10, $3, $4)`, [s.id, amount, staff, reason]);
    for (const [staff, reason, amount] of [[null, "why", 5], [l.staff_id, null, 5], [l.staff_id, "", 5], [l.staff_id, "why", 0]] as const) await expect(add(staff, reason, amount)).rejects.toThrow(/check/);
    expect(await lines(s.id)).toEqual([{ kind: "adjusted", amount: 5, balance: 5 }]);
  });

  it("switched off: nothing is bought or made, the credits stay, and a payment on its way can still be answered", async () => {
    const [s, w] = [await withCredits(), await asked()];
    const photo = await photoOf(s);
    const before = calls;
    await photoAi({ on: false });
    expect((await improve(s, photo)).data).toEqual({ result: "off" });
    expect((await pay(s)).data).toEqual({ result: "off" });
    expect(await info(s)).toMatchObject({ on: false, credits: 20, history: [{ kind: "added" }] });
    expect((await answerTo(w.request, { confirm: true })).data).toEqual({ result: "ok" });
    expect((await info(w)).credits).toBe(50);
    /* refused while off: nothing tells him to send it again, in the email or beside the payment */
    await photoAi();
    const r = await asked();
    const { paymentsOf } = await import("./bastahPayments");
    const again = async () => (await paymentsOf(r.id)).payments.map((p) => [p.status, p.over === true]);
    await photoAi({ on: false });
    sent.length = 0;
    expect((await answerTo(r.request, { refuse: true, reason: "Nothing came in" })).data).toEqual({ result: "ok" });
    await vi.waitFor(() => expect(sent.map((m) => m.text).join()).toContain("Nothing came in"));
    expect(sent.map((m) => m.text).join()).not.toMatch(/طلبك مجددًا|send your request again/);
    expect(await again()).toEqual([["refused", true]]);
    await photoAi();
    expect(await again()).toEqual([["refused", false]]);
    /* without the AI service's key it is off as well */
    await photoAi();
    vi.stubEnv("OPENROUTER_API_KEY", "");
    expect((await pay(s)).data).toEqual({ result: "off" });
    expect(calls).toBe(before);
    vi.stubEnv("OPENROUTER_API_KEY", "test-key");
    expect((await info(s)).credits).toBe(20);
  });

  it("paying is not open without a CliQ name", async () => {
    const s = await store();
    await setting("plan_cliq", { cliq: "", name: "" });
    expect((await pay(s)).data).toEqual({ result: "not-open" });
    expect((await info(s)).cliq.cliq).toBe("");
  });

  it("Diwan's month: free and paid apart, the cost of both, and the income from confirmed packs", async () => {
    const now = async () => (await photosPage("?view=overview")).data;
    const a = await now();
    const s = await withCredits(100);
    await asked();
    const photo = await photoOf(s);
    await makeOne(s, photo);
    await makeOne(s, photo);
    const b = await now();
    expect([b.made - a.made, b.paid - a.paid]).toEqual([1, 1]);
    expect(b.incomeJod - a.incomeJod).toBeCloseTo(15, 3);
    expect(b.costUsd - a.costUsd).toBeCloseTo(0.02, 5);
  });

  it("Diwan's credit history: by store and by day, newest first, page by page", async () => {
    await photoAi({ limits: { basic: 0, growth: 0, pro: 0 } });
    const s = await withCredits(100);
    const edits = await rowsOf(`INSERT INTO photo_edits (account_id, photo, product_name, style, prompt, model, status, paid) SELECT $1, 'x', '', 'studio', 'x', 'x', 'dropped', true FROM generate_series(1, 35) RETURNING id`, [s.id]);
    const { creditLine } = await import("./photoCredits");
    const { inTransaction } = await import("./tickets");
    for (const e of edits) await inTransaction((c) => creditLine(c, { account: s.id, kind: "used", amount: -1, edit: String(e.id) }));
    const first = (await photosPage(`?view=credits&shop=${s.id}`)).data;
    const rest = (await photosPage(`?view=credits&shop=${s.id}&before=${first.next}`)).data;
    expect([first.rows.length, rest.rows.length, rest.next]).toEqual([30, 6, null]);
    expect([first.rows[0].balance, rest.rows[5].balance]).toEqual([65, 100]);
    const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    expect((await photosPage(`?view=credits&shop=${s.id}&from=${today}`)).data.rows).toHaveLength(30);
    expect((await photosPage(`?view=credits&shop=${s.id}&to=2020-01-01`)).data.rows).toHaveLength(0);
    /* his own page has the same lines, in the same order */
    const mine = await info(s);
    const older = await info(s, `?before=${mine.next}`);
    expect([...mine.history, ...older.history].map((l) => l.id)).toEqual([...first.rows, ...rest.rows].map((r: any) => r.id));
  });

  it("the red number beside Payments and the overview count waiting credit payments", async () => {
    const count = async () => (await call(await import("@/app/api/diwan/overview/route"), "GET", one)).data.waiting.transfers as number;
    const before = await count();
    const s = await asked();
    expect(await count()).toBe(before + 1);
    await answerTo(s.request, { confirm: true });
    expect(await count()).toBe(before);
  });
});
