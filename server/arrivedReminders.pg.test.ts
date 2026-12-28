/* The "did it arrive?" reminder (server/arrivedReminders.ts), on a real Postgres. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on this computer
   whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_arrived_test npx vitest run server/arrivedReminders.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sweepArrivedReminders } from "./arrivedReminders";
import { listShipOrders } from "./shipOrders";
import { storeOrderByNumber, setStoreOrderStatus } from "./storeOrders";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("the did-it-arrive reminder on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await pool.query(`DELETE FROM platform_settings WHERE key = 'arrived_reminder'`);
  }, 60_000);
  afterAll(async () => {
    await pool.query(`DELETE FROM platform_settings WHERE key = 'arrived_reminder'`);
    await pool.end();
  });

  async function store(status = "active") {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`t${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, status) VALUES ($1, $2, $2, 9, true, $3)
       ON CONFLICT (account_id) DO UPDATE SET status = $3`,
      [id, `shop-${k}`, status],
    );
    return id;
  }
  /* an order that went out for delivery `days` ago (or has another status since) */
  async function order(account: string, number: number, days: number, o: { status?: string; by?: string; state?: string } = {}) {
    const by = o.by ?? "dukkan";
    const { rows } = await pool.query(
      `INSERT INTO store_orders (account_id, number, status, subtotal, total, customer_name, payment_method, fulfil, ship_by${o.state ? ", ship_state" : ""})
       VALUES ($1, $2, $3, 10, 10, 'C', 'cash', $4, $5${o.state ? ", $6" : ""}) RETURNING id`,
      [account, number, o.status ?? "shipping", by === "pickup" ? "pickup" : "delivery", by, ...(o.state ? [o.state] : [])],
    );
    await sentOut(account, number, String(rows[0].id), days);
    return String(rows[0].id);
  }
  const sentOut = (account: string, number: number, id: string, days: number) =>
    pool.query(
      `INSERT INTO order_status_history (account_id, order_no, store_order_id, source, from_value, to_value, actor, changed_at)
       VALUES ($1, $2, $3, 'store', 'processing', 'shipping', 'merchant', now() - make_interval(hours => $4))`,
      [account, number, id, Math.round(days * 24)],
    );
  const asked = async (account: string) => (await pool.query(`SELECT params FROM notifications WHERE account_id = $1 AND kind = 'askArrived' ORDER BY id`, [account])).rows.map((r) => r.params);

  it("asks once after 3 days, for Bastah Ship and his own courier alike", async () => {
    const [a, b, early] = [await store(), await store(), await store()];
    await order(a, 12, 3.1);
    await order(b, 7, 4, { by: "own" });
    await order(early, 5, 2.9);
    await sweepArrivedReminders();
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([{ number: 12, count: 1 }]);
    expect(await asked(b)).toEqual([{ number: 7, count: 1 }]);
    expect(await asked(early)).toEqual([]);
  });

  it("puts a store's late orders in one notice", async () => {
    const a = await store();
    for (const k of [3, 1, 2]) await order(a, k, 5);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([{ number: 1, count: 3 }]);
  });

  it("asks nothing about other orders", async () => {
    const [a, closed] = [await store(), await store("suspended")];
    await order(a, 1, 9, { status: "delivered" });
    await order(a, 2, 9, { status: "cancelled" });
    await order(a, 3, 9, { by: "pickup" });
    await order(a, 4, 9, { by: "none" });
    await order(a, 5, 9, { state: "failed" });
    await order(closed, 6, 9);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([]);
    expect(await asked(closed)).toEqual([]);
  });

  it("asks again when the order goes out again", async () => {
    const a = await store();
    const id = await order(a, 1, 8);
    await pool.query(`UPDATE store_orders SET arrive_asked_at = now() - interval '5 days' WHERE id = $1`, [id]);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([]);
    await sentOut(a, 1, id, 3.5);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([{ number: 1, count: 1 }]);
  });

  it("asks about an order sent out again after a failed delivery", async () => {
    const a = await store();
    const id = await order(a, 1, 9, { state: "failed" });
    await pool.query(`UPDATE store_orders SET ship_at = now() - interval '7 days' WHERE id = $1`, [id]);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([]);
    await sentOut(a, 1, id, 4);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([{ number: 1, count: 1 }]);
  });

  it("asks once about an order with no history, whatever changes it later", async () => {
    const a = await store();
    const id = await order(a, 1, 9);
    await pool.query(`DELETE FROM order_status_history WHERE store_order_id = $1`, [id]);
    await pool.query(`UPDATE store_orders SET updated_at = now() - interval '9 days' WHERE id = $1`, [id]);
    await sweepArrivedReminders();
    await pool.query(`UPDATE store_orders SET arrive_asked_at = now() - interval '8 days', updated_at = now() - interval '4 days' WHERE id = $1`, [id]);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([{ number: 1, count: 1 }]);
  });

  it("Diwan says the store marked it, and the merchant's page that its pieces were taken", async () => {
    const a = await store();
    const id = await order(a, 1, 1);
    await pool.query(`UPDATE store_orders SET payment_method = 'cliq', stock_taken = false WHERE id = $1`, [id]);
    expect((await setStoreOrderStatus(a, id, "delivered", "shipping")).result).toBe("ok");
    const row = (await listShipOrders("delivered", `shop-${n}`, null)).rows.find((x) => x.id === id);
    expect(row?.ship).toMatchObject({ state: "delivered", by: null, byStore: true });
    const mine = await storeOrderByNumber(a, "1");
    expect(mine?.ship).toMatchObject({ state: "delivered" });
    expect(mine).toMatchObject({ payment: "test", took: true });
  });

  it("goes by Diwan's number of days", async () => {
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('arrived_reminder', '{"days":6}')`);
    const a = await store();
    await order(a, 1, 5);
    await order(a, 2, 7);
    await sweepArrivedReminders();
    expect(await asked(a)).toEqual([{ number: 2, count: 1 }]);
  });
});
