import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { ALL_ORDERS_PAGE } from "@/components/orderCut";
import type { OrderFacts } from "@/components/orderFacts";
import { inSnapshot } from "./closedMonths";
import { openBytes, sealBytes } from "./crypto";
import { db } from "./db";
import { savedVersion } from "./store/values";
import { type allStoreOrders, archivedAtSql, storeArchive, storeOrdersOf, type MerchantStoreOrder } from "./storeOrders";

/* The orders the home page and Reports count (GET /api/orders?all=1), and what changed in them since the browser last
   read them (&since=<tag>): the pages ask every minute, on each return to the tab and at each page, and read every order
   again for it before. Every money figure is made of them, so the browser must be left with exactly what a whole read
   would give (server/changedOrders.pg.test.ts).

   Every answer can be proved. Each order comes with its version (`v`): one number made of its own row, each row of its
   history and each of its refunds, every one with the number of the transaction that wrote it (Postgres' own xmin, which
   every insert and update moves, whoever makes it). An answer to a check also says what the versions of ALL the store's
   orders add up to in the database now (`sum`), and the browser adds up those it holds (components/storeOrdersMemory.ts):
   one change missed, sent wrong, lost or put in the wrong place, one order or one row of its history deleted, and the
   two differ. Then it reads everything, as before.

   What changed is found by the same numbers, never by a time kept with a row. The tag holds the oldest transaction still
   open when the orders were read: one not seen then, open or not begun, has that number or a later one, however long it
   takes to commit.

   A whole read instead when the tag can't say it all: made by another start of the server (another version may read a
   row in another way) or of the database (another copy of it numbers its transactions anew), for another account, with
   another archive time or other closed months (their watermarks can move the day of any change, components/closedMonths.ts
   markedAt), more than a day ago, or more orders changed than a page holds. */

type Q = { query: PoolClient["query"] };
/** An order with its version */
type Versioned = MerchantStoreOrder & { v?: number };

/* every read of `run` sees the same moment */
const atOnce = async <T>(run: (c: Q) => Promise<T>): Promise<T> => inSnapshot((await db()) as never, (c) => run(c as never));

/* this start of the server */
const START = randomBytes(6).toString("hex");
const TAG_MS = 24 * 60 * 60_000;

/* sealed: the database's own numbers are nobody's business, and a tag is only ever one given here. `same`: what must
   still be so; `hand`: the orders he keeps himself, as they were; `xid`, `at`: since when */
type Tag = { same: string; hand: string; xid: string; at: number };
const sealTag = (t: Tag) => sealBytes(Buffer.from(JSON.stringify(t))).toString("base64url");
const openTag = (tag: string): Tag | null => JSON.parse(openBytes(Buffer.from(tag, "base64url"))?.toString() ?? "null") as Tag | null;

/* a row's part of a version: 32 bits of its id and of the transaction that wrote it (`kind`: which table it is of) */
const rowVersion = (t: string, kind: number) => `(hashint8extended((${t}.id << 32) | ${t}.xmin::text::bigint, ${kind}) >> 32)`;
const OF_ORDER = rowVersion("o", 1);
const OF_STEP = rowVersion("h", 2);
const OF_REFUND = rowVersion("r", 3);

/* the store's orders at this moment: what their versions add up to, which were written since `xid` (or went to the archive
   by its time since `at`: nothing is written then), and the next tag. One pass over the store's rows of each table. */
