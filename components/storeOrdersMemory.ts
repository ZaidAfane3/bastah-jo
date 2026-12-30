import { onAccountChange } from "./accountChange";
import { firstAnswer } from "./firstAnswers";
import { serverMode } from "./notifications";
import { STORE_ORDERS_CAP, STORE_ORDERS_PAGES } from "./orderCut";
import type { OrderFacts } from "./orderFacts";
import { accountHeader } from "./session";
import { handFactsOf, serverRows, type StoreOrderRow } from "./storeOrderRows";
import { patientFetch } from "./timeoutSignal";

/* The store orders the home page and Reports count (useStoreOrders.ts), kept in this tab's memory for the account signed
   in, so another page starts from them and a check reads only what changed since (GET /api/orders?all=1&since=<tag>,
   server/changedOrders.ts), not every order again. What is here is always what one whole read would give: where that is
   not sure, everything is read again. Nothing is kept in the browser. */

/** Every store order as last read. `total`: how many the store had then (more than `rows` past the most pages read);
    `tag`: the server's mark of that read, null: the next one reads everything; `wholeAt`: when everything was last read */
export type ReadOrders = { rows: StoreOrderRow[]; hand: Map<number, OrderFacts>; cutBefore: number | null; total: number; tag: string | null; wholeAt: number };
type Answer = { orders?: unknown; changed?: unknown; handFacts?: unknown; next?: unknown; total?: unknown; tag?: unknown };

/* everything is read again after this long all the same */
const WHOLE_MS = 6 * 60 * 60_000;

/* a page is about 1 MB, half a minute on a slow line: it may take its time as long as it is coming */
const STALL_MS = 30_000;

const tagIn = (j: Answer) => (typeof j.tag === "string" && j.tag ? j.tag : null);
const idOf = (o: StoreOrderRow) => Number(o.serverId);

/* more than the pages read: the orders placed before the oldest one read are missing, with whatever happened to them later */
function oldestOf(rows: readonly StoreOrderRow[]): number | null {
  let oldest = Infinity;
  for (const o of rows) if (o.created > 0 && o.created < oldest) oldest = o.created;
  return Number.isFinite(oldest) ? oldest : null;
}

/** Every store order of the signed-in merchant, newest first, page by page (GET /api/orders?all=1, then &before=<next>
    until "next" is null). `cutBefore`: when STORE_ORDERS_PAGES pages were read and there are more, the time the oldest
    order read was placed (an older order was not read: neither it nor its later sale or refund is in any
    figure, components/orderCut.ts cutNote), else null. `had`: what was read before: only what changed since is asked for,
    and an order that did not change stays the same object (storeNumbers.ts keeps its entries by it). Throws when the
    server can't be reached, says no, or sends nothing for 30 s: nothing half read is ever given. */
export async function fetchStoreOrders(signal: AbortSignal, get: typeof fetch = fetch, had: ReadOrders | null = null): Promise<ReadOrders> {
  const ask = async (url: string): Promise<Answer> => {
    const r = await (firstAnswer(url) ?? patientFetch(url, { credentials: "same-origin", cache: "no-store", headers: accountHeader() }, STALL_MS, signal, get));
    if (!r.ok) throw new Error(`orders ${r.status}`);
    return (await r.json()) as Answer;
  };
  let first: Answer | null = null;
  if (had?.tag && Date.now() - had.wholeAt < WHOLE_MS) {
    const j = await ask(`/api/orders?all=1&since=${encodeURIComponent(had.tag)}`);
    if (Array.isArray(j.changed)) {
      const now = withChanged(had, j);
      if (now) return now;
    } else first = j;
  }
  const wholeAt = Date.now();
  const rows: StoreOrderRow[] = [];
  let hand = new Map<number, OrderFacts>();
  let tag: string | null = null;
  let total = 0;
  let before: string | null = null;
  for (let page = 0; page < STORE_ORDERS_PAGES; page++) {
    const j: Answer = first ?? (await ask(`/api/orders?all=1${before ? `&before=${before}` : ""}`));
    first = null;
    /* one by one: a 10,000-order page spread into push() would pass every row as an argument */
    for (const o of serverRows(j.orders)) rows.push(o);
    if (page === 0) {
      hand = handFactsOf(j.handFacts);
      tag = tagIn(j);
      total = Number(j.total);
    }
    before = typeof j.next === "string" && /^\d+$/.test(j.next) ? j.next : null;
    if (!before) return { rows, hand, cutBefore: null, total: rows.length, tag, wholeAt };
  }
  return { rows, hand, cutBefore: oldestOf(rows), total, tag, wholeAt };
}

