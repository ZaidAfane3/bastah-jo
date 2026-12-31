import type { QueryResultRow } from "pg";
import { levelOf, type WalletData, type WalletPay } from "@/components/bastahCard";
import { CARD_LEVELS } from "@/components/diwan/platformSettings";
import { cleanSetup } from "@/components/safeAccount";
import { orderPays, savedPays, type Payment } from "@/components/safeOrder";
import { factsOf, storePayment, type HistoryRow } from "@/components/orderHistory";
import { orderAt, type CountedOrder } from "@/components/storeNumbers";
import { walletPeriod, walletRow, type WalletEntry } from "@/components/walletRows";
import { dayNumberOfKey, dayNumberStart, storeToday } from "@/components/jordanTime";
import { markedAt, monthSpan, type MarkBook } from "@/components/closedMonths";
import { bookOf } from "./closedMarks";
import { db } from "./db";
import { readSettings } from "./settings";
import { parsed } from "./rowValues";
import { giveStoreNumber, storeNumberText } from "./storeNumber";
import { savedValue } from "./store/values";
import { REAL_STORE_ORDER } from "./orderSql";

/* The merchant's Wallet and his Bastah Card, worked out from the store's own orders (the card's rules:
   components/bastahCard.ts).

   What counts: the orders customers placed on the store (store_orders). An order the merchant added by hand, or
   from his own preview, is kept with his own data (store_data "seen-orders") and is not counted here. A card or CliQ
   order whose payment he has not marked received is a test order (components/storeNumbers.ts isTestOrder: nothing was
   charged) and is not counted either. */

export type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> };
const pool = async (q?: Q): Promise<Q> => q ?? ((await db()) as unknown as Q);

/** How many delivered orders a store has (its card's count) */
export async function deliveredCount(accountId: string | number, q?: Q): Promise<number> {
  const { rows } = await (await pool(q)).query(`SELECT count(*)::int AS n FROM store_orders o WHERE o.account_id = $1 AND o.status = 'delivered' AND ${REAL_STORE_ORDER()}`, [accountId]);
  return Number(rows[0]?.n ?? 0);
}

/** A store's card: its delivered orders and the card they reach */
async function cardOf(accountId: string | number, q?: Q) {
  const c = await pool(q);
  const delivered = await deliveredCount(accountId, c);
  return { delivered, index: levelOf(delivered, CARD_LEVELS) };
}

/** Every published store with its chosen ways to pay (shops.store_pays; undefined: never chose, every way Bastah has on).
    Read by Diwan's settings save before a way to pay is switched off for every store. */
export async function publishedPayState(q?: Q): Promise<{ id: string; chosen: Payment[] | undefined }[]> {
  const { rows } = await (await pool(q)).query(`SELECT s.account_id, s.store_pays FROM shops s WHERE s.published`);
  return rows.map((r) => ({ id: String(r.account_id), chosen: r.store_pays == null ? undefined : savedPays(String(r.store_pays).split(",")) }));
}

/** A store order with its status history (order_status_history; empty: older than the history, read as it is now).
    `delivered`: the first time it was delivered, kept whatever happened after. */
export type WalletOrder = {
  id: string; number: number; status: string; pay: WalletPay; payment: string; total: number; placed: number; delivered: number | null; history: HistoryRow[];
};

/* when an order was first delivered; one delivered before that was kept: by its delivery mark, or its last change */
const DELIVERED_SQL = `COALESCE(o.first_delivered_at, o.delivered_at, CASE WHEN o.status = 'delivered' THEN COALESCE(o.ship_at, o.updated_at) END)`;

/* How many orders are read and worked out at a time: a year of a big store is tens of thousands of orders with hundreds of
   thousands of changes, and a few such pages opened together must not fill the server's memory or hold up the others */
const SLICE = 2000;

/** The ids of the store orders that can count in the period `from` to `to` (ms, `to` not included). Never every order of
    the store: a big one has tens of thousands, and this page needs a month's.
    An order counts on the day it became a sale (walletSaleAt), or, its cash still to collect, on the day it was placed.
    Those days are only ever one of these, so an order with none of them in the period is not in it:
    - when it was placed;
    - when it was delivered (an order older than the history);
    - one of its changes, at its own time;
    - one of its changes that a closed month did not see, at the moment markedAt moves it on to: that month's closing, or
      its end. So only the months with that moment in the period are asked for: the changes above the lowest of their marks,
      from before the period.
    This may give an order too many, never one too few: what counts is still worked out from each one, by the one rule. */
