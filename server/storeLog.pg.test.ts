/* The activity log's lines about one store (server/activityDetail.ts aboutShopSql) on a real Postgres: the lines found
   through the log's index are the very lines the plain rule gives, whatever is written in the log. It writes rows, so it
   runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in
   _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_storelog_test npx vitest run server/storeLog.pg.test.ts */
import { beforeAll, describe, expect, it } from "vitest";
import { aboutShopSql } from "./activityDetail";

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /^postgres(ql)?:\/\/[^/]*(127\.0\.0\.1|localhost)[^/]*\/[^?]*_test(\?|$)/.test(url);

/* the rule said plainly, one condition for each kind of thing: right, but it reads the whole log */
const PLAIN = `(
  (l.target_type = 'shop' AND l.target_id = $1::text)
  OR (l.target_type = 'ticket' AND l.target_id IN (SELECT number::text FROM tickets WHERE account_id = $1::bigint))
  OR (l.target_type = 'store_report' AND l.target_id IN (SELECT id::text FROM store_reports WHERE account_id = $1::bigint))
  OR (l.target_type = 'document' AND l.target_id IN (SELECT id::text FROM documents WHERE account_id = $1::bigint))
  OR (l.target_type = 'store_order' AND l.target_id IN (SELECT id::text FROM store_orders WHERE account_id = $1::bigint AND ship_by = 'dukkan'))
  OR (l.target_type = 'campaign' AND (CASE WHEN l.target_id ~ '^[0-9]{1,18}$' THEN l.target_id::bigint END) IN (SELECT id FROM store_campaigns WHERE account_id = $1::bigint)))`;
const KINDS = ["shop", "ticket", "store_report", "document", "store_order", "campaign"];

describe.skipIf(!ok)("the log's lines about one store", () => {
  let pool: import("pg").Pool;
  const stores: string[] = [];
  const n = String(Date.now()).slice(-9);
  const lines = async (sql: string, store: string) =>
    (await pool.query(`SELECT l.id::text AS id, l.target_type, l.target_id FROM audit_log l WHERE ${sql} ORDER BY l.at DESC, l.id DESC`, [store])).rows as { id: string; target_type: string; target_id: string }[];

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    for (let i = 0; i < 3; i++) stores.push(String((await pool.query(`INSERT INTO accounts (email, name, phone, password_hash) VALUES ($1, 'Owner', '', 'none') RETURNING id`, [`log${i}-${n}@example.test`])).rows[0].id));
    /* the third store has nothing but itself */
    const two = stores.slice(0, 2);
    await pool.query(`INSERT INTO tickets (account_id, subject) SELECT a, 's' FROM unnest($1::bigint[]) a, generate_series(1, 3)`, [two]);
    await pool.query(`INSERT INTO store_reports (account_id, reporter_kind, reason) SELECT a, 'staff', 'other' FROM unnest($1::bigint[]) a, generate_series(1, 3)`, [two]);
    await pool.query(`INSERT INTO documents (account_id, kind, name, seq) SELECT a, 'other', 'd', g FROM unnest($1::bigint[]) a, generate_series(1, 3) g`, [two]);
    await pool.query(`INSERT INTO store_campaigns (account_id, subject) SELECT a, 'c' FROM unnest($1::bigint[]) a, generate_series(1, 3)`, [two]);
    /* the longest id an address may have, and one longer (no address reaches it) */
    await pool.query(`INSERT INTO store_campaigns (id, account_id, subject) VALUES ($2, $1, 'c'), ($3, $1, 'c')`, [stores[0], `9${n.padStart(17, "0")}`, `9${n.padStart(18, "0")}`]);
    await pool.query(
      `INSERT INTO store_orders (account_id, number, customer_name, items, subtotal, total, payment_method, ship_by)
       SELECT a, g, 'Customer', '[]', 1, 1, 'cash', CASE WHEN g <= 3 THEN 'dukkan' ELSE 'own' END FROM unnest($1::bigint[]) a, generate_series(1, 5) g`,
      [two],
    );
    /* every id under every kind (a ticket's number may be another store's document), as it is, twice, and written in every
       odd way: zeros before it up to 18 digits and past them, spaces, signs, letters, a new line, Arabic digits, nothing */
    await pool.query(
      `WITH things AS (
         SELECT unnest($1::bigint[])::text AS i UNION SELECT number::text FROM tickets WHERE account_id = ANY($1) UNION SELECT id::text FROM store_reports WHERE account_id = ANY($1)
         UNION SELECT id::text FROM documents WHERE account_id = ANY($1) UNION SELECT id::text FROM store_orders WHERE account_id = ANY($1) UNION SELECT id::text FROM store_campaigns WHERE account_id = ANY($1))
       INSERT INTO audit_log (at, action, target_type, target_id)
       SELECT date_trunc('hour', now()) - (COALESCE(length(w), 0) % 5) * interval '1 hour', 'shop.suspend', t, w
         FROM things, unnest($2::text[]) t, unnest(ARRAY[i, i, '0' || i, '000' || i, lpad(i, greatest(18, length(i)), '0'), lpad(i, 19, '0'), ' ' || i, i || ' ', '+' || i, '-' || i, i || 'x', i || '.0', i || E'\\n', translate(i, '0123456789', '٠١٢٣٤٥٦٧٨٩'), '', NULL]) w`,
      [stores, [...KINDS, "staff", "page", null]],
    );
  }, 60_000);

  it("are the lines the plain rule gives, in the same order, each once", async () => {
    for (const store of [...stores, `0${stores[0]}`, "999999999999999999"]) {
      const got = await lines(aboutShopSql("l", "$1"), store);
      expect(got, store).toEqual(await lines(PLAIN, store));
      expect(new Set(got.map((l) => l.id)).size).toBe(got.length);
    }
    expect(new Set((await lines(aboutShopSql("l", "$1"), stores[0])).map((l) => l.target_type))).toEqual(new Set(KINDS));
  });

  it("have a campaign's line whose id was written with zeros before it", async () => {
    const id = String((await pool.query(`SELECT min(id) AS id FROM store_campaigns WHERE account_id = $1`, [stores[1]])).rows[0].id);
    const written = (await lines(aboutShopSql("l", "$1"), stores[1])).filter((l) => l.target_type === "campaign" && Number(l.target_id) === Number(id)).map((l) => l.target_id);
    expect(new Set(written)).toEqual(new Set([id, `0${id}`, `000${id}`, id.padStart(18, "0")]));
  });

  it("are found through the log's index, not by reading the whole log", async () => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      /* this log is small: say that reading a whole table is dear, as it is with a big one */
      await c.query("SET LOCAL enable_seqscan = off");
      const plan = (await c.query(`EXPLAIN SELECT count(*) FROM audit_log l WHERE ${aboutShopSql("l", "$1")}`, [stores[0]])).rows.map((r) => r["QUERY PLAN"]).join("\n");
      expect(plan).toContain("Index Cond: ((target_type = 'shop'::text)");
      expect(plan).not.toContain("Seq Scan on audit_log");
      /* found on their own first: as a plain IN the callers' LIMIT made Postgres go line by line through a big log */
      expect(plan).toMatch(/InitPlan[^]*Index Cond: \(id = ANY/);
    } finally {
      await c.query("ROLLBACK");
      c.release();
    }
  });
});
