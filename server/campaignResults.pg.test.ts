/* Campaign results on a real Postgres, through the store's own routes: a visit and an order from a campaign's link, what
   is left out, the roll-up of older days, and that nobody reads or uses another store's campaigns. It writes rows, so it
   runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in
   _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_test npx vitest run server/campaignResults.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, expect, it, vi, describe } from "vitest";
import type { CampaignReport } from "@/components/campaignLinks";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));
vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => {} }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers() }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";

describe.skipIf(!ok)("campaign results on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  type Shop = { id: string; slug: string; cookie: string };
  const req = (path: string, method: string, body: unknown, ip: string, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "user-agent": UA, "content-type": "application/json", "x-forwarded-for": ip }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const newIp = () => `10.${(++n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;

  async function store(): Promise<Shop> {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`cr${k}@example.test`, `+9627${k}`])).rows[0].id);
    const slug = `cr-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`,
      [id, slug],
    );
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [{ id: 1, name: "Oud", price: 10, quantity: 50, kind: "standard" }]]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("/", "GET", undefined, newIp()), id);
    return { id, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const visit = async (s: Shop, ip: string, body: Record<string, unknown> = {}) => {
    const { recordVisit } = await import("./storeVisits");
    return recordVisit(req(`/api/public/store/${s.slug}/visit`, "POST", undefined, ip), s.slug, { kind: "home", ...body }, async () => null);
  };
  /* `campaign`: what the browser's note says (components/storefront/campaignNote.ts) */
  async function order(s: Shop, ip: string, qty = 1, campaign?: unknown, cookie = ""): Promise<string> {
    const { POST } = await import("@/app/api/public/store/[slug]/orders/route");
    const k = ++n;
    const body = { lines: [{ id: 1, qty }], customer: { name: "Sara Test", phone: `079${1_000_000 + (k % 8_999_999)}`, email: `c${k}@example.test`, fulfil: "pickup", pay: "cash" }, ...(campaign ? { campaign } : {}), lang: "en" };
    const r = await POST(req(`/api/public/store/${s.slug}/orders`, "POST", body, ip, cookie), { params: Promise.resolve({ slug: s.slug }) });
    expect(r.status).toBe(200);
    return String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id])).rows[0].id);
  }
  const deliver = async (s: Shop, id: string) => {
    const { setStoreOrderStatus } = await import("./storeOrders");
    for (const st of ["processing", "delivered"]) expect(await setStoreOrderStatus(s.id, id, st)).toMatchObject({ result: "ok" });
  };
  async function create(s: Shop, name: string, page = "") {
    const { POST } = await import("@/app/api/campaign-results/route");
    const r = await POST(req("/api/campaign-results", "POST", { name, page }, newIp(), s.cookie));
    return { status: r.status, body: await r.json() };
  }
  async function report(s: Shop, period = "last30"): Promise<CampaignReport> {
    const { GET } = await import("@/app/api/campaign-results/route");
    const r = await GET(req(`/api/campaign-results?period=${period}`, "GET", undefined, newIp(), s.cookie));
    expect(r.status).toBe(200);
    return (await r.json()).report;
  }

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = await (await import("./db")).db();
  });
  afterAll(async () => void (await pool?.end()));

  it("counts the visit, the order and the sale of a campaign's link, by place", async () => {
    const s = await store();
    const code = (await create(s, "Ramadan")).body.campaign.code as string;
    const [a, b, direct] = [newIp(), newIp(), newIp()];
    expect(await visit(s, a, { utm: "instagram", campaign: code })).toBe(true);
    await visit(s, a, { kind: "product", product: 1 });
    /* the page reloaded: still the same visit */
    await visit(s, a, { utm: "instagram", campaign: code });
    await visit(s, b, { utm: "tiktok", campaign: code });
    await visit(s, direct);
    await deliver(s, await order(s, a, 2, { code, utm: "instagram" }));
    await order(s, b, 1, { code, utm: "tiktok" });
    await order(s, direct);
    const r = await report(s);
    expect(r.campaigns).toHaveLength(1);
    expect(r.campaigns[0]).toMatchObject({ name: "Ramadan", kind: "links", visits: 2, orders: 2, sales: 20, waiting: 10 });
    expect(r.campaigns[0].places.map((p) => [p.place, p.visits, p.orders, p.sales])).toEqual([["instagram", 1, 1, 20], ["tiktok", 1, 1, 0]]);
    expect(r.total).toEqual({ visits: 2, orders: 2, sales: 20, waiting: 10 });
    /* nothing on the order says which visitor it was */
    const { rows } = await pool.query(`SELECT to_jsonb(o)::text AS o FROM store_orders o WHERE account_id = $1`, [s.id]);
    const keys = (await pool.query(`SELECT DISTINCT visitor FROM store_visits WHERE account_id = $1`, [s.id])).rows;
    for (const k of keys) for (const o of rows) expect(o.o).not.toContain(k.visitor);
  });

  it("counts each browser that opened the link, and an order from wherever its browser is by then", async () => {
    const s = await store();
    const code = (await create(s, "Ad")).body.campaign.code as string;
    const shared = newIp();
    /* five people behind one address with the same kind of phone, each browser saying it opened the link */
    for (let i = 0; i < 5; i++) await visit(s, shared, { utm: "instagram", campaign: code, opened: true });
    /* another one there who never opened it buys: not the campaign's */
    await order(s, shared);
    expect((await report(s)).campaigns[0]).toMatchObject({ visits: 5, orders: 0 });
    /* one of the five, on mobile data by then */
    await deliver(s, await order(s, newIp(), 1, { code, utm: "instagram" }));
    expect((await report(s)).campaigns[0]).toMatchObject({ visits: 5, orders: 1, sales: 10 });
    /* a browser that keeps nothing doesn't say so: the page reloaded is the same visit */
    const ip = newIp();
    for (let i = 0; i < 3; i++) await visit(s, ip, { utm: "tiktok", campaign: code });
    expect((await report(s)).campaigns[0].visits).toBe(6);
  });

  it("leaves out the merchant's own try, a deleted campaign and a note that is not one", async () => {
    const s = await store();
    const made = (await create(s, "Ad")).body.campaign as { id: string; code: string };
    await order(s, newIp(), 1, { code: made.code, utm: "instagram" }, s.cookie);
    for (const bad of ["x", made.code, [made.code], { code: 5 }, { code: "campaign1" }, { code: { a: 1 }, utm: {} }]) await order(s, newIp(), 1, bad);
    expect((await report(s)).campaigns[0].orders).toBe(0);
    await order(s, newIp(), 1, { code: made.code, utm: { a: 1 } });
    expect((await report(s)).campaigns[0].orders).toBe(1);
    await pool.query(`DELETE FROM ad_campaigns WHERE id = $1`, [made.id]);
    const id = await order(s, newIp(), 1, { code: made.code, utm: "instagram" });
    expect((await pool.query(`SELECT campaign FROM store_orders WHERE id = $1`, [id])).rows[0].campaign).toBeNull();
  });

  it("keeps the numbers when older days are rolled up", async () => {
    const s = await store();
    const code = (await create(s, "Old")).body.campaign.code as string;
    for (let i = 0; i < 3; i++) await visit(s, newIp(), { utm: "whatsapp", campaign: code });
    await pool.query(`UPDATE store_visits SET at = at - interval '5 days' WHERE account_id = $1`, [s.id]);
    const before = (await report(s)).campaigns[0];
    const { rollUpVisits } = await import("./storeVisits");
    await rollUpVisits(pool);
    expect((await pool.query(`SELECT count(*)::int AS n FROM store_visits WHERE account_id = $1`, [s.id])).rows[0].n).toBe(0);
    expect((await report(s)).campaigns[0]).toEqual(before);
    expect(before.visits).toBe(3);
    const today = newIp();
    await visit(s, today, { utm: "whatsapp", campaign: code });
    expect((await report(s)).campaigns[0].visits).toBe(4);
  });

  it("keeps each store's campaigns its own", async () => {
    const [mine, other] = [await store(), await store()];
    const made = (await create(mine, "Mine")).body.campaign as { id: string; code: string };
    /* another store's code, and a made-up one, count as ordinary visits */
    const ip = newIp();
    expect(await visit(other, ip, { utm: "instagram", campaign: made.code })).toBe(true);
    await visit(other, newIp(), { utm: "instagram", campaign: "czzzzzzzz" });
    await order(other, ip, 1, { code: made.code, utm: "instagram" });
    expect((await pool.query(`SELECT count(*)::int AS n FROM store_visits WHERE account_id = $1 AND campaign IS NOT NULL`, [other.id])).rows[0].n).toBe(0);
    expect(await report(other)).toMatchObject({ campaigns: [], total: { visits: 0, orders: 0 } });
    const { DELETE } = await import("@/app/api/campaign-results/[id]/route");
    const del = (s: Shop) => DELETE(req(`/api/campaign-results/${made.id}`, "DELETE", undefined, newIp(), s.cookie), { params: Promise.resolve({ id: made.id }) });
    expect((await del(other)).status).toBe(404);
    expect((await report(mine)).campaigns).toHaveLength(1);
    expect((await del(mine)).status).toBe(200);
    expect((await report(mine)).campaigns).toHaveLength(0);
  });

  it("refuses a page outside the store, and asks for a sign-in", async () => {
    const s = await store();
    expect(await create(s, "X", "https://evil.com/x")).toEqual({ status: 400, body: { result: "invalid", fields: ["page"] } });
    const { GET } = await import("@/app/api/campaign-results/route");
    expect((await GET(req("/api/campaign-results", "GET", undefined, newIp()))).status).toBe(401);
  });

  it("shows a campaign email with its results, by the code its links carry", async () => {
    const s = await store();
    const { SITE_HOST } = await import("@/components/siteAddress");
    const { seal, blind } = await import("./crypto");
    const url = `https://${SITE_HOST}/${s.slug}`;
    const add = async (labelled: boolean) =>
      String((await pool.query(`INSERT INTO store_campaigns (account_id, channel, subject, button_url, audience, status, tracked, labelled, started_at) VALUES ($1, 'email', $2, $3, '{}', 'sent', true, $4, now()) RETURNING id`, [s.id, seal("Offers"), seal(url), labelled])).rows[0].id);
    const { noteCampaignView } = await import("./campaigns");
    const hash = blind("reader").slice(0, 64);
    const token = (id: string) => `${id}-${hash}-${blind(`campaign-track:${id}:${hash}`).slice(0, 32)}`;
    const [now, before] = [await add(true), await add(false)];
    const at = new URL(String((await noteCampaignView(token(now), true)).url)).searchParams;
    const [utm, medium, code] = ["utm_source", "utm_medium", "utm_campaign"].map((k) => String(at.get(k)));
    expect(code).toBe(`e${now}`);
    const ip = newIp();
    await visit(s, ip, { utm, medium, campaign: code, opened: true });
    await order(s, ip, 1, { code, utm });
    /* one sent before its links carried a code is pressed late: a visit as any other */
    await visit(s, newIp(), { utm, medium, campaign: `e${before}`, opened: true });
    const r = await report(s);
    expect(r.campaigns.map((c) => [c.kind, c.name, c.visits, c.orders])).toEqual([["email", "Offers", 1, 1]]);
  });
});
