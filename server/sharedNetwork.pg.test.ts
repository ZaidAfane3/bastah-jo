/* Many shoppers behind one mobile carrier's address (Zain, Orange, Umniah): one another's orders, forms and codes never
   stop them, and one address still can't fill a store. On a real Postgres; no email is sent.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_shared_test npx vitest run server/sharedNetwork.pg.test.ts */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] as { to: string; code?: string }[], ip: "" }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers({ "cf-connecting-ip": mail.ip }) }));
vi.mock("./email", async (real) => ({
  ...(await real<object>()),
  emailOn: () => true,
  sendEmail: async (e: { to: string; code?: string }) => void mail.sent.push(e),
  sendEmailSoon: () => undefined,
  sendEmailBatch: async () => 200,
}));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
type Route = (r: NextRequest, c?: unknown) => Promise<Response>;

describe.skipIf(!ok)("shoppers behind one carrier's address", () => {
  let pool: import("pg").Pool;
  let auth: typeof import("./auth");
  let crypto: typeof import("./crypto");
  const route: Record<string, Route> = {};
  let n = Date.now() % 10_000_000;
  let net = 0;
  const place = () => `198.51.${Math.floor(++net / 250)}.${net % 250}`;
  const req = (ip: string, body?: unknown, cookie = "") => {
    mail.ip = ip;
    return new NextRequest(`http://${HOST}/x`, {
      method: body === undefined ? "GET" : "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "cf-connecting-ip": ip },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  const PASS = "the right password";
  async function merchant(twoStep = false) {
    const email = `a${++n}@example.test`;
    const { rows } = await pool.query(
      `INSERT INTO accounts (name, email, email_hash, phone, phone_hash, password_hash, totp_on) VALUES ('T', $1, $2, $3, $4, $5, $6) RETURNING id`,
      [email, crypto.emailKey(email), `+9627${n}`, `q${n}`, await auth.hashPassword(PASS), twoStep],
    );
    await pool.query(`INSERT INTO shops (account_id) VALUES ($1) ON CONFLICT DO NOTHING`, [rows[0].id]);
    return { id: String(rows[0].id), email };
  }
  async function store() {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`s${k}@example.test`, `+9627${k}`])).rows[0].id);
    const slug = `aud-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [{ id: 1, name: "Oud", price: 10, quantity: 900, kind: "standard", cost: 4 }]], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug };
  }
  const buy = async (ip: string, slug: string, email = `c${++n}@example.test`) => {
    const phone = `079${1_000_000 + (++n % 8_999_999)}`;
    const r = await route.orders(req(ip, { lines: [{ id: 1, qty: 1 }], customer: { name: "Sara Test", phone, email, fulfil: "pickup", pay: "cash" }, lang: "en" }), { params: Promise.resolve({ slug }) });
    return { status: r.status, body: await r.json(), email };
  };
  const order = async (ip: string, slug: string) => (await buy(ip, slug)).status;
  const settle = () => new Promise((r) => setTimeout(r, 400));

  const coded = (to: string) => mail.sent.some((m) => m.to === to && m.code);

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [auth, crypto] = await Promise.all([import("./auth"), import("./crypto")]);
    route.login = (await import("@/app/api/auth/login/route")).POST as Route;
    route.shopperCode = (await import("@/app/api/shopper/code/route")).POST as Route;
    route.orders = (await import("@/app/api/public/store/[slug]/orders/route")).POST as unknown as Route;
    route.newsletter = (await import("@/app/api/public/store/[slug]/newsletter/route")).POST as unknown as Route;
  }, 90_000);
  afterAll(async () => void (await settle(), await pool?.end()));

  it("orders: other stores' orders and broken tries stop nobody, and one store still has its most", async () => {
    const zain = place();
    const [a, b] = [await store(), await store()];
    for (let i = 0; i < 25; i++) expect((await route.orders(req(zain, { lines: [], customer: {} }), { params: Promise.resolve({ slug: a.slug }) })).status).not.toBe(429);
    for (let i = 0; i < 40; i++) expect(await order(zain, a.slug)).toBe(200);
    expect(await order(zain, a.slug)).toBe(429);
    expect(await order(zain, b.slug)).toBe(200);
    expect(await order(place(), a.slug)).toBe(200);
  }, 60_000);

  it("orders: one address can't try without end, whatever the stores", async () => {
    const ip = place();
    let last = 0;
    for (let i = 0; i < 301; i++) last = (await route.orders(req(ip, { lines: [{ id: 1, qty: 1 }], customer: {} }), { params: Promise.resolve({ slug: `no-store-${i}` }) })).status;
    expect(last).toBe(429);
  }, 60_000);

  it("a store's list: counted at that store", async () => {
    const zain = place();
    const [a, b] = [await store(), await store()];
    const join = async (slug: string) => (await route.newsletter(req(zain, { email: `n${++n}@example.test`, lang: "ar" }), { params: Promise.resolve({ slug }) })).status;
    for (let i = 0; i < 10; i++) expect(await join(a.slug)).toBe(200);
    expect(await join(a.slug)).toBe(429);
    expect(await join(b.slug)).toBe(200);
  }, 60_000);

  it("sign-in codes: the 25th shopper gets his, and a merchant with 2-step on gets his too", async () => {
    const zain = place();
    const s = await store();
    const emails: string[] = [];
    for (let i = 0; i < 25; i++) emails.push((await buy(place(), s.slug)).email);
    for (const email of emails) expect((await route.shopperCode(req(zain, { email, lang: "ar" }))).status).toBe(200);
    await vi.waitFor(() => expect(emails.filter(coded)).toHaveLength(25), { timeout: 5_000 });
    const m = await merchant(true);
    expect(await (await route.login(req(zain, { id: m.email, password: PASS, lang: "ar" }))).json()).toMatchObject({ result: "code", sent: true });
    expect(coded(m.email)).toBe(true);
  }, 60_000);
});