async function periodOrderIds(accountId: string, from: number, to: number, marks: MarkBook, c: Q): Promise<string[]> {
  const seen: number[] = [];
  for (const b of marks) {
    const moved = Math.max(b.closedAt, monthSpan(b.month).to);
    if (moved >= from && moved < to) seen.push(b.marks.h);
  }
  const unseen = seen.length
    ? `UNION
     SELECT h.store_order_id FROM order_status_history h WHERE h.account_id = $1 AND h.source = 'store' AND h.changed_at < $2 AND h.id > $4`
    : "";
  const { rows } = await c.query(
    `SELECT h.store_order_id AS id FROM order_status_history h WHERE h.account_id = $1 AND h.source = 'store' AND h.changed_at >= $2 AND h.changed_at < $3
     UNION
     SELECT o.id FROM store_orders o
      WHERE o.account_id = $1 AND ((o.created_at >= $2 AND o.created_at < $3) OR (${DELIVERED_SQL} >= $2 AND ${DELIVERED_SQL} < $3))
     ${unseen}`,
    [accountId, new Date(from), new Date(to), ...(seen.length ? [Math.min(...seen)] : [])],
  );
  return rows.map((r) => String(r.id));
}

/** These store orders, each with its WHOLE status history, cancelled and refunded ones too: one may have been a sale
    before. An order and its history are read together, the history as one text (id, field, from, to, ms; no status or
    payment has a comma or a semicolon in it): a row and an object for every change cost several times more.
    Whose they are is asked in a way no index can answer (FILTER, + 0), so both are found by the order's id whatever the
    database thinks: before its tables are counted (a copy just put back) it took the store's index, and read the store's
    whole history again for every order. */
async function walletOrders(accountId: string, ids: string[], marks: MarkBook, c: Q): Promise<WalletOrder[]> {
  const { rows } = await c.query(
    `SELECT o.id, o.number, o.status, o.payment_method, o.payment_status, o.total, o.created_at, ${DELIVERED_SQL} AS delivered,
            (SELECT string_agg(concat_ws(',', h.id, h.field, COALESCE(h.from_value, ''), h.to_value, floor(extract(epoch FROM h.changed_at) * 1000)::bigint), ';' ORDER BY h.id)
                      FILTER (WHERE h.account_id = $1 AND h.source = 'store')
               FROM order_status_history h WHERE h.store_order_id = o.id) AS changes
       FROM store_orders o
      WHERE o.id = ANY($2::bigint[]) AND o.account_id + 0 = $1`,
    [accountId, ids],
  );
  return rows.map((r) => ({
    id: String(r.id),
    number: Number(r.number),
    status: String(r.status),
    pay: r.payment_method as WalletPay,
    payment: String(r.payment_status),
    total: Number(r.total),
    placed: new Date(r.created_at).getTime(),
    delivered: r.delivered ? new Date(r.delivered).getTime() : null,
    history: r.changes
      ? String(r.changes).split(";").map((x): HistoryRow => {
          const [id, field, was, to, at] = x.split(",");
          /* at the moment the closed months' marks count it (markedAt) */
          return { field: field === "payment" ? "payment" : "status", from: was || null, to, at: markedAt(marks, "h", Number(id), Number(at)) };
        })
      : [],
  }));
}

/** The store's orders of the period as its rule reads them (components/walletRows.ts), worked out a slice at a time: of
    each order only what the rule asks for is kept, never its history. `end`: the moment the period's orders are read at. */
async function periodEntries(accountId: string, from: number, to: number, end: number, c: Q) {
  const marks = await bookOf(accountId, c);
  const ids = await periodOrderIds(accountId, from, to, marks, c);
  const within = (at: number | null): boolean => at !== null && at >= from && at < to;
  const out: (WalletEntry & { id: string })[] = [];
  for (let i = 0; i < ids.length; i += SLICE) {
    for (const o of await walletOrders(accountId, ids.slice(i, i + SLICE), marks, c)) {
      const saleAt = walletSaleAt(o);
      const sold = within(saleAt);
      if (!sold && !within(o.placed)) continue;
      const now = walletOrderNow(o);
      /* asked only of one not sold in the period */
      const stood = sold ? now : walletOrderAt(o, end);
      out.push({ id: o.id, n: o.number, pay: o.pay, total: o.total, placed: o.placed, saleAt, now, atEnd: () => stood });
    }
  }
  return out;
}

