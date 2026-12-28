import { db } from "./db";
import { readSetting } from "./settings";

/* «هل وصل الطلب؟» / "Did it arrive?" (owner, 29 Dec 2026). Delivery companies have no link to Bastah: the merchant talks to
   Bastah Ship or his own courier outside the site and marks each order delivered himself. One he forgets stays out for
   delivery: its customer never gets the "delivered" email, and a cash order never reads as paid. So an order out for
   delivery for Diwan's number of days (platform setting arrived_reminder, 3) asks him in his bell.

   - Counted from the last time it went out for delivery (order_status_history; an order from before the history: its last
     change, asked about once only). store_orders.arrive_asked_at is when he was asked: once each time it goes out, so an order moved back and
     sent out again is asked about again.
   - One notice a store for all the orders due in the same sweep, never one each: the first sweep after this went live
     finds every old one at once.
   - Only orders someone delivers (Bastah Ship or his own courier), not pickup, not one Bastah marked not delivered since
     it went out (he was told), and not while the store is suspended. The orders he adds by hand are not kept in store_orders
     and are not asked about.
   - The bell only, no email. */
export async function sweepArrivedReminders(): Promise<number> {
  const pool = await db();
  const { days } = await readSetting("arrived_reminder", pool);
  const { rows } = await pool.query(
    `WITH due AS (
       SELECT o.id FROM store_orders o
         JOIN shops s ON s.account_id = o.account_id
         LEFT JOIN LATERAL (
           SELECT h.changed_at AS at FROM order_status_history h
            WHERE h.store_order_id = o.id AND h.field = 'status' AND h.to_value = 'shipping'
            ORDER BY h.id DESC LIMIT 1) sent ON true
         CROSS JOIN LATERAL (SELECT COALESCE(sent.at, o.updated_at) AS at) went
        WHERE o.status = 'shipping' AND o.ship_by IN ('dukkan', 'own') AND o.fulfil = 'delivery'
          AND NOT (o.ship_state = 'failed' AND COALESCE(o.ship_at >= went.at, true)) AND s.status <> 'suspended'
          AND went.at <= now() - make_interval(days => $1)
          AND (o.arrive_asked_at IS NULL OR o.arrive_asked_at < sent.at)
        FOR UPDATE OF o SKIP LOCKED),
     asked AS (UPDATE store_orders o SET arrive_asked_at = now() FROM due WHERE o.id = due.id RETURNING o.account_id, o.number)
     INSERT INTO notifications (account_id, kind, params)
       SELECT account_id, 'askArrived', jsonb_build_object('number', min(number), 'count', count(*)) FROM asked GROUP BY account_id
     RETURNING id`,
    [days],
  );
  return rows.length;
}

const EVERY = 10 * 60_000;
const ga = globalThis as typeof globalThis & { bastahArrived?: { running: boolean; timer: ReturnType<typeof setInterval> | null } };

/** Makes sure this process sweeps (now, then every 10 minutes). Never waits and never throws. */
export function kickArrivedReminders(): void {
  const loop = (ga.bastahArrived ??= { running: false, timer: null });
  if (loop.timer) return;
  const run = async () => {
    if (loop.running) return;
    loop.running = true;
    await sweepArrivedReminders()
      .catch((e) => console.error("[did it arrive] sweep stopped, trying again in 10 minutes:", (e as Error)?.message ?? e))
      .finally(() => (loop.running = false));
  };
  loop.timer = setInterval(() => void run(), EVERY);
  void run();
}
