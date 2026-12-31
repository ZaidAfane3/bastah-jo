/* The live Wallet reads only the orders that can count in its period (server/wallet.ts periodOrderIds): for made-up stores
   with every kind of awkward history, and for hundreds of periods, its money and its table must be exactly what reading
   EVERY order of the store with its whole history gives (`everyOrder` below: the way it was read before, kept here to
   check against). On a real Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_wallet_test npx vitest run server/walletPeriod.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { WalletPay } from "@/components/bastahCard";
import { markedAt, monthSpan, type MarkBook } from "@/components/closedMonths";
import { dayNumberOfKey, dayNumberStart, storeToday } from "@/components/jordanTime";
import { factsOf, storePayment, type HistoryRow } from "@/components/orderHistory";
import { orderAt, type CountedOrder } from "@/components/storeNumbers";
import { walletPeriod, walletRow } from "@/components/walletRows";
import { markBook } from "./closedMarks";
import { walletOf, walletSaleAt } from "./wallet";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const DAY = 86_400_000;
const t = (day: string, hm = "12:00") => Date.parse(`${day}T${hm}:00+03:00`);
const NOW = t("2026-06-20", "15:30");
const FIRST = t("2026-01-01", "00:00");
const MONTHS = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"];

/* the same made-up numbers every run */
const dice = (seed: number) => {
  let s = seed;
  const below = (n: number) => (s = (s * 48271) % 2147483647) % n;
  /* up to `n` days, to the millisecond (in two throws: one gives at most 2^31, 24 days of milliseconds) */
  const days = (n: number) => below(n) * DAY + below(DAY);
  return { below, days, pick: <T>(list: readonly T[]): T => list[below(list.length)], one: (n: number) => below(n) === 0 };
};

type Move = { field: "status" | "payment"; from: string | null; to: string; at: number; written?: number };
type Made = {
  pay: WalletPay; total: string; created: number; status: string; payment: string;
  delivered?: number | null; first?: number | null; ship?: number | null; updated?: number;
  moves: Move[]; refunds?: { amount: string; at: number; undone?: number }[]; deleted?: boolean;
};

