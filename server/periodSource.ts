import type { ReportCart } from "@/components/reportColumns";
import { addMonths, CLOSED_CARTS_NOTE, monthOf, monthSpan, type ClosedMonthData, type MonthInput, type MonthKey, type MonthSource } from "@/components/closedMonths";
import type { VisitStats } from "@/components/visitStats";
import type { Want } from "./closedMonthRows";
import { closedMonths, keepKey, storeInputs } from "./closedMonths";
import { markBook } from "./closedMarks";
import { db } from "./db";
import { paced } from "./pause";
import { stockAt } from "./reportData";
import { listStoreCarts } from "./storeCarts";
import { visitStats } from "./storeVisits";
import type { Q } from "./wallet";

type StoreInputs = Awaited<ReturnType<typeof storeInputs>>;

/** Where a store's months come from on the server, for one request: the Reports page and its files
    (app/api/closed-months) and an app the merchant connected (server/connect/tools.ts) read the same numbers. `want`:
    only that much of a saved month is read (server/closedMonthRows.ts). `inputs`: the store as it is now, the one read
    its open month is worked out from. */
export async function monthSource(id: string, now: number, want: Want): Promise<MonthSource & { inputs: () => Promise<StoreInputs> }> {
  const c = (await db()) as unknown as Q;
  const cur = monthOf(now);
  /* the closed months read for this request (each read once; a month not closable yet is never in it) */
  const known = new Map<MonthKey, ClosedMonthData>();
  const tried = new Set<MonthKey>();
  const closed = async (months: readonly MonthKey[]) => {
    /* with the month before the first, so it no longer changes; each month is read (or tried) once in this request */
    const first = [...months].sort()[0];
    const ask = Array.from(new Set([...months, ...(first ? [addMonths(first, -1)] : [])])).filter((m) => !tried.has(m));
    for (const m of ask) tried.add(m);
    if (ask.length) for (const [m, d] of await closedMonths(id, ask, now, c, want)) known.set(m, d);
    return new Map(months.filter((m) => known.has(m)).map((m) => [m, known.get(m) as ClosedMonthData]));
  };
  /* the store's orders, products and visits now (every month worked out now reads the same ones) */
  let base: Promise<[StoreInputs, VisitStats | null]> | null = null;
  const baseOf = () => (base ??= Promise.all([markBook(id, c).then((book) => storeInputs(id, c, book)), visitStats(id).catch(() => null)]));
  return {
    closed,
    inputs: async () => (await baseOf())[0],
    hashKey: keepKey,
    run: paced,
    /* a month worked out now from its OWN input (C1): the open month as it is now, with this month's carts; a month that
       ended but is not closed (its data could not be read whole, or it has not settled yet) with its stock at its end
       and the closed-carts line, never this month's */
    live: async (m) => {
      await closed([m, addMonths(m, -1)]);
      const ended = m !== cur;
      const [[b, visits], carts, stockAtEnd] = await Promise.all([
        baseOf(),
        ended ? Promise.resolve(null) : monthCarts(id),
        ended ? stockAt(c as never, id, monthSpan(m).to) : Promise.resolve(undefined),
      ]);
      const input: MonthInput = { orders: b.orders, products: b.products, visits, carts, ...(ended ? { cartsNote: CLOSED_CARTS_NOTE } : {}), ...(stockAtEnd ? { stockAtEnd } : {}), now, cutBefore: b.cutBefore };
      return input;
    },
  };
}

/* this month's abandoned carts (the server keeps this month's: server/storeCarts.ts range 2), as the files read them:
   never a contact or city */
async function monthCarts(accountId: string): Promise<ReportCart[]> {
  const out: ReportCart[] = [];
  const time = (v: string | null) => (v && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null);
  let next: string | null = null;
  const from = monthSpan(monthOf(Date.now())).from;
  /* at most 500 pages of 100 (components/reportFiles.ts CART_PAGES_MAX) */
  for (let i = 0; i < 500; i++) {
    const page = await listStoreCarts(accountId, 2, next);
    for (const c of page.carts) {
      const at = time(c.updatedAt) ?? 0;
      if (at < from) continue;
      out.push({ name: c.name, lines: c.lines.map((l) => ({ name: l.name, qty: l.qty, ...(l.size ? { size: l.size } : {}) })), total: c.total, updatedAt: at, reminders: c.reminders, remindedAt: time(c.remindedAt), recovered: c.recovered, order: c.order, recoveredAt: time(c.recoveredAt) });
    }
    next = page.next;
    if (!next) break;
  }
  return out;
}