async function look(c: Q, accountId: string, since: Tag | null): Promise<{ sum: number; ids: string[]; tag: Tag }> {
  const a = await storeArchive(accountId, c);
  /* written since: at most as many transactions ago as the tag's (age(), as the numbers go round) */
  const written = (t: string) => `($2::xid IS NOT NULL AND age(${t}.xmin) <= (SELECT age($2::xid)))`;
  const { rows } = await c.query(
    `WITH o AS (
       SELECT sum(${OF_ORDER}) AS sum, array_agg(o.id::text) FILTER (WHERE ${written("o")} OR ${archivedAtSql(a, "o")} >= to_timestamp($3::float8 / 1000)) AS ids
         FROM store_orders o WHERE o.account_id = $1),
     h AS (
       SELECT sum(${OF_STEP}) FILTER (WHERE source = 'store') AS sum, sum(${OF_STEP}) FILTER (WHERE source = 'hand') AS hand, array_agg(store_order_id::text) FILTER (WHERE source = 'store' AND ${written("h")}) AS ids
         FROM order_status_history h WHERE h.account_id = $1),
     r AS (
       SELECT sum(${OF_REFUND}) FILTER (WHERE source = 'store') AS sum, sum(${OF_REFUND}) FILTER (WHERE source = 'hand') AS hand, array_agg(store_order_id::text) FILTER (WHERE source = 'store' AND ${written("r")}) AS ids
         FROM order_refunds r WHERE r.account_id = $1)
     SELECT (COALESCE(o.sum, 0) + COALESCE(h.sum, 0) + COALESCE(r.sum, 0))::text AS sum, o.ids AS o, h.ids AS h, r.ids AS r, concat(h.hand, '/', r.hand) AS hand,
            (SELECT string_agg(concat(month, ':', m.xmin), ',' ORDER BY month) FROM closed_months m WHERE account_id = $1) AS months,
            extract(epoch FROM pg_postmaster_start_time())::text AS up, pg_snapshot_xmin(pg_current_snapshot())::xid::text AS xid, floor(extract(epoch FROM now()) * 1000)::float8 AS at
       FROM o, h, r`,
    [accountId, since?.xid ?? null, since?.at ?? null],
  );
  const x = rows[0];
  return {
    sum: Number(x.sum),
    ids: [...new Set<string>([...(x.o ?? []), ...(x.h ?? []), ...(x.r ?? [])])],
    tag: { same: [START, accountId, a.hours, x.up, x.months].join("|"), hand: `${x.hand}/${await savedVersion(c, accountId, "seen-orders")}`, xid: x.xid, at: x.at },
  };
}

/* the orders with their versions, read in the caller's snapshot */
async function versioned(c: Q, accountId: string, orders: MerchantStoreOrder[]): Promise<Versioned[]> {
  if (!orders.length) return orders;
  const part = (of: string, table: string, t: string) => `COALESCE((SELECT sum(${of}) FROM ${table} ${t} WHERE ${t}.store_order_id = o.id AND ${t}.account_id = $1 AND ${t}.source = 'store'), 0)`;
  const { rows } = await c.query(
    `SELECT o.id::text AS id, (${OF_ORDER} + ${part(OF_STEP, "order_status_history", "h")} + ${part(OF_REFUND, "order_refunds", "r")})::float8 AS v FROM store_orders o WHERE o.account_id = $1 AND o.id = ANY($2::bigint[])`,
    [accountId, orders.map((o) => o.serverId)],
  );
  const v = new Map(rows.map((r) => [r.id as string, r.v as number]));
  return orders.map((o) => ({ ...o, v: v.get(o.serverId) }));
}

/** A page of every store order (`read`: allStoreOrders), each with its version, all of one moment; the newest page (`before`
    null) with the tag of this read, taken at that same moment: what changes from then on comes with the next check */
export async function wholeOrders(accountId: string, before: string | null, read: (c: Q) => ReturnType<typeof allStoreOrders>): Promise<{ orders: Versioned[]; hand: Record<number, OrderFacts>; next: string | null; tag?: string }> {
  return atOnce(async (c) => {
    const tag = before ? null : (await look(c, accountId, null)).tag;
    const page = await read(c);
    return { ...page, orders: await versioned(c, accountId, page.orders), ...(tag ? { tag: sealTag(tag) } : {}) };
  });
}

/** `hand`: the facts of the orders he keeps himself, only when they may have changed */
export type ChangedOrders = { orders: Versioned[]; hand: Record<number, OrderFacts> | null; sum: number; tag: string };

/** The orders changed since `tag` as a whole read gives them (newest first), what the versions of all of them add up to,
    and the next tag, all of one moment; null: only a whole read can say */
export async function changedOrders(accountId: string, tag: string): Promise<ChangedOrders | null> {
  const had = openTag(tag);
  if (!had || !(Math.abs(Date.now() - had.at) < TAG_MS)) return null;
  return atOnce(async (c) => {
    const now = await look(c, accountId, had);
    if (now.tag.same !== had.same || now.ids.length > ALL_ORDERS_PAGE) return null;
    const hand = now.tag.hand !== had.hand;
    const got = await storeOrdersOf(accountId, now.ids, hand, await storeArchive(accountId, c), c);
    return { orders: await versioned(c, accountId, got.orders), hand: hand ? got.hand : null, sum: now.sum, tag: sealTag(now.tag) };
  });
}
