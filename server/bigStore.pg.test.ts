/* What a store with many orders costs the others, on a real Postgres: the two indexes a deletion and the start-up job
   need, the one a new order needs to look for old orders with no fingerprints, and the clean-up of unused pictures reading each address once. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL
   given in the environment of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_big_test npx vitest run server/bigStore.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("a store with many orders", () => {
  let pool: import("pg").Pool;
  beforeAll(async () => void (pool = await (await import("./db")).db()), 60_000);
  afterAll(async () => void (await pool?.end()));

  it("a deleted order's stock history, and the orders with no shopper yet, are found by an index", async () => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      /* (the tables here are nearly empty: read whole unless told not to) */
      await c.query("SET LOCAL enable_seqscan = off");
      const plan = async (sql: string) => (await c.query(`EXPLAIN ${sql}`)).rows.map((r) => r["QUERY PLAN"]).join("\n");
      expect(await plan(`DELETE FROM stock_history WHERE store_order_id = 5`)).toContain("stock_history_store");
      expect(await plan(`SELECT id FROM store_orders WHERE shopper_hash IS NULL AND id > 5 ORDER BY id LIMIT 500`)).toContain("store_orders_no_shopper");
    } finally {
      await c.query("ROLLBACK");
      c.release();
    }
  });

  it("the pictures in 400 orders are kept, and read as two addresses, not as the lines of every order", async () => {
    const k = Date.now() % 1_000_000_000;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`b${k}@example.test`, `+9627${k}`])).rows[0].id);
    const pic = (n: number) => `${String(n).repeat(3)}${k}`.padEnd(24, "x");
    for (const n of [1, 2, 3])
      await pool.query(`INSERT INTO media (id, account_id, sha256, kind, mime, bytes, backend, created_at, unused_since) VALUES ($1, $2, $1, 'product', 'image/png', 1, 'disk', now() - interval '9 days', now() - interval '9 days')`, [pic(n), id]);
    /* a line with no picture, one with another site's, and an order with no lines are nothing to keep */
    const order = (n: number) => JSON.stringify(n % 50 === 0 ? [] : [{ id: 1, name: "Oud", qty: 1, price: 5, image: `https://x.test/media/${pic(1)}` }, { id: 2, name: "Musk", qty: 1, price: 5, ...(n % 2 ? { image: `/media/${pic(2)}` } : n % 3 ? { image: "https://x.test/a.png" } : {}) }]);
    for (let n = 1; n <= 400; n++)
      await pool.query(`INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method) VALUES ($1, $2, 'pending', $3, 10, 10, 'pickup', 'T', '0790000000', 'cash')`, [id, 1000 + n, order(n)]);
    const { sweepUnusedMedia } = await import("./media");
    let rows = 0;
    const counted = {
      connect: async () => {
        const c = await pool.connect();
        return {
          query: async (...a: Parameters<typeof c.query>) => {
            const r = (await c.query(...a)) as unknown as { rows: unknown[] };
            if (String(a[0]).includes("store_orders")) rows += r.rows.length;
            return r;
          },
          release: () => c.release(),
        };
      },
    };
    expect(await sweepUnusedMedia(counted as never, id)).toBe(1);
    expect((await pool.query(`SELECT id FROM media WHERE account_id = $1 ORDER BY id`, [id])).rows.map((r) => r.id)).toEqual([pic(1), pic(2)]);
    expect(rows).toBe(2);
  });

  it("a new order finds a customer's old orders with no fingerprints without reading the store's other orders", async () => {
    const k = (Date.now() + 1) % 1_000_000_000;
    const slug = `big-${k}`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`o${k}@example.test`, `+9628${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const save = (key: string, v: unknown) => pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(v)]);
    await save("seen-setup", { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: ["cash"] });
    await save("seen-products", [{ id: 1, name: "Oud", price: 10, quantity: 99, kind: "standard" }]);
    await save("seen-coupons", [{ id: "once", code: "", method: "auto", name: "First", type: 0, value: 10, oneEach: true, who: "new", active: true, start: "", end: "", limit: 0, used: 0 }]);
    /* 3,000 orders with fingerprints, and two from before them: one by mobile, one by email */
    await pool.query(
      `INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method, customer_email_hash)
       SELECT $1, 1000 + n, 'delivered', '[]', 10, 10, 'pickup', 'T', '0790000000', 'cash', 'hash' || n FROM generate_series(1, 3000) n`,
      [id],
    );
    const { seal } = await import("./crypto");
    const old = (number: number, phone: string | null, email: string | null) =>
      pool.query(`INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, customer_email, payment_method) VALUES ($1, $2, 'delivered', '[]', 10, 10, 'pickup', 'T', $3, $4, 'cash')`, [id, number, phone, email]);
    await old(10, seal("+962791111111"), null);
    await old(11, null, seal(`old${k}@example.test`));
    await pool.query("ANALYZE store_orders");

    /* the very query the order asks, so a change of its words that the index no longer fits is seen here */
    const asked: unknown[][] = [];
    const connect = pool.connect.bind(pool) as (cb?: unknown) => Promise<import("pg").PoolClient>;
    const taken = vi.spyOn(pool, "connect").mockImplementation(((cb?: unknown) =>
      cb
        ? connect(cb)
        : connect().then((c) => new Proxy(c, { get: (t, key) => (key === "query" ? (...a: unknown[]) => (asked.push(a), (t.query as (...x: unknown[]) => unknown)(...a)) : key === "release" ? () => t.release() : Reflect.get(t, key)) }))) as never);
    const { placeStoreOrder } = await import("./storeOrders");
    const total = async (phone: string, email: string) => {
      const r = await placeStoreOrder(slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Sara Test", phone, email, fulfil: "pickup", pay: "cash" }, attempt: `big-order-key-${k}-${phone}`, lang: "en" });
      return r.body.result === "ok" ? r.body.order.total : r.body;
    };
    expect(await total("0791111111", `a${k}@example.test`)).toBe(10);
    expect(await total("0792222222", `OLD${k}@example.test`)).toBe(10);
    expect(await total("0793333333", `new${k}@example.test`)).toBe(9);
    taken.mockRestore();
    const older = asked.find(([sql]) => String(sql).includes("customer_phone_hash IS NULL")) as [string, unknown[]] | undefined;
    if (!older) throw new Error("the old orders were not looked for");
    const plan = (await pool.query(`EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) ${older[0]}`, older[1])).rows.map((r) => r["QUERY PLAN"]).join("\n");
    expect(plan).toContain("store_orders_no_customer");
    expect(plan).toContain("rows=2 ");
    expect(plan).not.toContain("Rows Removed");
  }, 30_000);
});
