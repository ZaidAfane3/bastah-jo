/* The counts every open page of the dashboard asks for each minute, on a real Postgres: the side menu's red numbers
   (server/merchantBadges.ts) and the Orders page's numbers (server/storeOrders.ts listStoreOrders). They must say what
   the plain rules say, order by order, and be read from the new rows only, not from everything the store has. It writes
   rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose
   name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_menu_counts_test npx vitest run server/menuCounts.pg.test.ts */
import { beforeAll, describe, expect, it } from "vitest";
import { ARCHIVE_HOURS, ARCHIVE_START_HOURS, inArchive } from "@/components/orderArchive";
import { CART_IDLE_MINUTES } from "./storeCarts";

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe.skipIf(!ok)("the dashboard's counts on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let badges: typeof import("./merchantBadges");
  let orders: typeof import("./storeOrders");
  beforeAll(async () => {
    pool = await (await import("./db")).db();
    badges = await import("./merchantBadges");
    orders = await import("./storeOrders");
  }, 60_000);

  async function store(): Promise<string> {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`m${k}@example.test`, `+9624${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published) VALUES ($1, $2, $2, 9, true) ON CONFLICT (account_id) DO NOTHING`, [id, `menu-${k}`]);
    return id;
  }
  type Row = { status?: string; created?: number; updated?: number; archived?: number | null; board?: number | null; delivered?: number | null };
  const at = (ms: number | null | undefined) => (ms == null ? null : new Date(ms).toISOString());
  const place = (id: string, rows: Row[]) =>
    pool.query(
      `INSERT INTO store_orders (account_id, number, status, created_at, updated_at, archived_at, board_at, delivered_at, subtotal, total, customer_name, payment_method)
       SELECT $1, (SELECT COALESCE(max(number), 1000) FROM store_orders WHERE account_id = $1) + i, s, c::timestamptz, u::timestamptz, a::timestamptz, b::timestamptz, d::timestamptz, 1, 1, 'T', 'cash'
         FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[]) WITH ORDINALITY AS t (s, c, u, a, b, d, i)`,
      [id, rows.map((r) => r.status ?? "pending"), rows.map((r) => at(r.created ?? Date.now())), rows.map((r) => at(r.updated ?? r.created ?? Date.now())), rows.map((r) => at(r.archived)), rows.map((r) => at(r.board)), rows.map((r) => at(r.delivered))],
    );
  const cart = (id: string, updated: string, items = `[{"id":1}]`, recovered = false) =>
    pool.query(`INSERT INTO store_carts (account_id, key_hash, items, updated_at, recovered_at) VALUES ($1, $2, $3, ${updated}, ${recovered ? "now()" : "NULL"})`, [id, `k${++n}`, items]);
  const see = (id: string, tab: string, when: string) => pool.query(`INSERT INTO merchant_seen (account_id, tab, seen_at) VALUES ($1, $2, ${when}) ON CONFLICT (account_id, tab) DO UPDATE SET seen_at = EXCLUDED.seen_at`, [id, tab]);

  /* ---------------- the red numbers ---------------- */

  it("the first time ever starts from now: nothing already there is new, what comes after is", async () => {
    const id = await store();
    await place(id, [{ created: Date.now() - DAY }, { created: Date.now() - MIN }]);
    await cart(id, "now() - interval '2 hours'");
    expect(await badges.merchantBadges(id)).toEqual({ counts: { orders: 0, carts: 0, signups: 0 }, bellSeen: 0 });
    await place(id, [{ created: Date.now() + 1000 }]);
    expect((await badges.merchantBadges(id)).counts).toEqual({ orders: 1, carts: 0, signups: 0 });
  });

  it("counts what came after his look to the microsecond, his store's only, and opening the page clears it", async () => {
    const id = await store();
    const other = await store();
    await badges.merchantBadges(id);
    await see(id, "orders", "'2026-12-01 10:00:00.123456+00'");
    for (const [who, when] of [[id, "2026-12-01 10:00:00.123455+00"], [id, "2026-12-01 10:00:00.123456+00"], [id, "2026-12-01 10:00:00.123457+00"], [other, "2026-12-02 10:00:00+00"]])
      await pool.query(`INSERT INTO store_orders (account_id, number, created_at, subtotal, total, customer_name, payment_method) VALUES ($1, $2, $3, 1, 1, 'T', 'cash')`, [who, (++n % 900_000) + 1, when]);
    expect((await badges.merchantBadges(id)).counts.orders).toBe(1);
    await badges.markMerchantSeen(id, "orders");
    expect((await badges.merchantBadges(id)).counts.orders).toBe(0);
  });

  it("a cart is new once its idle hour passed after his look, and only while it holds something and has no order", async () => {
    const id = await store();
    await badges.merchantBadges(id);
    await see(id, "carts", "now() - interval '3 hours'");
    const idle = `interval '${CART_IDLE_MINUTES} minutes'`;
    const seen = "(SELECT seen_at FROM merchant_seen WHERE account_id = $1 AND tab = 'carts')";
    /* abandoned after his look, by a microsecond; at it; before it */
    await cart(id, `${seen} - ${idle} + interval '1 microsecond'`);
    await cart(id, `${seen} - ${idle}`);
    await cart(id, `${seen} - ${idle} - interval '1 day'`);
    /* its hour just passed; not yet; empty; ordered */
    await cart(id, `now() - ${idle}`);
    await cart(id, `now() - ${idle} + interval '5 minutes'`);
    await cart(id, "now() - interval '2 hours'", "[]");
    await cart(id, "now() - interval '2 hours'", undefined, true);
    expect((await badges.merchantBadges(id)).counts.carts).toBe(2);
  });

  /* with thousands of orders and carts, his and others', the numbers read the few new ones: whether he looked yesterday
     or months ago */
  it("reads only the new rows, through the account's own indexes", async () => {
    const id = await store();
    const other = await store();
    for (const who of [id, other]) {
      await pool.query(
        `INSERT INTO store_orders (account_id, number, created_at, subtotal, total, customer_name, payment_method)
         SELECT $1, i, now() - i * interval '1 hour' + interval '30 minutes', 1, 1, 'T', 'cash' FROM generate_series(1, 6000) i`,
        [who],
      );
      await pool.query(`INSERT INTO store_carts (account_id, key_hash, items, updated_at) SELECT $1, 'k' || i, '[{"id":1}]', now() - i * interval '1 hour' - interval '30 minutes' FROM generate_series(1, 6000) i`, [who]);
    }
    await pool.query(`ANALYZE store_orders`);
    await pool.query(`ANALYZE store_carts`);
    await badges.merchantBadges(id);
    type Plan = { "Relation Name"?: string; "Index Name"?: string; "Index Cond"?: string; "Actual Rows": number; "Rows Removed by Filter"?: number; Plans?: Plan[] };
    const flat = (p: Plan): Plan[] => [p, ...(p.Plans ?? []).flatMap(flat)];
    for (const [ago, want] of [["1 day", 24], ["90 days", 2160]] as const) {
      await see(id, "orders", `now() - interval '${ago}'`);
      await see(id, "carts", `now() - interval '${ago}'`);
      /* the statement the page's ask sends, explained */
      const sent: [string, unknown[]][] = [];
      const real = pool.query;
      (pool as { query: unknown }).query = (...a: [string, unknown[]]) => (sent.push(a), (real as (...a: unknown[]) => unknown).apply(pool, a));
      try {
        const { counts } = await badges.merchantBadges(id);
        /* (a cart is new from its idle hour on: one more hour of them, and the last not yet) */
        expect(counts).toEqual({ orders: want, carts: want, signups: 0 });
      } finally {
        pool.query = real;
      }
      const [sql, args] = sent.find(([q]) => q.includes("store_orders")) ?? ["", []];
      const plan = flat((await pool.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${sql}`, args)).rows[0]["QUERY PLAN"][0].Plan);
      const conds = plan.map((p) => `${p["Index Name"]}: ${p["Index Cond"]}`);
      expect(conds.some((c) => /^store_orders_account_created: .*account_id.*created_at >/.test(c))).toBe(true);
      expect(conds.some((c) => /^store_carts_account: .*account_id.*updated_at >/.test(c))).toBe(true);
      /* and no order or cart is read only to be left out */
      const read = plan.filter((p) => p["Relation Name"] === "store_orders" || p["Relation Name"] === "store_carts");
      expect(read.map((p) => p["Rows Removed by Filter"] ?? 0)).toEqual([0, 0]);
    }
  }, 60_000);

  /* ---------------- the Orders page ---------------- */

  it("every view's numbers are what the archive's rule says of each order, for every archive time", async () => {
    const id = await store();
    const now = Date.now();
    const some = [null, now - HOUR, now - 47 * HOUR, now - 49 * HOUR, now - 73 * HOUR, now - 8 * DAY, now - 40 * DAY];
    const rows: (Row & { status: string })[] = [];
    for (const status of ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"])
      for (const archived of [null, now - DAY]) for (const board of some) for (const delivered of status === "delivered" ? some.slice(1) : [null]) rows.push({ status, archived, board, delivered, created: now - 60 * DAY, updated: now - 50 * DAY });
    await place(id, rows);
    for (const hours of [null, ...ARCHIVE_HOURS]) {
      await orders.setStoreArchiveHours(id, hours);
      const away = rows.map((r) => inArchive({ status: r.status, archived: r.archived ?? undefined, boardAt: r.board ?? undefined, doneAt: r.delivered ?? undefined }, { hours: hours ?? ARCHIVE_START_HOURS }, now));
      const tally = (keep: (i: number) => boolean) => rows.reduce<Record<string, number>>((o, r, i) => (keep(i) ? { ...o, [r.status]: (o[r.status] ?? 0) + 1 } : o), {});
      const size = (o: Record<string, number>) => Object.values(o).reduce((s, x) => s + x, 0);
      for (const [view, keep] of [["all", () => true], ["board", (i: number) => !away[i]], ["archive", (i: number) => away[i]]] as const) {
        const page = await orders.listStoreOrders(id, null, undefined, view);
        const counts = tally(keep);
        expect([hours, view, page.counts, page.total]).toEqual([hours, view, counts, size(counts)]);
        expect(page.orders.length).toBe(Math.min(orders.ORDERS_PAGE, size(counts)));
        expect(page.archived).toBe(view === "board" ? away.filter(Boolean).length : undefined);
        expect(page.archive).toEqual({ hours: hours ?? ARCHIVE_START_HOURS, chosen: hours, fallback: ARCHIVE_START_HOURS });
      }
    }
  });

  it("a store with no orders, and one with all of them archived; an older page carries no numbers", async () => {
    const id = await store();
    expect(await orders.listStoreOrders(id, null, undefined, "board")).toMatchObject({ orders: [], next: null, total: 0, counts: {}, archived: 0 });
    await place(id, Array.from({ length: 150 }, () => ({ status: "cancelled" })));
    expect(await orders.listStoreOrders(id, null, undefined, "board")).toMatchObject({ orders: [], next: null, total: 0, counts: {}, archived: 150 });
    const first = await orders.listStoreOrders(id, null, undefined, "archive");
    expect(first).toMatchObject({ total: 150, counts: { cancelled: 150 } });
    const older = await orders.listStoreOrders(id, first.next, undefined, "archive");
    expect([Object.keys(older).sort(), older.orders.length, older.next]).toEqual([["next", "orders"], 50, null]);
  });

  it("the newest page reads the store's orders once for all its numbers", async () => {
    const id = await store();
    const sent: string[] = [];
    await orders.listStoreOrders(id, null, { query: ((q: string, a: unknown[]) => (sent.push(q), pool.query(q, a))) as never }, "board");
    expect(sent.filter((q) => /count\(\*\)/.test(q))).toHaveLength(1);
  });
});
