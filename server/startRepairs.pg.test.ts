/* The repairs of rows only older versions wrote (server/schema.ts repairOnce): each is done once per database, on an old
   one, on one an app from before the marks ran, and again after a rollback to such an app; and nothing the app does today
   writes a row they would repair, which is why once is enough. It makes and drops a database of its own beside
   DATABASE_URL's, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from
   .env.local) of a database on this computer whose name ends in _test. */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false }));

const given = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(given);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && /^\/[a-z0-9_]+_test$/.test(u.pathname);
  } catch {
    return false;
  }
})();

const REPAIRS = ["first-delivered-at", "next-code-emails", "no-review", "no-review-history", "ship-by", "ship-follows", "ship-ready-at"];

/* the rows each repair looks for */
const BAD = {
  "ship-by": `store_orders WHERE ship_by IS NULL`,
  "ship-ready-at": `store_orders WHERE ship_ready_at IS NULL`,
  "no-review": `store_orders WHERE status = 'review'`,
  "first-delivered-at": `store_orders WHERE first_delivered_at IS NULL AND delivered_at IS NOT NULL`,
  "ship-follows": `store_orders WHERE ship_by = 'dukkan' AND ((status = 'delivered' AND ship_state <> 'delivered') OR (status IN ('pending', 'processing', 'shipping') AND ship_state = 'delivered'))`,
  "next-code-emails": `store_order_notices_sent WHERE step = 'next-code'`,
  "no-review-history": `order_status_history WHERE field = 'status' AND 'review' IN (from_value, to_value)`,
  "one invoice email": `(SELECT order_id FROM store_invoice_emails_sent GROUP BY order_id HAVING count(*) > 1) x`,
};