/** What was read with the orders changed since put in, as a whole read now would give it; null when it can't be sure
    of that: the store does not have as many orders as this makes (one was deleted) */
function withChanged(had: ReadOrders, j: Answer): ReadOrders | null {
  const changed = serverRows(j.changed);
  let rows = had.rows;
  const added: StoreOrderRow[] = [];
  for (const o of changed) {
    const i = placeOf(had.rows, idOf(o));
    const was = had.rows[i];
    if (was?.serverId !== o.serverId) {
      /* older than the oldest of the most orders read: not one of them, and in the store's count already */
      if (had.cutBefore === null || i < had.rows.length) added.push(o);
      continue;
    }
    /* written, but nothing the pages read of it: the same one stays */
    if (JSON.stringify(was) === JSON.stringify(o)) continue;
    if (rows === had.rows) rows = had.rows.slice();
    rows[i] = o;
  }
  const total = had.total + added.length;
  if (total !== j.total) return null;
  /* newest first, as the server gives them: an order whose number was given first may be saved after a later one */
  if (added.length) rows = [...added, ...rows].sort((a, b) => idOf(b) - idOf(a));
  let cutBefore = had.cutBefore;
  if (rows !== had.rows && (cutBefore !== null || rows.length > STORE_ORDERS_CAP)) {
    rows = rows.slice(0, STORE_ORDERS_CAP);
    cutBefore = oldestOf(rows);
  }
  return { rows, hand: j.handFacts === undefined ? had.hand : handFactsOf(j.handFacts), cutBefore, total, tag: tagIn(j), wholeAt: had.wholeAt };
}

/* where the order `id` is in the list, newest first, or would be */
function placeOf(rows: readonly StoreOrderRow[], id: number): number {
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (idOf(rows[mid]) > id) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/* ---------------- this tab's copy ---------------- */

/** `at`: when it was last read. "failed": the first read did not come (a later one that fails keeps what there is) */
type Memory = { state: "loading" | "ready" | "failed"; at: Date | null; read: ReadOrders | null };
const NONE: Memory = { state: "loading", at: null, read: null };
let memory = NONE;
/* the read on its way: one at a time, for every page that needs it */
let going: { stop: AbortController; done: Promise<void> } | null = null;
const pages = new Set<() => void>();

function set(next: Memory) {
  memory = next;
  pages.forEach((f) => f());
}
function stop() {
  going?.stop.abort();
  going = null;
}

/* another account, or none, or the tour (accountChange.ts): the orders of the one before leave the memory now */
onAccountChange(() => {
  stop();
  set(NONE);
  if (pages.size && serverMode()) void readOrders(false);
});

/** What is known of the store's orders: nothing in the tour or signed out */
export const ordersNow = (): Memory => (serverMode() ? memory : NONE);
export const noOrders = (): Memory => NONE;

/** Calls `f` when they change, while a page shows them. The read on its way stops with the last such page (not when
    another one opens in its place: it goes on for that one). */
export function onOrders(f: () => void): () => void {
  pages.add(f);
  return () => {
    pages.delete(f);
    setTimeout(() => !pages.size && stop(), 0);
  };
}

/** Reads what changed (everything, the first time). One on its way is waited for; `fresh`: it may have been answered
    before what the page knows of, so it is stopped and a new one goes. Never throws. */
export function readOrders(fresh: boolean): Promise<void> {
  if (going && !fresh) return going.done;
  stop();
  /* "Try again": waiting, not failed */
  if (fresh && memory.state === "failed") set(NONE);
  const req = new AbortController();
  const mine = { stop: req, done: Promise.resolve() };
  going = mine;
  mine.done = (async () => {
    try {
      const read = await fetchStoreOrders(req.signal, fetch, memory.read);
      if (going === mine) set({ state: "ready", at: new Date(), read });
    } catch {
      /* offline, refused or aborted: the numbers keep what they have; with none yet, the page offers "Try again" */
      if (going === mine && !memory.read) set({ ...NONE, state: "failed" });
    } finally {
      if (going === mine) going = null;
    }
  })();
  return mine.done;
}
