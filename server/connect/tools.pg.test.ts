/* What the questions of «بسطة في Claude» answer about a store with real orders on a real Postgres: placed, delivered,
   returned and refunded the way the store and the dashboard do it. It writes rows, so it runs only with LOCAL_PG=1 and a
   DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_tools_test npx vitest run server/connect/tools.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PLANS_DEFAULT } from "@/components/plans";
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
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, ["plans", JSON.stringify(PLANS_DEFAULT)]);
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

  /* A store of three months, with everything that can make an order read differently: returns, refunds undone, orders at a
     Jordan day's first and last moment, months already closed with changes their closing did not see, and orders of his
     own, some with a store order's number */
  async function busyStore(): Promise<Store> {
    const s = await store();
    await pool.query(`UPDATE accounts SET created_at = now() - interval '100 days' WHERE id = $1`, [s.id]);
    const to = (city: string) => ({ fulfil: "delivery", city, address: "Street 9" });
    await order(s, [{ id: 1, qty: 3 }, { id: 2, qty: 1 }], [], to("إربد"), "ar");
    await order(s, [{ id: 2, qty: 2 }], [], to("Irbid"));
    await order(s, [{ id: 1, qty: 2 }], [], { pay: "cliq" });
    const cols = "account_id, items, subtotal, discount, delivery_fee, total, fulfil, customer_name, customer_phone, customer_phone_hash, customer_email, customer_email_hash, city, address, payment_method, ship_by, lang";
    await pool.query(
      `INSERT INTO store_orders (${cols}, number, status, payment_status, created_at, fee_open)
       SELECT ${cols}, 4100 + g, (ARRAY['pending','processing','shipping','delivered','cancelled','refunded'])[1 + g % 6], CASE WHEN g % 4 = 0 THEN 'paid' ELSE 'test' END,
              date_trunc('day', now(), 'UTC') - interval '3 hours' - g * interval '12 hours' - CASE WHEN g % 14 = 0 THEN interval '1 millisecond' ELSE interval '0' END, g % 7 = 0
         FROM generate_series(1, 160) g JOIN (SELECT o.*, row_number() OVER (ORDER BY id) - 1 AS nth FROM store_orders o WHERE account_id = $1) o ON o.nth = (g / 6) % 3`,
      [s.id],
    );
    const history = (from: string | null, to: string, days: number, where: string, source = "store") =>
      pool.query(
        `INSERT INTO order_status_history (account_id, order_no, store_order_id, source, from_value, to_value, actor, changed_at)
         SELECT account_id, number, id, $2, $3, $4, 'merchant', created_at + $5 * interval '1 day' FROM store_orders WHERE account_id = $1 AND number > 4100 AND ${where}`,
        [s.id, source, from, to, days],
      );
    const back = (days: number, where: string) =>
      pool.query(
        `INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, lines, actor, refunded_at, undone_at)
         SELECT account_id, number, id, 'store', 5, '[{"i":0,"q":1,"b":1,"n":5000}]', 'merchant', created_at + $2 * interval '1 day', CASE WHEN number % 5 = 0 THEN created_at + ($2 + 1) * interval '1 day' END
           FROM store_orders WHERE account_id = $1 AND number > 4100 AND ${where}`,
        [s.id, days],
      );
    await history(null, "pending", 0, "number % 9 <> 0");
    await history("pending", "delivered", 1, "status IN ('delivered', 'refunded') AND number % 11 <> 0");
    await history("delivered", "refunded", 2, "status = 'refunded'");
    await pool.query(`INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor, refunded_at) SELECT account_id, number, id, 'store', total, 'merchant', created_at + interval '2 days' FROM store_orders WHERE account_id = $1 AND number > 4100 AND status = 'refunded'`, [s.id]);
    await back(2, "status = 'delivered' AND number % 4 = 1");
    /* his own: 60 with their numbers, one with a store order's, two with one number */
    const own = Array.from({ length: 63 }, (_, i) => ({
      id: i < 60 ? 9001 + i : i === 60 ? 4110 : 9500,
      customer: "Sara Secret", phone: "0791234567", address: "Street 9", note: "Private note",
      items: [{ id: 1 + (i % 3), name: ["عود", "أحمر شفاه", "Shirt"][i % 3], qty: 2, price: 5 }],
      total: 10, channel: 0, pay: "cash", fulfil: "delivery", city: i % 2 ? "Irbid" : "إربد",
      status: (["pending", "delivered", "cancelled", "refunded"] as const)[i % 4], created: Date.now() - i * 31 * 3_600_000,
      ...(i % 8 === 2 ? { deletedWhy: "Private note" } : {}),
    }));
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2)`, [s.id, JSON.stringify(own)]);
    for (const o of own.filter((x) => x.status === "refunded")) {
      for (const [from, to, days] of [[null, "pending", 33], ["pending", "delivered", 34], ["delivered", "refunded", 35]] as const)
        await pool.query(`INSERT INTO order_status_history (account_id, order_no, source, from_value, to_value, actor, changed_at) VALUES ($1, $2, 'hand', $3, $4, 'merchant', to_timestamp($5 / 1000.0))`, [s.id, o.id, from, to, o.created + days * 86_400_000]);
      await pool.query(`INSERT INTO order_refunds (account_id, order_no, source, amount, actor) VALUES ($1, $2, 'hand', 10, 'merchant')`, [s.id, o.id]);
    }
    /* the months that ended are closed; then changes stamped inside them that their closing did not see */
    await ask(s, "sales_report");
    expect((await pool.query(`SELECT count(*)::int AS n FROM closed_months WHERE account_id = $1`, [s.id])).rows[0].n).toBeGreaterThan(0);
    await history("pending", "delivered", 1, "status IN ('delivered', 'refunded') AND number % 11 = 0");
    await back(1, "status = 'delivered' AND number % 4 = 3");
    return s;
  }

  it("an order, a page of them and the products are answered as from the whole store read at once", async () => {
    const s = await busyStore();
    const { storeInputs } = await import("../closedMonths");
    const { jordanDayKey } = await import("@/components/jordanTime");
    const { searchMatches } = await import("@/components/foldText");
    const { inBin, inLang, KNOWN_CITIES } = await import("@/components/safeOrder");
    const { STATUS_KEYS } = await import("@/components/orderKeys");
    const { orderOut, productOut } = await import("./tools");
    const { orders, products } = await storeInputs(s.id, pool as never);
    type Row = (typeof orders)[number] & { placed?: number };
    const at = (o: Row) => o.placed ?? o.created;
    const sorted = [...(orders as Row[])].sort((a, b) => at(b) - at(a) || b.id - a.id);
    const names = new Map(products.map((p) => [p.id, [p.name, p.nameAr, p.nameEn]]));
    const page = (all: Json[], from: number) => ({ total: all.length, ...(from + 50 < all.length ? { next_start: from + 50 } : {}), list: all.slice(from, from + 50) });
    type Asked = { status?: string; from?: string; to?: string; product?: string; city?: string; start?: number };
    const whole = (a: Asked) =>
      page(
        sorted
          .filter((o) => {
            const day = jordanDayKey(at(o));
            return (
              (!a.status || o.status === a.status) && (!a.from || day >= a.from) && (!a.to || day <= a.to) &&
              (!a.product || !!o.items?.some((i) => searchMatches([i.name, ...(names.get(i.id ?? 0) ?? [])], a.product as string))) &&
              (!a.city || (o.fulfil !== "pickup" && !!o.city && searchMatches([inLang(o.city, KNOWN_CITIES, "en"), inLang(o.city, KNOWN_CITIES, "ar")], a.city)))
            );
          })
          .map((o) => orderOut(o)),
        a.start ?? 0,
      );

    /* as it was compared: closed months moved some of these changes, and the refunds and returns are there to be told */
    expect((orders as Row[]).filter((o) => o.placed !== undefined).length).toBeGreaterThan(0);
    expect(orders.map((o) => orderOut(o)).filter((o) => o.refunded_amount).length).toBeGreaterThan(20);

    for (const n of new Set(orders.map((o) => o.id))) expect(await ask(s, "get_order", { number: n }), String(n)).toEqual(orderOut(orders.find((o) => o.id === n) as Row));
    /* the store order wins over his own with its number */
    expect(await ask(s, "get_order", { number: 4110 })).toMatchObject({ from: "online store" });
    await expect(ask(s, "get_order", { number: 77 })).rejects.toThrow("This store has no order 77.");
    await expect(ask(s, "get_order")).rejects.toThrow('"number" is needed.');

    /* a day's first moment, and the last one of another */
    const [first, last] = [4112, 4114].map((n) => at((orders as Row[]).find((o) => o.id === n) as Row));
    expect([first - 1, last + 1].map((t) => jordanDayKey(t))).not.toEqual([first, last].map((t) => jordanDayKey(t)));
    const [edge, edge2] = [first, last].map((t) => jordanDayKey(t));
    const asks: Asked[] = [{}, { start: 50 }, { start: 200 }, { start: 9999 }, { from: "2026-12-31", to: "2026-01-01" }, { from: "0001-01-01" }];
    for (const status of [undefined, ...STATUS_KEYS])
      for (const more of [{}, { city: "Irbid" }, { city: "اربد" }, { product: "Oud" }, { product: "احمر" }, { product: "Musk" }, { from: edge }, { to: edge2 }, { from: edge2, to: edge2 }, { from: edge, to: edge }, { start: 20 }, { from: edge, to: edge, product: "عود" }]) asks.push({ ...(status ? { status } : {}), ...more });
    for (const a of asks) expect(JSON.stringify(await ask(s, "find_orders", a)), JSON.stringify(a)).toBe(JSON.stringify(whole(a)));
    expect(await ask(s, "find_products")).toEqual(page(products.filter((p) => !inBin(p)).map(productOut), 0));
    const { orders_by_status: by, products: count } = await ask(s, "store_summary");
    expect(by).toEqual(Object.fromEntries(STATUS_KEYS.map((k) => [k, orders.filter((o) => o.status === k).length])));
    expect(count).toMatchObject({ all: 3 });
  }, 120_000);

  it("one order or the products never read the store's other orders, and the summary reads them once", async () => {
    const s = await busyStore();
    const real = pool.query.bind(pool);
    const asked = async (name: string, args: Json = {}) => {
      const sent: { sql: string; rows: number }[] = [];
      const spy = vi.spyOn(pool, "query").mockImplementation((async (sql: string, values: unknown[]) => {
        const got = await real(sql, values);
        sent.push({ sql, rows: got.rows.length });
        return got;
      }) as never);
      try {
        await ask(s, name, args);
      } finally {
        spy.mockRestore();
      }
      const orders = sent.filter((x) => /FROM (store_orders|order_status_history|order_refunds)\b/.test(x.sql));
      return { orders: orders.filter((x) => /FROM store_orders\b/.test(x.sql)), rows: orders.reduce((n, x) => n + x.rows, 0) };
    };
    expect((await asked("get_order", { number: 4106 })).rows).toBeLessThan(10);
    /* one of his own: only its own history */
    expect((await asked("get_order", { number: 9004 })).rows).toBeLessThan(10);
    expect((await asked("find_products")).rows).toBe(0);
    /* a page: only its 50 orders, with their history (at most 4 rows each here) */
    expect((await asked("find_orders")).rows).toBeLessThan(1 + 50 + 50 + 50 * 4);
    expect((await asked("store_summary")).orders).toHaveLength(1);
  }, 60_000);
});