describe.skipIf(!ok)("the start's repairs of old rows", () => {
  const own = ok ? new URL(given).pathname.slice(1).replace(/_test$/, "_repairs_test") : "";
  const at = (name: string) => Object.assign(new URL(given), { pathname: `/${name}` }).href;
  let pool: Pool;
  async function outside(q: string) {
    const c = new (await import("pg")).Client({ connectionString: at("postgres") });
    await c.connect();
    await c.query(q).finally(() => c.end());
  }
  const g = globalThis as { dukkanReady?: unknown };
  const start = async () => {
    g.dukkanReady = undefined;
    pool = await (await import("./db")).db();
  };
  /* what a new version with any change of the tables finds: its own fingerprint is not there, the repairs' marks are */
  const changed = () => pool.query(`DELETE FROM start_seeds WHERE key ~ '^setup:[0-9a-f]{32}$'`);
  /* what an app from before the marks leaves when it sets itself up (its server/db.ts) */
  const olderApp = () => pool.query(`DELETE FROM start_seeds WHERE key LIKE 'setup:%'`);
  const marks = async () => (await pool.query(`SELECT substr(key, 14) AS k FROM start_seeds WHERE key LIKE 'setup:repair:%' ORDER BY key COLLATE "C"`)).rows.map((r) => r.k as string);
  const bad = async () => {
    const found: Record<string, number> = {};
    for (const [k, from] of Object.entries(BAD)) {
      const n = Number((await pool.query(`SELECT count(*) AS n FROM ${from}`)).rows[0].n);
      if (n) found[k] = n;
    }
    return found;
  };
  let n = 0;
  const account = async (shop: string | null = "seen") => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`r${k}@example.test`, `+96279${1_000_000 + k}`])).rows[0].id);
    if (shop) await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan, ship_mode) VALUES ($1, $2, $2, 9, true, 'pro', $3)`, [id, `rep-${k}`, shop]);
    return { id, slug: `rep-${k}` };
  };
  const row = async (acct: string, number: number) => (await pool.query(`SELECT * FROM store_orders WHERE account_id = $1 AND number = $2`, [acct, number])).rows[0];

  /* the database as an old version left it: without the columns, the rule and the statuses that came since */
  async function old() {
    await olderApp();
    await pool.query(`
      ALTER TABLE store_orders DROP CONSTRAINT IF EXISTS store_orders_status_check;
      ALTER TABLE store_orders DROP COLUMN IF EXISTS ship_ready_at, DROP COLUMN IF EXISTS first_delivered_at;
      DROP INDEX IF EXISTS store_invoice_emails_sent_order;`);
  }
  async function oldRows(acct: string) {
    const add = async (number: number, status: string, more: Record<string, unknown> = {}) => {
      const o = { status, subtotal: 1, total: 1, customer_name: "x", payment_method: "cash", created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-03T10:00:00Z", ...more };
      const keys = Object.keys(o);
      const { rows } = await pool.query(`INSERT INTO store_orders (account_id, number, ${keys.join(", ")}) VALUES ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(", ")}) RETURNING id`, [acct, number, ...Object.values(o)]);
      return String(rows[0].id);
    };
    const first = await add(1, "review", { ship_by: "dukkan" });
    await add(2, "delivered", { delivered_at: "2026-11-02T10:00:00Z", ship_by: "dukkan", ship_state: "failed", ship_note: "x" });
    await add(3, "processing", { ship_by: "dukkan", ship_state: "delivered" });
    await add(4, "delivered");
    await add(5, "pending", { fulfil: "pickup" });
    await pool.query(`INSERT INTO order_status_history (account_id, order_no, store_order_id, source, from_value, to_value, actor) VALUES ($1, 1, $2, 'store', NULL, 'review', 'customer'), ($1, 1, $2, 'store', 'review', 'processing', 'merchant')`, [acct, first]);
    await pool.query(`INSERT INTO store_order_notices_sent (order_id, step) VALUES ($1, 'next-code'), ($1, 'delivered')`, [first]);
    await pool.query(`INSERT INTO store_next_codes (account_id, code, coupon_id, order_number, starts, ends) VALUES ($1, 'SENT', 'c', 1, now(), now()), ($1, 'WAITS', 'c', 2, now(), now())`, [acct]);
    await pool.query(`INSERT INTO store_invoice_emails_sent (order_id, status, sent_at) VALUES ($1, 'shipping', '2026-11-02'), ($1, 'delivered', '2026-11-03')`, [first]);
    return first;
  }

  beforeAll(async () => {
    await outside(`DROP DATABASE IF EXISTS ${own} WITH (FORCE)`);
    await outside(`CREATE DATABASE ${own}`);
    process.env.DATABASE_URL = at(own);
    await start();
  }, 120_000);
  afterAll(async () => {
    process.env.DATABASE_URL = given;
    await new Promise((r) => setTimeout(r, 500));
    await pool?.end();
    await outside(`DROP DATABASE IF EXISTS ${own} WITH (FORCE)`);
  }, 60_000);

  it("a new database has nothing to repair, and is marked so", async () => {
    expect(await marks()).toEqual(REPAIRS);
  });

  it("an old database gets each of them at its next start", async () => {
    await old();
    const { id } = await account("own");
    const first = await oldRows(id);
    await start();
    expect(await bad()).toEqual({});
    expect(await marks()).toEqual(REPAIRS);
    expect(await row(id, 1)).toMatchObject({ status: "pending", ship_by: "dukkan", ship_ready_at: new Date("2026-11-01T10:00:00Z") });
    expect(await row(id, 2)).toMatchObject({ ship_state: "delivered", ship_note: null, ship_at: new Date("2026-11-02T10:00:00Z"), first_delivered_at: new Date("2026-11-02T10:00:00Z") });
    expect(await row(id, 3)).toMatchObject({ ship_state: "waiting", ship_at: null });
    expect((await row(id, 3)).ship_ready_at.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(await row(id, 4)).toMatchObject({ ship_by: "own", ship_state: "delivered" });
    expect(await row(id, 5)).toMatchObject({ ship_by: "pickup", ship_state: "waiting" });
    expect((await pool.query(`SELECT from_value, to_value FROM order_status_history WHERE store_order_id = $1 ORDER BY id`, [first])).rows).toEqual([{ from_value: null, to_value: "pending" }, { from_value: "pending", to_value: "processing" }]);
    expect((await pool.query(`SELECT step FROM store_order_notices_sent WHERE order_id = $1`, [first])).rows).toEqual([{ step: "delivered" }]);
    expect((await pool.query(`SELECT code, email_state FROM store_next_codes WHERE account_id = $1 ORDER BY code`, [id])).rows).toEqual([{ code: "SENT", email_state: "done" }, { code: "WAITS", email_state: null }]);
    expect((await pool.query(`SELECT status FROM store_invoice_emails_sent WHERE order_id = $1`, [first])).rows).toEqual([{ status: "shipping" }]);
  }, 60_000);

  it("a later change of the tables leaves them out; after an older app ran, they look again", async () => {
    const { id } = await account();
    /* a row no app writes, to see whether they looked */
    await pool.query(`INSERT INTO store_orders (account_id, number, status, subtotal, total, customer_name, payment_method, ship_by, ship_state) VALUES ($1, 1, 'delivered', 1, 1, 'x', 'cash', 'dukkan', 'waiting')`, [id]);
    await changed();
    await start();
    expect((await row(id, 1)).ship_state).toBe("waiting");
    expect(await marks()).toEqual(REPAIRS);
    await olderApp();
    await start();
    expect((await row(id, 1)).ship_state).toBe("delivered");
    expect(await marks()).toEqual(REPAIRS);
  }, 60_000);

  it("an account whose shops row is made only after the start keeps its orders' repair open for the next one", async () => {
    await olderApp();
    const { id } = await account(null);
    await pool.query(`INSERT INTO store_orders (account_id, number, subtotal, total, customer_name, payment_method) VALUES ($1, 1, 1, 1, 'x', 'cash')`, [id]);
    await start();
    expect((await row(id, 1)).ship_by).toBeNull();
    expect(await marks()).toEqual(REPAIRS.filter((k) => k !== "ship-by"));
    await pool.query(`INSERT INTO shops (account_id, ship_mode) VALUES ($1, 'own')`, [id]);
    await changed();
    await start();
    expect((await row(id, 1)).ship_by).toBe("own");
    expect(await marks()).toEqual(REPAIRS);
  }, 60_000);

  it("nothing done to an order today makes a row they would repair", async () => {
    expect(await bad()).toEqual({});
    const s = await account();
    const setup = { name: s.slug, slug: s.slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash", "cliq", "card"] };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [{ id: 1, name: "Oud", price: 10, unlimited: true, quantity: 0, kind: "standard" }]], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [s.id, key, JSON.stringify(value)]);
    const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ('lina@example.test', 'Lina', 'owner', 'none') RETURNING id`);
    const staff = { id: String(rows[0].id), email: "lina@example.test", name: "Lina", role: "owner" } as never;
    const { placeStoreOrder, setStoreOrderStatus } = await import("./storeOrders");
    const { markShipOrder } = await import("./shipOrders");
    const { STATUS_KEYS } = await import("@/components/orderKeys");
    const mark = (id: string, state: string) => markShipOrder(new NextRequest("http://localhost:3999/x", { method: "PATCH", headers: { host: "localhost:3999", "x-forwarded-for": "10.8.0.1" } }), staff, id, { state, note: "nobody home" });
    const place = async (fulfil: string) => {
      const phone = `079${2_000_000 + ++n}`;
      const r = await placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Sara Test", phone, email: `${phone}@example.test`, pay: "cash", fulfil, ...(fulfil === "delivery" ? { city: "Amman", address: "Street 5" } : {}) }, lang: "en" });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      return String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id])).rows[0].id);
    };
    /* every status and every mark, from every status and mark an order can be in: each pair of steps after each status */
    const steps = [...STATUS_KEYS.map((to) => (id: string) => setStoreOrderStatus(s.id, id, to)), ...["waiting", "delivered", "failed"].map((to) => (id: string) => mark(id, to))];
    const seen = new Set<string>();
    for (const fulfil of ["delivery", "pickup"])
      for (const a of steps)
        for (const b of steps) {
          const id = await place(fulfil);
          for (const step of [a, b, ...steps]) {
            await step(id);
            const o = (await pool.query(`SELECT ship_by, status, ship_state FROM store_orders WHERE id = $1`, [id])).rows[0];
            seen.add(`${o.ship_by} ${o.status} ${o.ship_state}`);
            expect(await bad(), `${fulfil} ${steps.indexOf(a)} ${steps.indexOf(b)}`).toEqual({});
          }
        }
    /* (the walk really went through them) */
    for (const x of ["dukkan delivered delivered", "dukkan pending waiting", "dukkan shipping failed", "dukkan refunded delivered", "pickup delivered waiting"]) expect([...seen]).toContain(x);
  }, 240_000);
});