describe.skipIf(!ok)("the Wallet reads only its period's orders, and says what reading them all says", () => {
  let pool: import("pg").Pool;
  const accounts: string[] = [];
  beforeAll(async () => {
    pool = await (await import("./db")).db();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(NOW));
  }, 120_000);
  afterAll(async () => {
    vi.useRealTimers();
    if (accounts.length) await pool.query(`DELETE FROM accounts WHERE id = ANY($1::bigint[])`, [accounts]);
    await pool?.end();
  });

  let made = 0;
  const newStore = async (): Promise<string> => {
    const k = `${process.pid}${++made}${String(performance.now()).replace(".", "").slice(-6)}`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`w${k}@example.test`, `+9627${k}`])).rows[0].id);
    accounts.push(id);
    return id;
  };

  /* The orders, their changes in the order they reached the database (`written`: later than their own time for some), and
     the closed months: each saw only what was written before it closed. */
  async function fill(id: string, orders: Made[], closings: Record<string, number>) {
    /* (the database's own times have microseconds: the times of orders and changes get some) */
    const d = (n: number | null | undefined) => (n == null ? null : new Date(n));
    const ids: string[] = [];
    for (const [i, o] of orders.entries())
      ids.push(
        String(
          (
            await pool.query(
              `INSERT INTO store_orders (account_id, number, status, payment_method, payment_status, subtotal, total, customer_name, created_at, updated_at, delivered_at, first_delivered_at, ship_at)
               VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8::timestamptz + interval '700 microseconds', $9, $10, $11, $12) RETURNING id`,
              [id, 1001 + i, o.status, o.pay, o.payment, o.total, `Customer ${i}`, d(o.created), d(o.updated ?? o.created), d(o.delivered), d(o.first), d(o.ship)],
            )
          ).rows[0].id,
        ),
      );
    const moves = orders.flatMap((o, i) => o.moves.map((m) => ({ ...m, i, written: m.written ?? m.at }))).sort((a, b) => a.written - b.written);
    const seen: { id: number; written: number }[] = [];
    for (const m of moves) {
      const r = await pool.query(
        `INSERT INTO order_status_history (account_id, order_no, store_order_id, source, field, from_value, to_value, actor, changed_at) VALUES ($1, $2, $3, 'store', $4, $5, $6, 'merchant', $7::timestamptz + interval '700 microseconds') RETURNING id`,
        [id, 1001 + m.i, ids[m.i], m.field, m.from, m.to, d(m.at)],
      );
      seen.push({ id: Number(r.rows[0].id), written: m.written });
      /* one he keeps himself is not in the Wallet: its changes have no store order */
      if (seen.length % 9 === 0) await pool.query(`INSERT INTO order_status_history (account_id, order_no, source, from_value, to_value, actor, changed_at) VALUES ($1, 9, 'hand', NULL, 'delivered', 'merchant', $2)`, [id, d(m.at)]);
    }
    for (const [i, o] of orders.entries())
      for (const f of o.refunds ?? [])
        await pool.query(`INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor, refunded_at, undone_at) VALUES ($1, $2, $3, 'store', $4, 'merchant', $5, $6)`, [id, 1001 + i, ids[i], f.amount, d(f.at), d(f.undone)]);
    for (const [month, closed] of Object.entries(closings)) {
      const h = Math.max(0, ...seen.filter((m) => m.written < closed).map((m) => m.id));
      await pool.query(`INSERT INTO closed_months (account_id, month, closed_at, data, marks) VALUES ($1, $2, $3, '{}', $4)`, [id, month, d(closed), JSON.stringify({ h, r: 0, u: [] })]);
    }
    for (const [i, o] of orders.entries()) if (o.deleted) await pool.query(`DELETE FROM store_orders WHERE id = $1`, [ids[i]]);
  }

  /* every order of the store with its whole history, as the Wallet read them before */
  async function everyOrder(id: string) {
    const marks: MarkBook = await markBook(id, pool);
    const orders = await pool.query(
      `SELECT o.id, o.number, o.status, o.payment_method, o.payment_status, o.total, o.created_at, o.customer_name,
              COALESCE(o.first_delivered_at, o.delivered_at, CASE WHEN o.status = 'delivered' THEN COALESCE(o.ship_at, o.updated_at) END) AS delivered,
              (SELECT sum(r.amount) FROM order_refunds r WHERE r.store_order_id = o.id AND r.undone_at IS NULL) AS given
         FROM store_orders o WHERE o.account_id = $1`,
      [id],
    );
    const hist = await pool.query(`SELECT id, store_order_id, field, from_value, to_value, changed_at FROM order_status_history WHERE account_id = $1 AND source = 'store' ORDER BY id`, [id]);
    const by = new Map<string, HistoryRow[]>();
    const own = new Map<string, number[]>();
    for (const r of hist.rows) {
      const k = String(r.store_order_id);
      const at = new Date(r.changed_at).getTime();
      by.set(k, [...(by.get(k) ?? []), { field: r.field, from: r.from_value, to: r.to_value, at: markedAt(marks, "h", Number(r.id), at) }]);
      own.set(k, [...(own.get(k) ?? []), at]);
    }
    return orders.rows.map((r) => {
      const history = by.get(String(r.id)) ?? [];
      const o = { id: String(r.id), number: Number(r.number), status: String(r.status), pay: r.payment_method as WalletPay, payment: String(r.payment_status), total: Number(r.total), placed: new Date(r.created_at).getTime(), delivered: r.delivered ? new Date(r.delivered).getTime() : null, history };
      const now = { status: o.status as CountedOrder["status"], channel: 1 as const, pay: o.pay, payment: storePayment(o.pay, o.status, o.payment), created: o.placed };
      const facts = history.length ? { facts: factsOf(now, history, [], true) } : {};
      return {
        ...o, n: o.number, saleAt: walletSaleAt(o), now, customer: String(r.customer_name), given: r.given === null ? undefined : Number(r.given), own: own.get(o.id) ?? [],
        at: (end: number) => orderAt({ ...now, ...facts } as unknown as CountedOrder, end),
      };
    });
  }
  const span = (from: string, to: string) => ({ from: dayNumberStart(dayNumberOfKey(from) as number), to: dayNumberStart((dayNumberOfKey(to) as number) + 1) });
  function wholeWallet(every: Awaited<ReturnType<typeof everyOrder>>, from: string, to: string) {
    const end = Math.min(NOW, span(from, to).to);
    const inPeriod = (at: number) => storeToday(new Date(at)) >= from && storeToday(new Date(at)) <= to;
    const { picks, ...money } = walletPeriod(every.map((o) => ({ ...o, atEnd: () => o.at(end) })), inPeriod);
    return { ...money, rows: picks.map((p) => walletRow(p, p.o.customer, p.o.given)), picks };
  }
  /* the Wallet's own answer for a period is the whole read's, to the fils; what it picked is given back */
  async function same(id: string, every: Awaited<ReturnType<typeof everyOrder>>, from: string, to: string) {
    const { picks, rows, rowsCut, rowsCutBy, ...money } = wholeWallet(every, from, to);
    const w = await walletOf(id, from, to);
    const { from: _f, to: _t, today: _d, ...period } = w.period;
    expect({ from, to, ...period, rows: w.rows, rowsCut: w.rowsCut, rowsCutBy: w.rowsCutBy }).toEqual({ from, to, ...money, rows, rowsCut, rowsCutBy });
    return picks;
  }

  const STATUSES = ["pending", "processing", "shipping", "delivered", "delivered", "delivered", "cancelled", "refunded"] as const;
  function randomOrder(r: ReturnType<typeof dice>): Made {
    /* any moment; one in six on the edge of a Jordan day, where a period begins and ends */
    const edge = (at: number) => (r.one(6) ? dayNumberStart(dayNumberOfKey(storeToday(new Date(at))) as number) - r.below(2) : at);
    const pay = r.pick(["cash", "cash", "cliq", "card"] as const);
    const created = edge(FIRST + r.days(170));
    let status = "pending";
    let payment = pay === "cash" ? "unpaid" : "test";
    let at = created;
    let first: number | null = null;
    const moves: Move[] = [{ field: "status", from: null, to: "pending", at: created }];
    const add = (field: Move["field"], from: string, to: string) => {
      /* one in three reached the database late, by up to 150 days: many after their month closed */
      const last = moves[moves.length - 1];
      const written = Math.max(last.written ?? last.at, at + (r.one(3) ? r.days(150) : 0));
      moves.push({ field, from, to, at, written });
    };
    for (let n = r.below(6); n > 0; n--) {
      at = edge(at + r.days(r.one(4) ? 50 : 4));
      if (at < moves[moves.length - 1].at) at = moves[moves.length - 1].at;
      if (at >= NOW) break;
      if (pay !== "cash" && r.one(2)) {
        const to = payment === "paid" ? "test" : "paid";
        add("payment", payment, to);
        payment = to;
      } else {
        const to = r.pick(STATUSES);
        if (to === status) continue;
        add("status", status, to);
        status = to;
        if (to === "delivered") first ??= at;
      }
    }
    const last = moves[moves.length - 1].at;
    const o: Made = { pay, total: `${r.below(90)}.${String(r.below(1000)).padStart(3, "0")}`, created, status, payment, first, delivered: status === "delivered" ? last : null, updated: last, moves };
    if (r.one(4)) o.refunds = [{ amount: `${r.below(20)}.005`, at: Math.min(NOW, last + r.days(40)), ...(r.one(2) ? { undone: Math.min(NOW, last + 45 * DAY) } : {}) }];
    /* older than the history, whole or in part; delivered before its time was kept; deleted */
    if (r.one(7)) o.moves = [];
    else if (r.one(9)) o.moves = o.moves.slice(1);
    if (r.one(5)) [o.first, o.delivered, o.ship] = [null, r.one(2) ? null : o.delivered, r.one(2) ? last : null];
    if (r.one(15)) o.deleted = true;
    return o;
  }

  const end = (m: string) => monthSpan(m).to;
  const CLOSINGS: Record<string, Record<string, number>> = {
    "no closed month": {},
    "each month closed within days of its end": Object.fromEntries(MONTHS.map((m, i) => [m, end(m) + 1_800_000 + i * DAY])),
    "months closed late, one of them never": { "2026-01": end("2026-02") + 9 * DAY, "2026-02": end("2026-02") + 9 * DAY, "2026-04": end("2026-05") + 3 * DAY },
    "every month closed on one day, the first time he opened Reports": Object.fromEntries(MONTHS.map((m) => [m, t("2026-06-10")])),
  };
  /* WALLET_SEED: other made-up stores (any number), to compare many more of them by hand */
  const SEED = Number(process.env.WALLET_SEED ?? 0);
  it.each(Object.keys(CLOSINGS).map((k, i) => [k, i] as const))("random histories, %s", async (kind, i) => {
    const r = dice(7919 + i * 104_729 + SEED * 15_485_863);
    const [id, other] = [await newStore(), await newStore()];
    await fill(id, Array.from({ length: 260 }, () => randomOrder(r)), CLOSINGS[kind]);
    await fill(other, Array.from({ length: 20 }, () => randomOrder(r)), CLOSINGS[kind]);
    const every = await everyOrder(id);
    const key = (n: number) => storeToday(new Date(FIRST + n * DAY + DAY / 2));
    const periods: [string, string][] = [["2026-01-01", "2026-06-20"], ["2025-06-01", "2026-06-20"], ["2026-06-01", "2026-06-30"], ["2027-01-01", "2027-01-31"]];
    for (const m of MONTHS) periods.push([`${m}-01`, storeToday(new Date(end(m) - 1))]);
    for (let n = 0; n < 171; n += 1) periods.push([key(n), key(n)]);
    for (let n = 0; n < 60; n++) {
      const a = r.below(170);
      periods.push([key(a), key(Math.min(170, a + r.pick([1, 6, 13, 29, 89])))]);
    }
    let counted = 0;
    let moved = 0;
    for (const [from, to] of periods) {
      const picks = await same(id, every, from, to);
      counted += picks.length;
      /* sold in the period only because a closed month did not see the change: nothing of the order is dated in it */
      const s = span(from, to);
      const inside = (at: number | null) => at !== null && at >= s.from && at < s.to;
      moved += picks.filter((p) => !p.due && !inside(p.o.placed) && !inside(p.o.delivered) && !p.o.own.some(inside)).length;
    }
    /* the check checked something: these really are in the made-up stores */
    expect(counted).toBeGreaterThan(500);
    if (Object.keys(CLOSINGS[kind]).length) expect(moved).toBeGreaterThan(5);
    await same(other, await everyOrder(other), "2026-01-01", "2026-06-20");
  }, 120_000);

  it("each awkward order alone: counted on its day and in no other period", async () => {
    const id = await newStore();
    const st = (from: string | null, to: string, at: number, written?: number): Move => ({ field: "status", from, to, at, written });
    const paid = (at: number, written?: number): Move => ({ field: "payment", from: "test", to: "paid", at, written });
    const jan = t("2026-01-10");
    await fill(
      id,
      [
        /* 1001: a card order placed in January, marked paid in April */
        { pay: "card", total: "10.001", created: jan, status: "pending", payment: "paid", moves: [st(null, "pending", jan), paid(t("2026-04-07"))] },
        /* 1002: delivered in January, but the change reached the server after January closed: February's, on the closing */
        { pay: "cash", total: "20.010", created: jan, status: "delivered", payment: "unpaid", first: t("2026-01-30"), delivered: t("2026-01-30"), moves: [st(null, "pending", jan), st("pending", "delivered", t("2026-01-30"), t("2026-02-05"))] },
        /* 1003: older than the history (read as it is now, so never still to collect), its delivery time only in its last change */
        { pay: "cash", total: "30.100", created: jan, status: "delivered", payment: "unpaid", updated: t("2026-03-03"), moves: [] },
        /* 1004: sold in January, refunded in May (a refund kept, then undone, then the whole): stays January's */
        { pay: "cash", total: "40.000", created: jan, status: "refunded", payment: "test", first: t("2026-01-12"), moves: [st(null, "pending", jan), st("pending", "delivered", t("2026-01-12")), st("delivered", "refunded", t("2026-05-09"))], refunds: [{ amount: "5.000", at: t("2026-03-01"), undone: t("2026-05-02") }, { amount: "38.500", at: t("2026-05-09") }] },
        /* 1005: a sale, then deleted */
        { pay: "cash", total: "50.000", created: jan, status: "delivered", payment: "unpaid", first: jan, delivered: jan, moves: [st(null, "delivered", jan)], deleted: true },
        /* 1006: cash still out at the end of January, delivered in March */
        { pay: "cash", total: "60.007", created: jan, status: "delivered", payment: "unpaid", first: t("2026-03-20"), delivered: t("2026-03-20"), moves: [st(null, "pending", jan), st("pending", "delivered", t("2026-03-20"))] },
        /* 1007: a CliQ order older than the history, marked paid: on the day it was placed */
        { pay: "cliq", total: "70.000", created: jan, status: "shipping", payment: "paid", moves: [] },
      ],
      { "2026-01": t("2026-02-02"), "2026-02": t("2026-03-02") },
    );
    const every = await everyOrder(id);
    const month = async (m: string) => {
      await same(id, every, `${m}-01`, storeToday(new Date(end(m) - 1)));
      const w = await walletOf(id, `${m}-01`, storeToday(new Date(end(m) - 1)));
      return [w.period.sales, w.period.cashToCollect, w.rows.map((x) => x.n).sort()];
    };
    expect(await month("2026-01")).toEqual([110, 80.017, [1002, 1004, 1006, 1007]]);
    expect(await month("2026-02")).toEqual([20.01, 0, [1002]]);
    expect(await month("2026-03")).toEqual([90.107, 0, [1003, 1006]]);
    expect(await month("2026-04")).toEqual([10.001, 0, [1001]]);
    expect(await month("2026-05")).toEqual([0, 0, []]);
    /* both closings in one period: 1002 was missed by the first alone */
    await same(id, every, "2026-02-01", "2026-03-31");
    expect((await walletOf(id, "2026-02-01", "2026-03-31")).period.sales).toBe(110.117);
    expect((await walletOf(id, "2026-01-12", "2026-01-12")).rows).toEqual([{ n: 1004, customer: "Customer 3", pay: "cash", amount: 40, at: t("2026-01-12"), back: true, part: 38.5 }]);
  });

  it("a day reads its own orders, not the store's", async () => {
    const id = await newStore();
    const orders = Array.from({ length: 150 }, (_, i): Made => {
      const at = FIRST + i * DAY + 3_600_000;
      return { pay: "cash", total: "5.000", created: at, status: "delivered", payment: "unpaid", first: at, delivered: at, moves: [{ field: "status", from: null, to: "pending", at }, { field: "status", from: "pending", to: "delivered", at }] };
    });
    await fill(id, orders, {});
    const query = vi.spyOn(pool, "query");
    try {
      const w = await walletOf(id, "2026-03-01", "2026-03-01");
      expect(w.rows.length).toBe(1);
      const answers = (await Promise.all(query.mock.results.map((r) => r.value as unknown as Promise<{ rows: unknown[] }>))).map((r) => r.rows.length);
      expect(Math.max(...answers)).toBeLessThan(20);
    } finally {
      query.mockRestore();
    }
  });

  it("a long period of a big store is read in slices, with none lost between them", async () => {
    const id = await newStore();
    await pool.query(
      `WITH o AS (
         INSERT INTO store_orders (account_id, number, status, payment_method, payment_status, subtotal, total, customer_name, created_at, first_delivered_at)
         SELECT $1, 1000 + n, CASE WHEN n % 3 = 0 THEN 'shipping' ELSE 'delivered' END, 'cash', 'unpaid', n / 1000.0, n / 1000.0, 'C', $2::timestamptz + n * interval '1 minute', CASE WHEN n % 3 = 0 THEN NULL ELSE $2::timestamptz + n * interval '30 minutes' END
           FROM generate_series(1, 4100) n RETURNING id, number, status, created_at, first_delivered_at)
       INSERT INTO order_status_history (account_id, order_no, store_order_id, source, from_value, to_value, actor, changed_at)
       SELECT $1, number, id, 'store', x.f, x.t, 'merchant', x.at FROM o, LATERAL (VALUES (NULL, 'pending', created_at), ('pending', status, COALESCE(first_delivered_at, created_at))) x (f, t, at) WHERE number % 5 <> 0 ORDER BY x.at`,
      [id, new Date(FIRST)],
    );
    const query = vi.spyOn(pool, "query");
    try {
      const w = await walletOf(id, "2026-01-01", "2026-06-20");
      expect(w.rows.length + w.rowsCut).toBe(4100);
      /* 1 to 4100 fils, every one once */
      expect(Math.round((w.period.sales + w.period.cashToCollect) * 1000)).toBe((4100 * 4101) / 2);
      const answers = await Promise.all(query.mock.results.map((r) => r.value as unknown as Promise<{ rows: Record<string, unknown>[] }>));
      const slices = answers.filter((r) => r.rows[0] && "changes" in r.rows[0]).map((r) => r.rows.length);
      expect(slices.length).toBeGreaterThan(1);
      expect(Math.max(...slices)).toBeLessThanOrEqual(2000);
    } finally {
      query.mockRestore();
    }
    const every = await everyOrder(id);
    for (const [from, to] of [["2026-01-01", "2026-06-20"], ["2026-01-01", "2026-01-31"], ["2026-02-10", "2026-03-10"]]) await same(id, every, from, to);
  }, 60_000);

  it("an order's history is found by the order, never by its store, whatever the database thinks", async () => {
    const id = await newStore();
    await fill(id, [{ pay: "cash", total: "5.000", created: FIRST, status: "pending", payment: "unpaid", moves: [{ field: "status", from: null, to: "pending", at: FIRST }] }], {});
    const query = vi.spyOn(pool, "query");
    await walletOf(id, "2026-01-01", "2026-01-01");
    const [sql, args] = query.mock.calls.map((x) => x as unknown as [string, unknown[]]).find(([q]) => q.includes("AS changes")) as [string, unknown[]];
    query.mockRestore();
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL enable_seqscan = off");
      const plan = async () => (await c.query(`EXPLAIN ${sql}`, args)).rows.map((r) => r["QUERY PLAN"]).join("\n");
      expect(await plan()).toContain("order_status_history_store");
      /* with that index gone, no other is a way to it: a store's index would read its whole history for every order (a
         copy just put back, its tables not counted yet, chose that: a month took over 30 s) */
      await c.query("DROP INDEX order_status_history_store");
      expect(await plan()).not.toMatch(/order_status_history_(at|order)|store_orders_account/);
    } finally {
      await c.query("ROLLBACK");
      c.release();
    }
  });
});
