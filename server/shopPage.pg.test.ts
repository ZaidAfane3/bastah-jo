/* The pages of Diwan's store lists on a real Postgres: whatever the order, filter or search, the pages one after the other
   are the whole list, and only an order or filter that goes by the order totals adds up more than the page's own stores. It
   writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of
   a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_shop_page_test npx vitest run server/shopPage.pg.test.ts */
import { beforeAll, describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const STORES = 23, SIZE = 5;
const SORTS = ["newest", "seen", "name", "products", "orders", "sales", "no such order"];
const FILTERS: Record<string, string>[] = [{}, { plan: "free" }, { plan: "choosing" }, { plan: "paused" }, { plan: "ending" }, { plan: "closed" }, { plan: "basic" }, { status: "open" }, { status: "suspended" }, { setup: "partial" }, { published: "yes" }, { ship: "yes" }];
/* the ones that read every store's order totals */
const byTotals = (sort: string, plan?: string) => sort === "orders" || sort === "sales" || plan === "free" || plan === "choosing";

describe.skipIf(!ok)("the pages of Diwan's store lists on a local Postgres", () => {
  let pool: import("pg").Pool;
  const mark = `pagetest${Date.now()}`;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    for (let i = 0; i < STORES; i++) {
      const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`${mark}-${i}@example.test`, `+9625${Date.now()}${i}`]);
      /* few different values, so most stores are equal by every order; some have no last visit */
      await pool.query(
        `INSERT INTO shops (account_id, name, slug, created_at, last_seen_at, product_count, setup_done, published, opened_at, paused, ship_mode, status, plan, plan_paid_until, free_used_at, free_used_of)
         VALUES ($1::bigint, $2, $3, timestamptz '2026-01-01' + $4::int * interval '1 day', CASE WHEN $4::int > 0 THEN timestamptz '2026-02-01' + $4::int * interval '1 day' END, $4::int, $5::int, true, CASE WHEN $4::int < 2 THEN now() END,
                 $4::int = 1, CASE WHEN $4::int = 1 THEN 'seen' ELSE '' END, CASE WHEN $5::int = 6 THEN 'suspended' ELSE 'active' END, $6, now()::date + $7::int, CASE WHEN $5::int = 3 THEN now() - $4::int * interval '90 days' END, CASE WHEN $5::int = 3 THEN 1000000 END)`,
        [rows[0].id, `${mark} ${i % 2 ? "B" : "b"}`, `${mark}-${i}`, i % 3, [0, 3, 6, 3][i % 4], i % 5 < 2 ? "basic" : null, i % 5 === 0 ? 1 : -9],
      );
      await pool.query(
        `INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method, delivered_at)
         SELECT $1, g, 'delivered', '[]', 1, 1, 'pickup', 'T', '0791234567', 'cash', now() FROM generate_series(1, $2::int) g`,
        [rows[0].id, i % 4],
      );
    }
  }, 60_000);

  it("every order with every filter: the pages are the whole list, no store twice or left out, each with its own totals", async () => {
    const { shopListSql, shopPageSql, SHOP_LIST_COLUMNS } = await import("./shops");
    for (const sort of SORTS)
      for (const f of FILTERS) {
        const at = JSON.stringify({ sort, ...f });
        const list = shopListSql(new URLSearchParams({ q: mark, sort, ...f }));
        const { rows: all } = await pool.query(`SELECT ${SHOP_LIST_COLUMNS} ${list.sql} ORDER BY ${list.order}, s.account_id DESC`, list.params);
        const paged: unknown[] = [];
        for (let page = 1; page <= Math.ceil(all.length / SIZE) + 1; page++) paged.push(...(await pool.query(shopPageSql(list, list.order, SHOP_LIST_COLUMNS, SIZE, page), list.params)).rows);
        expect(paged, at).toEqual(all);
        if (!Object.keys(f).length) expect(all, at).toHaveLength(STORES);
      }
  }, 60_000);

  it("a page adds up the orders of its own stores only, unless its order or filter goes by them", async () => {
    const { shopListSql, shopPageSql, SHOP_LIST_COLUMNS } = await import("./shops");
    type Node = { "Actual Loops": number; "Relation Name"?: string; Alias?: string; Plans?: Node[] };
    const reads = (x: Node): number => (x["Relation Name"] === "store_orders" && x.Alias === "o" ? x["Actual Loops"] : 0) + (x.Plans ?? []).reduce((sum, y) => sum + reads(y), 0);
    for (const sort of SORTS)
      for (const f of FILTERS) {
        const list = shopListSql(new URLSearchParams({ q: mark, sort, ...f }));
        const { rows } = await pool.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${shopPageSql(list, list.order, SHOP_LIST_COLUMNS, SIZE, 3)}`, list.params);
        const n = reads(rows[0]["QUERY PLAN"][0].Plan);
        if (!byTotals(sort, f.plan)) expect(n, JSON.stringify({ sort, ...f })).toBeLessThanOrEqual(SIZE);
        else if (!Object.keys(f).length) expect(n, sort).toBeGreaterThanOrEqual(STORES);
      }
  }, 60_000);
});