/** Everything the merchant's Wallet shows (GET /api/wallet), for the Jordan days from `from` to `to` (inclusive) */
export async function walletOf(accountId: string, from: string, to: string): Promise<WalletData> {
  const c = await pool();
  const now = Date.now();
  /* the period's days, from the first moment of `from` to the first moment after `to` */
  const start = dayNumberStart(dayNumberOfKey(from) ?? 0);
  const after = dayNumberStart((dayNumberOfKey(to) ?? 0) + 1);
  /* the period's end: the end of `to`, or now for one running to today */
  const end = Math.min(now, after);
  const [{ payment_methods }, shop, setupRow, card, entries] = await Promise.all([
    readSettings(["payment_methods"] as const),
    c.query(`SELECT COALESCE(NULLIF(name, ''), slug, '') AS name, store_number FROM shops WHERE account_id = $1`, [accountId]),
    savedValue(c, accountId, "seen-setup"),
    cardOf(accountId, c),
    periodEntries(accountId, start, after, end, c),
  ]);
  const inPeriod = (t: number) => {
    const d = storeToday(new Date(t));
    return d >= from && d <= to;
  };

  /* the period's money and the orders of the table, the tour's rule too (components/walletRows.ts) */
  const { picks, rowsCut, rowsCutBy, ...money } = walletPeriod(entries, inPeriod);
  const shown = picks.map((p) => p.o);
  const names = shown.length
    ? new Map(
        (await c.query(`SELECT id, customer_name FROM store_orders WHERE account_id = $1 AND id = ANY($2::bigint[])`, [accountId, shown.map((o) => o.id)])).rows.map(
          (r) => [String(r.id), String(r.customer_name ?? "")] as const,
        ),
      )
    : new Map<string, string>();
  /* what was really given back of each: its returns, which may be less than their products were sold for (server/returns.ts),
     and the refund of the whole order */
  const parts = shown.length
    ? new Map(
        (await c.query(`SELECT store_order_id, sum(amount) AS n FROM order_refunds WHERE account_id = $1 AND source = 'store' AND undone_at IS NULL AND store_order_id = ANY($2::bigint[]) GROUP BY 1`, [accountId, shown.map((o) => o.id)])).rows.map(
          (r) => [String(r.store_order_id), Number(r.n)] as const,
        ),
      )
    : new Map<string, number>();
  const rows = picks.map((p) => walletRow(p, names.get(p.o.id) ?? "", parts.get(p.o.id)));

  /* his ways to pay now: what Bastah has on and he chose */
  const setup = cleanSetup(parsed(setupRow));
  const bastahOn = (["cliq", "cash", "card"] as const).filter((p) => (payment_methods as unknown as Record<string, { on: boolean }>)[p === "cash" ? "cod" : p]?.on);
  const pays = orderPays(bastahOn as Payment[], setup?.pays) as WalletPay[];

  /* his store number (server/storeNumber.ts), on his Bastah Card; never his account id. A shop row without one yet (made
     a moment ago) gets it now. */
  const storeNumber = shop.rows[0] ? (shop.rows[0].store_number ?? (await giveStoreNumber(c, accountId))) : null;
  return {
    store: { name: String(shop.rows[0]?.name ?? ""), number: storeNumberText(storeNumber) },
    settings: CARD_LEVELS,
    level: card,
    period: { from, to, today: storeToday(), ...money },
    pays,
    rows,
    rowsCut,
    rowsCutBy,
    now,
  };
}

/** The day a store order first became a sale, as Reports dates it (components/orderHistory.ts factsOf soldAt, from its
    status history; whatever it is now); an order older than the history as it is now: delivered on its delivery day,
    a card or CliQ order marked paid on the day it was placed; null: never a sale */
export function walletSaleAt(o: WalletOrder): number | null {
  if (o.history.length) {
    const now = walletOrderNow(o);
    return factsOf(now, o.history, [], true).soldAt ?? null;
  }
  if (o.status === "refunded" || o.status === "cancelled") return null;
  if (o.pay !== "cash" && o.payment !== "paid") return null;
  if (o.status === "delivered") return o.delivered;
  return o.pay !== "cash" ? o.placed : null;
}

/** A store order as the pages' rules read it now (a store order, channel 1) */
const walletOrderNow = (o: WalletOrder) => ({ status: o.status as CountedOrder["status"], channel: 1 as const, pay: o.pay, payment: storePayment(o.pay, o.status, o.payment), created: o.placed });

/** A store order as it stood just before `t` (storeNumbers orderAt, from its status history), as the pages' rules read
    it (a store order, channel 1) */
function walletOrderAt(o: WalletOrder, t: number): CountedOrder {
  const now = walletOrderNow(o);
  const facts = o.history.length ? factsOf(now, o.history, [], true) : undefined;
  return orderAt({ ...now, ...(facts ? { facts } : {}) } as unknown as CountedOrder, t);
}

