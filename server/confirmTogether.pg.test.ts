/* Many new orders confirmed at the same moment (server/confirmLine.ts, storeOrders.ts confirmTogether) leave exactly what
   confirming them one after the other leaves: each order's answer, status and lines, the stock, its history, the bell and
   the emails. Compared on two stores with the same made-up products and orders. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on this computer
   whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_together_test npx vitest run server/confirmTogether.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type Mail = { to: string; subject: string; text?: string };
const mails = vi.hoisted(() => [] as unknown[]) as Mail[];
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async (e: Mail) => void mails.push(e),
  sendEmailSoon: (e: Mail) => void mails.push(e),
  sendEmailBatch: async (l: Mail[]) => (mails.push(...l), 200),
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

/* the same numbers every run */
function dice(seed: number) {
  let s = seed;
  const next = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
  return { below: (n: number) => Math.floor(next() * n), one: <T,>(l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(next() * l.length))] };
}

describe.skipIf(!ok)("new orders confirmed at the same moment", () => {
  let pool: import("pg").Pool;
  let so: typeof import("./storeOrders");
  let n = Date.now() % 1_000_000_000;

  type Shop = { id: string; email: string; orders: string[] };
  type NewOrder = { items: unknown; pay?: string; status?: string; paid?: string; taken?: boolean };
  async function store(products: unknown, orders: NewOrder[]): Promise<Shop> {
    const k = ++n;
    const email = `m${k}@example.test`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, `together-${k}`]);
    if (products !== undefined) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-products', $2)`, [id, typeof products === "string" ? products : JSON.stringify(products)]);
    const ids: string[] = [];
    for (const [i, o] of orders.entries())
      ids.push(String((await pool.query(
        `INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_email, payment_method, payment_status, stock_taken, lang) VALUES ($1, $2, $3, $4, 10, 10, 'pickup', 'Sara', $5, $6, $7, $8, 'en') RETURNING id`,
        [id, 1001 + i, o.status ?? "pending", JSON.stringify(o.items), `c${i}@example.test`, o.pay ?? "cash", o.paid ?? "test", o.taken ?? false],
      )).rows[0].id));
    return { id, email, orders: ids };
  }
  const confirm = (s: Shop, id: string) => so.setStoreOrderStatus(s.id, id, "processing", "pending");
  const products = async (s: Shop) => (await pool.query(`SELECT value, plain_len FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [s.id])).rows[0] as { value: string; plain_len: number };
  /* everything a confirmation writes, without what differs between two stores (ids, times) */
  async function left(s: Shop) {
    const list = async (sql: string) => (await pool.query(sql, [s.id])).rows;
    return {
      products: await products(s),
      orders: await list(`SELECT number, status, items, payment_status, stock_taken, total, delivered_at, archived_at, ship_state FROM store_orders WHERE account_id = $1 ORDER BY number`),
      stock: await list(`SELECT product_id, size, colour, change, stock_after, reason, order_no, from_unlimited FROM stock_history WHERE account_id = $1 ORDER BY id`),
      history: await list(`SELECT order_no, field, from_value, to_value, actor FROM order_status_history WHERE account_id = $1 ORDER BY order_no, id`),
      bell: await list(`SELECT kind, params FROM notifications WHERE account_id = $1 ORDER BY id`),
    };
  }
  /* how many transactions the orders' changes were made in */
  const changes = async (s: Shop) => Number((await pool.query(`SELECT count(DISTINCT xmin::text)::int AS n FROM order_status_history WHERE account_id = $1`, [s.id])).rows[0].n);
  const rev = async (s: Shop) => Number((await pool.query(`SELECT rev FROM store_rev WHERE account_id = $1`, [s.id])).rows[0]?.rev ?? 0);
  /* the orders whose customers get the "confirmed" email (claimed once an order; the emails then wait their turn), and
     the merchant's stock emails */
  const told = async (s: Shop) => (await pool.query(`SELECT o.number FROM store_order_notices_sent n JOIN store_orders o ON o.id = n.order_id WHERE o.account_id = $1 AND n.step = 'confirmed' ORDER BY o.number`, [s.id])).rows.map((r) => r.number as number);
  const tellsAll = (s: Shop, numbers: number[]) => vi.waitFor(async () => expect(await told(s)).toEqual(numbers), 10_000);
  const stockMails = (s: Shop) => vi.waitFor(() => expect(mails.filter((m) => m.to === s.email)).toHaveLength(2), 5000);

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    so = await import("./storeOrders");
  }, 120_000);
  afterAll(async () => {
    vi.restoreAllMocks();
    await pool?.end();
  });

  const IDS = [1, 2, 3, 4, 5, 6, "3", "x", null, 0, -2, 99, 1.5];
  const COLOURS = [{ id: "c0", ar: "أحمر", en: "Red", hex: "#ff0000" }, { id: "c1", ar: "أزرق", en: "Blue", hex: "#0000ff" }];
  function product(d: ReturnType<typeof dice>): unknown {
    if (d.below(16) === 0) return d.one([null, 7, "text", [], {}]);
    const count = () => d.one([0, 1, 3, 6, 7, 8, 12, 40, 40, "4", null]);
    return {
      id: d.below(6) ? 1 + d.below(6) : d.one(IDS),
      name: d.one(["Oud", " <b>عود</b> ", "e1:typed", ""]),
      price: 5,
      quantity: count(),
      kind: d.one(["standard", "standard", "clothing", "digital"]),
      ...(d.below(3) === 0 ? { sizes: [{ name: "S", quantity: count(), note: "kept" }, { name: "42", quantity: count() }] } : {}),
      ...(d.below(4) === 0 ? { colours: COLOURS.map((c) => ({ ...c, quantity: count(), ...(d.below(2) ? { sizes: { S: count(), "42": count() } } : {}) })) } : {}),
      ...(d.below(2) ? { lowAt: d.one([0, 3, 5]) } : {}),
      ...(d.below(6) === 0 ? { unlimited: true } : {}),
      ...(d.below(8) === 0 ? { deletedAt: d.one([0, 1_760_000_000_000]) } : {}),
      ...(d.below(8) === 0 ? { alertsOff: true } : {}),
      ...(d.below(4) === 0 ? { soldOnline: { "": 3, "42": 1, S: 2 } } : {}),
    };
  }
  const line = (d: ReturnType<typeof dice>): unknown =>
    d.below(25) === 0 ? d.one([null, 5, {}]) : { id: d.below(8) ? 1 + d.below(6) : d.one(IDS), name: d.one(["Oud", "e1:typed", "عود"]), qty: d.one([1, 1, 1, 2, 3, 0, "2"]), price: 5, ...(d.below(2) ? { size: d.one(["S", "s ", "42", "XL"]) } : {}), ...(d.below(3) === 0 ? { colour: d.one([...COLOURS, { id: "gone", ar: "", en: "Old", hex: "#111111" }]) } : {}), ...(d.below(12) === 0 ? { returned: 1 } : {}) };

  it("leaves what one after the other leaves, whatever the products and orders are", async () => {
    const seen = { ok: 0, short: 0, changed: 0, bell: 0, stock: 0, fewer: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      const d = dice(seed * 7919);
      const list = seed % 20 === 0 ? d.one<unknown>(["not json{", "null", '{"a":1}', undefined]) : Array.from({ length: 3 + d.below(8) }, () => product(d));
      const orders = Array.from({ length: 2 + d.below(12) }, (): NewOrder => {
        const o: NewOrder = { items: d.below(30) ? Array.from({ length: 1 + d.below(4) }, () => line(d)) : d.one([[], {}]) };
        const odd = d.below(10);
        return odd === 0 ? { ...o, pay: "cliq", ...(d.below(2) ? { paid: "paid", taken: true } : {}) } : odd === 1 ? { ...o, status: d.one(["processing", "cancelled", "delivered"]) } : odd === 2 ? { ...o, taken: true } : o;
      });
      const one = await store(list, orders);
      const many = await store(list, orders);
      const right: unknown[] = [];
      for (const id of one.orders) right.push(await confirm(one, id));
      const got = await Promise.all(many.orders.map((id) => confirm(many, id)));
      expect(got, `seed ${seed}`).toEqual(right);
      const [a, b] = [await left(one), await left(many)];
      /* the ones answered alone (paid by CliQ, not new) come after the ones together, so the history's lines may be in another order */
      const by = (l: { order_no: number }[]) => l.sort((x, y) => x.order_no - y.order_no);
      expect({ ...b, stock: by(b.stock) }, `seed ${seed}`).toEqual({ ...a, stock: by(a.stock) });
      /* the page fetches the products again when something moved, and only then */
      expect((await rev(many)) > 0, `seed ${seed}`).toBe((await rev(one)) > 0);
      for (const r of got) seen[r.result === "ok" ? "ok" : r.result === "no-stock" ? "short" : "changed"]++;
      seen.bell += b.bell.length;
      seen.stock += b.stock.length;
      if ((await changes(many)) < (await changes(one))) seen.fewer++;
      const mailed = got.flatMap((r, i) => (r.result === "ok" && orders[i].status === undefined ? [1001 + i] : []));
      await tellsAll(one, mailed);
      await tellsAll(many, mailed);
    }
    /* the comparison met every kind of answer, and orders really went together */
    for (const [k, v] of Object.entries(seen)) expect(v, k).toBeGreaterThan(15);
  }, 120_000);

  it("the last pieces go to the first orders, once, and each refused one says what is short", async () => {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 12, lowAt: 5 }], Array.from({ length: 20 }, () => ({ items: [{ id: 1, name: "Oud", qty: 1, price: 5 }] })));
    mails.length = 0;
    const got = await Promise.all(s.orders.map((id) => confirm(s, id)));
    expect(got.map((r) => r.result)).toEqual([...Array(12).fill("ok"), ...Array(8).fill("no-stock")]);
    expect(got[19]).toEqual({ result: "no-stock", short: [{ name: "Oud", qty: 1 }] });
    const now = await left(s);
    expect(JSON.parse(now.products.value)[0]).toMatchObject({ quantity: 0, soldOnline: { "": 12 } });
    expect(now.products.plain_len).toBe(now.products.value.length);
    expect(now.stock.map((h) => h.stock_after)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(now.bell.map((b) => b.kind)).toEqual(["lowStock", "outOfStock"]);
    /* the first alone, the others in one change */
    expect(await changes(s)).toBe(2);
    await stockMails(s);
    await tellsAll(s, Array.from({ length: 12 }, (_, i) => 1001 + i));
  });

  it("an order another change holds is waited for by itself, and the others don't wait for it", async () => {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 50 }], Array.from({ length: 6 }, () => ({ items: [{ id: 1, name: "Oud", qty: 1, price: 5 }] })));
    const c = await pool.connect();
    const answered: number[] = [];
    let all: Promise<unknown[]>;
    try {
      await c.query("BEGIN");
      await c.query(`SELECT 1 FROM store_orders WHERE id = $1 FOR UPDATE`, [s.orders[3]]);
      all = Promise.all(s.orders.map((id, i) => confirm(s, id).then((r) => (answered.push(i), r))));
      await vi.waitFor(() => expect(answered.length).toBe(5), 5000);
      expect(answered).not.toContain(3);
      await c.query(`UPDATE store_orders SET status = 'cancelled' WHERE id = $1`, [s.orders[3]]);
      await c.query("COMMIT");
    } finally {
      c.release();
    }
    expect((await all).map((r) => (r as { result: string }).result)).toEqual(["ok", "ok", "ok", "changed", "ok", "ok"]);
    expect(JSON.parse((await products(s)).value)[0].quantity).toBe(45);
  });

  it("a change together that fails leaves nothing, says nothing, and each is then done alone", async () => {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 6, lowAt: 5 }], Array.from({ length: 6 }, () => ({ items: [{ id: 1, name: "Oud", qty: 1, price: 5 }] })));
    await pool.query(`CREATE OR REPLACE FUNCTION not_two() RETURNS trigger AS $$ BEGIN
        IF NEW.account_id = ${s.id} AND NEW.order_no >= 1004 AND EXISTS (SELECT 1 FROM stock_history WHERE account_id = NEW.account_id AND xmin::text = (pg_current_xact_id()::text::bigint % 4294967296)::text AND id < NEW.id) THEN RAISE EXCEPTION 'not two'; END IF;
        RETURN NEW; END $$ LANGUAGE plpgsql;
      CREATE TRIGGER not_two BEFORE INSERT ON stock_history FOR EACH ROW EXECUTE FUNCTION not_two()`);
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    mails.length = 0;
    try {
      const got = await Promise.all(s.orders.map((id) => confirm(s, id)));
      expect(got.map((r) => r.result)).toEqual(Array(6).fill("ok"));
      expect(said.mock.calls.flat().join(" ")).toContain("not two");
    } finally {
      said.mockRestore();
      await pool.query(`DROP TRIGGER not_two ON stock_history; DROP FUNCTION not_two()`);
    }
    expect(await changes(s)).toBe(6);
    const now = await left(s);
    expect(JSON.parse(now.products.value)[0].quantity).toBe(0);
    expect(now.stock.map((h) => h.stock_after)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(now.bell.map((b) => b.kind)).toEqual(["lowStock", "outOfStock"]);
    await stockMails(s);
    await tellsAll(s, [1001, 1002, 1003, 1004, 1005, 1006]);
  });

  it("two tabs confirming the same orders take the stock once", async () => {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 50 }], Array.from({ length: 8 }, () => ({ items: [{ id: 1, name: "Oud", qty: 2, price: 5 }] })));
    const got = await Promise.all([...s.orders, ...s.orders].map((id) => confirm(s, id)));
    for (let i = 0; i < 8; i++) expect([got[i].result, got[i + 8].result].sort()).toEqual(["changed", "ok"]);
    expect(JSON.parse((await products(s)).value)[0].quantity).toBe(34);
  });

  it("orders cancelled at the same moment as others are confirmed keep the stock right", async () => {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 100 }], Array.from({ length: 30 }, (_, i) => (i < 10 ? { items: [{ id: 1, name: "Oud", qty: 1, price: 5, took: 1 }], status: "processing", taken: true } : { items: [{ id: 1, name: "Oud", qty: 1, price: 5 }] })));
    const got = await Promise.all(s.orders.flatMap((id, i) => (i < 10 ? [so.setStoreOrderStatus(s.id, id, "cancelled", "processing")] : [confirm(s, id)])));
    expect(new Set(got.map((r) => r.result))).toEqual(new Set(["ok"]));
    expect(JSON.parse((await products(s)).value)[0].quantity).toBe(100 + 10 - 20);
    const sum = await pool.query(`SELECT sum(change)::int AS n FROM stock_history WHERE account_id = $1`, [s.id]);
    expect(sum.rows[0].n).toBe(-10);
  });

  const ouds = (...qty: number[]) => qty.map((q) => ({ items: [{ id: 1, name: "Oud", qty: q, price: 5 }] }));
  const oud = async (s: Shop) => JSON.parse((await products(s)).value)[0] as { quantity: number; soldOnline?: Record<string, number> };

  it("one refused in the middle: the others still move, once each", async () => {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 10 }], ouds(1, 2, 50, 3, 1));
    expect((await Promise.all(s.orders.map((id) => confirm(s, id)))).map((r) => r.result)).toEqual(["ok", "ok", "no-stock", "ok", "ok"]);
    const now = await left(s);
    expect(now.orders.map((o) => o.status)).toEqual(["processing", "processing", "pending", "processing", "processing"]);
    expect(now.orders[2]).toMatchObject({ stock_taken: false, items: [{ qty: 50 }] });
    expect(now.stock.map((h) => [h.order_no, h.change])).toEqual([[1001, -1], [1002, -2], [1004, -3], [1005, -1]]);
    expect(await oud(s)).toMatchObject({ quantity: 3, soldOnline: { "": 7 } });
  });

  it("an order cancelled or corrected while it waits in the line is taken as it is by then", async () => {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 50 }], ouds(1, 1, 1, 1));
    const c = await pool.connect();
    let all: Promise<{ result: string }[]>;
    try {
      /* the store's lock is held, so the first confirmation waits for it and the others wait in the line */
      await c.query("BEGIN");
      await so.shopLock(c, s.id);
      all = Promise.all(s.orders.map((id) => confirm(s, id)));
      await new Promise((r) => setTimeout(r, 200));
      await c.query(`UPDATE store_orders SET status = 'cancelled' WHERE id = $1`, [s.orders[1]]);
      await c.query(`UPDATE store_orders SET items = $2 WHERE id = $1`, [s.orders[2], JSON.stringify(ouds(7)[0].items)]);
      await c.query("COMMIT");
    } finally {
      c.release();
    }
    expect((await all).map((r) => r.result)).toEqual(["ok", "changed", "ok", "ok"]);
    const now = await left(s);
    expect(now.orders.map((o) => o.status)).toEqual(["processing", "cancelled", "processing", "processing"]);
    expect(now.orders[2].items).toMatchObject([{ qty: 7, took: 7 }]);
    expect((await oud(s)).quantity).toBe(50 - 1 - 7 - 1);
  });

  it("the last piece, wanted by orders in the line and by customers ordering meanwhile, goes to one of them", async () => {
    for (let round = 0; round < 6; round++) {
      const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 1, kind: "standard" }], ouds(1, 1, 1));
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-setup', $2)`, [s.id, JSON.stringify({ name: "T", slug: "t", pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash"] })]);
      const { slug } = (await pool.query(`SELECT slug FROM shops WHERE account_id = $1`, [s.id])).rows[0];
      const buy = (i: number) => so.placeStoreOrder(slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Omar", phone: `07912345${round}${i}`, email: `o${i}@example.test`, pay: "cash", fulfil: "pickup" }, lang: "en" });
      const [got, bought] = await Promise.all([Promise.all(s.orders.map((id) => confirm(s, id))), Promise.all([0, 1, 2].map(buy))]);
      expect(got.map((r) => r.result).sort()).toEqual(["no-stock", "no-stock", "ok"]);
      /* placed while it was still there (an order takes nothing until it is confirmed), or told it is gone */
      for (const r of bought) expect([200, 409]).toContain(r.status);
      const later = (await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 AND status = 'pending'`, [s.id])).rows;
      for (const r of await Promise.all(later.map((o) => confirm(s, String(o.id))))) expect(r.result).toBe("no-stock");
      expect(await oud(s)).toMatchObject({ quantity: 0, soldOnline: { "": 1 } });
      expect((await left(s)).stock.map((h) => h.change)).toEqual([-1]);
    }
  });

  it("two servers, each with a line of its own, take the stock once and never below zero", async () => {
    vi.resetModules();
    const other = await import("./storeOrders");
    expect(other.setStoreOrderStatus).not.toBe(so.setStoreOrderStatus);
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 12 }], ouds(...Array(20).fill(1)));
    const got = await Promise.all(s.orders.flatMap((id) => [confirm(s, id), other.setStoreOrderStatus(s.id, id, "processing", "pending")]));
    expect(got.filter((r) => r.result === "ok")).toHaveLength(12);
    const now = await left(s);
    expect(now.orders.filter((o) => o.stock_taken && o.status === "processing")).toHaveLength(12);
    expect(now.stock.map((h) => h.stock_after)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(await oud(s)).toMatchObject({ quantity: 0, soldOnline: { "": 12 } });
  });

  /* the group's own COMMIT as a bad connection leaves it */
  async function badCommit(what: "saved, then cut" | "saved, never answered" | "cut before it" | "saved very late") {
    const s = await store([{ id: 1, name: "Oud", price: 5, quantity: 50 }], ouds(1, 1, 1, 1));
    let group: unknown = null, hit = 0;
    type Client = { query: (...a: unknown[]) => Promise<unknown> };
    const undo: (() => void)[] = [];
    const connect = pool.connect.bind(pool) as () => Promise<unknown>;
    const spy = vi.spyOn(pool as unknown as { connect: (cb?: unknown) => unknown }, "connect").mockImplementation((cb) => {
      if (cb) return (connect as unknown as (cb: unknown) => unknown)(cb);
      return connect().then((got) => {
        const c = got as Client, real = c.query;
        undo.push(() => (c.query = real));
        c.query = async (...a) => {
          if (String(a[0]).includes("AS xid FROM store_orders")) group = c;
          if (a[0] !== "COMMIT" || group !== c) return real.apply(c, a);
          group = null;
          hit++;
          if (what === "saved very late") await new Promise((r) => setTimeout(r, 38_000));
          await real.call(c, what === "cut before it" ? "ROLLBACK" : "COMMIT");
          if (what === "saved very late") return;
          if (what === "saved, never answered") return new Promise((_, no) => undo.push(() => no(new Error("cut at last"))));
          throw new Error("Connection terminated unexpectedly");
        };
        return c;
      });
    });
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const got = await Promise.all(s.orders.map((id) => confirm(s, id)));
      expect(got.map((r) => r.result)).toEqual(what === "saved very late" ? ["ok", "changed", "changed", "changed"] : ["ok", "ok", "ok", "ok"]);
    } finally {
      spy.mockRestore();
      for (const f of undo.reverse()) f();
      said.mockRestore();
    }
    expect(hit).toBe(1);
    await tellsAll(s, [1001, 1002, 1003, 1004]);
    expect((await left(s)).stock.map((h) => h.stock_after)).toEqual([49, 48, 47, 46]);
    expect(await oud(s)).toMatchObject({ quantity: 46, soldOnline: { "": 4 } });
    /* saved together: not done again; not saved: each done alone */
    expect(await changes(s)).toBe(what === "cut before it" ? 4 : 2);
  }
  it("a connection cut at the COMMIT: every order gets its true answer and its email, once", async () => {
    await badCommit("saved, then cut");
    await badCommit("cut before it");
  });
  it("a COMMIT that is never answered: the same, after the line's limit", async () => {
    await badCommit("saved, never answered");
  }, 60_000);
  it("a COMMIT that comes after its orders were given up: done once, and their emails still go, once", async () => {
    await badCommit("saved very late");
  }, 90_000);
});
