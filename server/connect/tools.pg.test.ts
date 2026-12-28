/* What the questions of «بسطة في Claude» answer about a store with real orders on a real Postgres: placed, delivered,
   returned and refunded the way the store and the dashboard do it. It writes rows, so it runs only with LOCAL_PG=1 and a
   DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_tools_test npx vitest run server/connect/tools.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PLANS_DEFAULT } from "@/components/plans";
import { RETURNS_DEFAULT } from "@/components/returnRules";
import { TOOLS } from "./tools";

/* no email leaves a test */
vi.mock("../email", async (real) => ({
  ...(await real<typeof import("../email")>()),
  emailOn: () => true,
  sendEmail: async () => {},
  sendEmailSoon: () => {},
  sendEmailBatch: async () => 200,
}));
vi.mock("../resendPace", () => ({ PACE_MS: 0, resendTurn: async () => {} }));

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
type Json = Record<string, unknown>;

describe.skipIf(!ok)("the answers about a store with orders, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; slug: string; cookie: string };

  const req = (path: string, body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, { method: body === undefined ? "GET" : "POST", headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

  async function store(): Promise<Store> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`t${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const slug = `tls-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, setup_done = 9, published = true, plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: ["cash", "cliq"], shipping: { mode: "seen" } };
    const products = [
      { id: 1, name: "عود", nameAr: "عود", nameEn: "Oud", price: 10, quantity: 50, kind: "standard", categories: ["عطور"], brand: "Rasasi" },
      { id: 2, name: "أحمر شفاه", price: 5, quantity: 50, kind: "standard", categories: ["Makeup"] },
      { id: 3, name: "Shirt", price: 8, quantity: 10, kind: "clothing", sizes: [{ name: "M", quantity: 10 }], skus: { "s:M": "TS-M" }, categories: [] },
    ];
    const values = { "seen-setup": setup, "seen-products": products, "seen-storefront": {}, "seen-categories": [{ id: "c1", ar: "عطور", en: "Perfumes" }] };
    for (const [key, value] of Object.entries(values)) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, req("/"), id);
    return { id, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }

  const newPhone = () => `079${1_000_000 + ((++n * 7919) % 8_999_999)}`;
  /* a customer's order, moved on to the statuses given; its number and its id on the server */
  async function order(s: Store, lines: { id: number; qty: number }[], to: string[] = [], customer: Json = {}, lang = "en") {
    const { placeStoreOrder, setStoreOrderStatus } = await import("../storeOrders");
    const r = await placeStoreOrder(s.slug, { lines, customer: { name: "Sara Secret", phone: newPhone(), email: `private${++n}@example.test`, fulfil: "pickup", pay: "cash", ...customer }, lang });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const { rows } = await pool.query(`SELECT id, number FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id]);
    for (const st of to) expect(await setStoreOrderStatus(s.id, String(rows[0].id), st)).toMatchObject({ result: "ok" });
    return { id: String(rows[0].id), number: Number(rows[0].number) };
  }
  const DELIVERED = ["processing", "delivered"];

  const ask = async (s: Store, name: string, args: Json = {}) => {
    const said = await TOOLS.find((t) => t.name === name)?.run(s.id, args);
    for (const secret of ["Sara Secret", "079", "Street 9", "private", "example.test", "Private note"]) expect(JSON.stringify(said), secret).not.toContain(secret);
    return said as Json & { total: number; list: Json[]; figures: Json };
  };
  const numbers = async (s: Store, args: Json) => (await ask(s, "find_orders", args)).list.map((o) => o.number);
  const names = async (s: Store, args: Json) => (await ask(s, "find_products", args)).list.map((p) => p.name);

  beforeAll(async () => {
    pool = await (await import("../db")).db();
    for (const [key, value] of [["plans", PLANS_DEFAULT], ["order_returns", RETURNS_DEFAULT]] as const) await pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  }, 60_000);

  it("a cash order is paid once it is delivered, a CliQ one once its payment is marked received", async () => {
    const s = await store();
    const cash = await order(s, [{ id: 1, qty: 4 }], DELIVERED);
    const waiting = await order(s, [{ id: 1, qty: 1 }], ["processing"]);
    const cliq = await order(s, [{ id: 1, qty: 1 }], DELIVERED, { pay: "cliq" });
    expect(await ask(s, "get_order", { number: cash.number })).toMatchObject({ status: "delivered", total: 40, paid: true });
    expect((await ask(s, "find_orders")).list.map((o) => [o.number, o.paid])).toEqual([[cliq.number, false], [waiting.number, false], [cash.number, true]]);
    expect(await (await import("../storeOrders")).confirmStoreOrderPayment(s.id, cliq.id)).toMatchObject({ result: "ok" });
    expect(await ask(s, "get_order", { number: cliq.number })).toMatchObject({ paid: true });
  }, 60_000);

  it("money given back is told: on the order, and in the figures as the Reports page has them", async () => {
    const s = await store();
    const part = await order(s, [{ id: 1, qty: 4 }, { id: 2, qty: 1 }], DELIVERED);
    const whole = await order(s, [{ id: 1, qty: 1 }], [...DELIVERED, "refunded"]);
    const never = await order(s, [{ id: 2, qty: 1 }], ["processing", "refunded"]);
    const a = await (await import("../returns")).askReturn({ accountId: s.id, source: "store", number: part.number }, { lines: [{ i: 0, q: 2 }], reason: "damaged", note: "Private note" }, "customer");
    if (a.result !== "ok") throw new Error(a.result);
    const { POST } = await import("@/app/api/returns/[id]/route");
    for (const body of [{ step: "accept" }, { step: "receive", stock: [true] }, { step: "refund", amount: 20, pay: "cash" }]) expect((await POST(req(`/api/returns/${a.id}`, body, s.cookie), { params: Promise.resolve({ id: a.id }) })).status, body.step).toBe(200);

    const one = await ask(s, "get_order", { number: part.number });
    expect(one).toMatchObject({ status: "delivered", total: 45, refunded_amount: 20, products: [{ name: "عود", quantity: 4, returned: 2 }, { quantity: 1 }] });
    expect((one.products as Json[])[1]).not.toHaveProperty("returned");
    expect(await ask(s, "get_order", { number: whole.number })).toMatchObject({ status: "refunded", total: 10, refunded_amount: 10 });
    /* refunded before it was ever paid: nothing was given back */
    expect(await ask(s, "get_order", { number: never.number })).not.toHaveProperty("refunded_amount");

    const { figures } = await ask(s, "sales_report");
    expect(figures).toMatchObject({ net_sales: 55, refunds: 30, net_sales_after_refunds: 25 });
    expect((await ask(s, "store_summary")).this_month).toEqual(figures);
    const m = (await import("@/components/closedMonths")).monthOf(Date.now());
    const { GET } = await import("@/app/api/closed-months/route");
    const page = (await (await GET(req(`/api/closed-months?part=figures&period=${encodeURIComponent(JSON.stringify({ kind: "month", year: Number(m.slice(0, 4)), month: Number(m.slice(5)) }))}`, undefined, s.cookie))).json()) as { figures: { sum: { figures: { net: number }; refunds: { net: number }; afterRefunds: number } } };
    expect([figures.net_sales, figures.refunds, figures.net_sales_after_refunds]).toEqual([page.figures.sum.figures.net, page.figures.sum.refunds.net, page.figures.sum.afterRefunds]);
  }, 60_000);

  it("a city is found, and told, whatever language its checkout was in", async () => {
    const s = await store();
    const to = (city: string) => ({ fulfil: "delivery", city, address: "Street 9" });
    const ar = await order(s, [{ id: 1, qty: 1 }], [], to("إربد"), "ar");
    const en = await order(s, [{ id: 1, qty: 1 }], [], to("Irbid"));
    await order(s, [{ id: 1, qty: 1 }], [], to("Amman"));
    await order(s, [{ id: 1, qty: 1 }]);
    for (const city of ["Irbid", "irb", "إربد", "اربد"]) expect(await numbers(s, { city }), city).toEqual([en.number, ar.number]);
    expect((await ask(s, "find_orders", { city: "Irbid" })).list.map((o) => o.city)).toEqual(["Irbid", "Irbid"]);
    expect(await numbers(s, { city: "Aqaba" })).toEqual([]);
  }, 60_000);

  it("... and one Diwan added to Bastah Ship's list", async () => {
    const { SETTING_DEFAULTS } = await import("@/components/diwan/platformSettings");
    const ship = SETTING_DEFAULTS.dukkan_ship;
    const save = async (value: object) => void (await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('dukkan_ship', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify(value)]));
    await save({ ...ship, cities: [...ship.cities, { en: "Ramtha", ar: "الرمثا" }] });
    try {
      const s = await store();
      const ar = await order(s, [{ id: 1, qty: 1 }], [], { fulfil: "delivery", city: "الرمثا", address: "Street 9" }, "ar");
      const en = await order(s, [{ id: 1, qty: 1 }], [], { fulfil: "delivery", city: "Ramtha", address: "Street 9" });
      for (const city of ["Ramtha", "الرمثا"]) expect(await numbers(s, { city }), city).toEqual([en.number, ar.number]);
      expect(await ask(s, "get_order", { number: ar.number })).toMatchObject({ city: "Ramtha" });
    } finally {
      await pool.query(`DELETE FROM platform_settings WHERE key = 'dukkan_ship'`);
    }
  }, 60_000);

  it("an order he added and deleted is told apart from a cancelled one", async () => {
    const s = await store();
    const at = Date.now();
    const own = { customer: "Sara Secret", phone: "", items: [{ id: 1, name: "عود", qty: 1, price: 10 }], total: 10, channel: 0, status: "cancelled", created: at };
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2)`, [s.id, JSON.stringify([{ ...own, id: 1001 }, { ...own, id: 1002, deletedWhy: "Private note" }])]);
    expect((await ask(s, "find_orders", { status: "cancelled" })).list.map((o) => [o.number, o.deleted])).toEqual([[1002, true], [1001, undefined]]);
    expect(await ask(s, "store_summary")).toMatchObject({ orders_by_status: { cancelled: 2 }, of_the_cancelled_deleted_by_the_merchant: 1 });
  }, 60_000);

  it("a product is found by either of its names, its codes and either name of its category, folded as the dashboard folds", async () => {
    const s = await store();
    const oud = await order(s, [{ id: 1, qty: 1 }]);
    const lips = await order(s, [{ id: 2, qty: 1 }]);
    for (const product of ["Oud", "oud", "عود"]) expect(await numbers(s, { product }), product).toEqual([oud.number]);
    expect(await numbers(s, { product: "احمر" })).toEqual([lips.number]);
    expect(await numbers(s, { product: "Musk" })).toEqual([]);
    for (const text of ["Oud", "عود", "rasasi"]) expect(await names(s, { text }), text).toEqual(["عود"]);
    expect(await names(s, { text: "احمر" })).toEqual(["أحمر شفاه"]);
    expect(await names(s, { text: "ts-m" })).toEqual(["Shirt"]);
    for (const category of ["Perfumes", "عطور"]) expect(await names(s, { category }), category).toEqual(["عود"]);
    expect(await names(s, { category: "Shoes" })).toEqual([]);
  }, 60_000);

  it("a new customer who bought twice is not called a returning one", async () => {
    const s = await store();
    const phone = newPhone();
    for (let i = 0; i < 2; i++) await order(s, [{ id: 1, qty: 1 }], DELIVERED, { phone });
    const { figures } = await ask(s, "sales_report");
    expect(figures).toMatchObject({ customers_who_bought: 1, new_customers_who_bought: 1, customers_who_bought_more_than_once: 1 });
    expect(figures).not.toHaveProperty("returning_customers");
  }, 60_000);
});
