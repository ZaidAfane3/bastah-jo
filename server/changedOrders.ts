import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { ALL_ORDERS_PAGE } from "@/components/orderCut";
import type { OrderFacts } from "@/components/orderFacts";
import { openBytes, sealBytes } from "./crypto";
import { db } from "./db";
import { savedSince } from "./store/values";
import { archivedAtSql, storeArchive, storeOrdersOf, type MerchantStoreOrder } from "./storeOrders";

/* What changed in a store's orders since the browser last read them (GET /api/orders?all=1&since=<tag>): the home page
   and Reports ask every minute, on each return to the tab and at each page, and read every order again for it before.
   The answer must leave the browser with exactly what a whole read would give (server/changedOrders.pg.test.ts), as
   every money figure is made of it.

   How a change is found: by the number of the transaction that wrote each row (Postgres' own xmin), never by a time
   kept with it. Every insert and update moves it, whoever makes it and whether or not it sets updated_at, so a new way
   to change an order can't be missed. The tag holds the oldest transaction still open when the orders were read: one
   not seen then, open or not begun, has that number or a later one, however long it takes to commit. An order comes
   again when its own row, a row of its history or one of its refunds was written since, or when the archive's time
   took it since (nothing is written then). The number of orders goes along, so a deleted one is noticed.

   A whole read instead, when the tag can't say it all: made by another start of the server (another version may read a
   row in another way) or of the database (another copy of it numbers its transactions anew), for another account, with
   another archive time, more than a day ago, a month of the store closed since (its watermark can move the day of any
   change, components/closedMonths.ts markedAt), or more orders changed than a page holds. */

type Q = { query: PoolClient["query"] };

/* this start of the server */
const START = randomBytes(6).toString("hex");
const TAG_MS = 24 * 60 * 60_000;
const TAG = /^([0-9a-f]{12})-(\d{1,18})-(\d{1,4})-(\d{1,16})-(\d{1,10})-(\d{13})$/;

const NOW_COLS = `floor(extract(epoch FROM pg_postmaster_start_time()) * 1000000)::bigint::text AS up, pg_snapshot_xmin(pg_current_snapshot())::xid::text AS x, floor(extract(epoch FROM now()) * 1000)::bigint::text AS t`;
/* sealed: the database's own numbers are nobody's business, and a tag is only ever one given here */
const tagOf = (accountId: string, hours: number, r: { up: string; x: string; t: string }) => sealBytes(Buffer.from([START, accountId, hours, r.up, r.x, r.t].join("-"))).toString("base64url");

/** The tag of a whole read, and how many orders the store has. Asked for BEFORE the orders are read: what changes while
    they are is then sent again, never missed. */
export async function ordersTag(accountId: string, q?: Q): Promise<{ tag: string; total: number }> {
  const c = q ?? (await db());
  const { hours } = await storeArchive(accountId, c);
  const { rows } = await c.query(`SELECT (SELECT count(*)::int FROM store_orders WHERE account_id = $1) AS n, ${NOW_COLS}`, [accountId]);
  return { tag: tagOf(accountId, hours, rows[0]), total: rows[0].n };
}

export type ChangedOrders = { orders: MerchantStoreOrder[]; /* only when one of them may have changed */ hand: Record<number, OrderFacts> | null; total: number; tag: string };

/** The orders changed since `tag` as a whole read gives them (newest first), the facts of the orders he keeps himself when
    they may have changed, how many store orders there are, and the next tag; null: only a whole read can say */
export async function changedOrders(accountId: string, tag: string, q?: Q): Promise<ChangedOrders | null> {
  const [, start, whose, hours, up, xid, at] = TAG.exec(openBytes(Buffer.from(tag, "base64url"))?.toString() ?? "") ?? [];
  if (start !== START || whose !== accountId || !(Math.abs(Date.now() - Number(at)) < TAG_MS)) return null;
  const c = q ?? (await db());
  const a = await storeArchive(accountId, c);
  if (String(a.hours) !== hours) return null;
  /* written since: at most as many transactions ago as the tag's (age(), as the numbers go round) */
  const since = (table: string) => `age(${table}.xmin) <= (SELECT age($2::xid))`;
  /* one statement, so one moment: the orders it names, their count and the next tag are of the same snapshot. The history
     is looked at by its own time first (its index), an hour more than a transaction can take (server/db.ts: 60 s idle,
     30 s a query); the orders are gone through once. */
  const { rows } = await c.query(
    `WITH moved AS MATERIALIZED (
       SELECT store_order_id, source FROM order_status_history h WHERE account_id = $1 AND changed_at >= to_timestamp($3::float8 / 1000) - interval '1 hour' AND ${since("h")}
       UNION ALL SELECT store_order_id, source FROM order_refunds r WHERE account_id = $1 AND ${since("r")})
     SELECT count(*)::int AS n,
            array_agg(o.id::text) FILTER (WHERE ${since("o")} OR ${archivedAtSql(a, "o")} >= to_timestamp($3::float8 / 1000)) AS ids,
            (SELECT array_agg(DISTINCT store_order_id::text) FROM moved WHERE source = 'store') AS moved,
            EXISTS (SELECT 1 FROM moved WHERE source = 'hand') AS hand,
            EXISTS (SELECT 1 FROM closed_months m WHERE account_id = $1 AND ${since("m")}) AS closed,
            ${NOW_COLS}
       FROM store_orders o WHERE o.account_id = $1`,
    [accountId, xid, at],
  );
  const r = rows[0];
  if (r.up !== up || r.closed) return null;
  const ids = [...new Set<string>([...(r.ids ?? []), ...(r.moved ?? [])])];
  if (ids.length > ALL_ORDERS_PAGE) return null;
  const hand = r.hand || (await savedSince(c, accountId, "seen-orders", xid));
  const got = await storeOrdersOf(accountId, ids, hand, a, c);
  return { orders: got.orders, hand: hand ? got.hand : null, total: r.n, tag: tagOf(accountId, a.hours, r) };
}
