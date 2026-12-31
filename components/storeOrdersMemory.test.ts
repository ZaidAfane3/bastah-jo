/* The store orders in the tab's memory (storeOrdersMemory.ts): one read for every page that needs it, only what changed
   after it, and never a half-read list, another account's orders or a sum of two reads that don't fit.
   That what changed adds up to a whole read on a real database: server/changedOrders.pg.test.ts. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ server: true }));
vi.mock("./notifications", () => ({ serverMode: () => who.server }));
vi.mock("./session", () => ({ accountHeader: () => ({}) }));
/* two pages of two: a cut store is five orders */
vi.mock("./orderCut", async (real) => ({ ...(await real<object>()), STORE_ORDERS_PAGES: 2, STORE_ORDERS_CAP: 4 }));

type Row = { serverId: string; id: number; customer: string; total: number; status: string; created: number; v?: number };
const row = (id: number, more: Partial<Row> = {}): Row => ({ serverId: String(id), id, customer: "A", total: 10, status: "pending", created: 1_760_000_000_000 + id * 60_000, ...more });

/* a server: its orders, and every change with its number */
let orders: Row[] = [];
let log: { n: number; id: string }[] = [];
let clock = 0;
let asked: string[] = [];
let down = false;
/* the server says its orders add up to something else */
let off = 0;
let hold: Promise<void> | null = null;
const put = (r: Row) => {
  orders = [...orders.filter((o) => o.serverId !== r.serverId), { ...r, v: 1000 * (clock + 1) + r.id }].sort((a, b) => Number(b.serverId) - Number(a.serverId));
  log.push({ n: ++clock, id: r.serverId });
};
const drop = (id: number) => (orders = orders.filter((o) => o.serverId !== String(id)));
const answer = (url: string) => {
  const q = new URL(url, "http://x").searchParams;
  const since = q.get("since");
  if (since?.startsWith("t")) {
    const ids = new Set(log.filter((l) => l.n > Number(since.slice(1))).map((l) => l.id));
    return { changed: orders.filter((o) => ids.has(o.serverId)), sum: orders.reduce((n, o) => n + (o.v as number), 0) + off, tag: `t${clock}` };
  }
  const before = Number(q.get("before") ?? Infinity);
  const left = orders.filter((o) => Number(o.serverId) < before);
  return { orders: left.slice(0, 2), handFacts: {}, next: left.length > 2 ? left[1].serverId : null, ...(q.get("before") ? {} : { tag: `t${clock}` }) };
};
vi.stubGlobal("fetch", async (url: string, o: { signal: AbortSignal }) => {
  asked.push(url);
  const j = answer(url);
  if (hold) await hold;
  if (o.signal.aborted || down) throw new Error("no answer");
  return { ok: true, json: async () => JSON.parse(JSON.stringify(j)) };
});

import { accountChanged } from "./accountChange";
import { fetchStoreOrders, onOrders, ordersNow, readOrders, type ReadOrders } from "./storeOrdersMemory";

const readNow = () => ordersNow().read as ReadOrders;
const ids = () => ordersNow().read?.rows.map((o) => Number(o.serverId));
/* the memory is what a whole read gives now */
async function whole() {
  const had = readNow();
  const was = asked;
  asked = [];
  const all = await fetchStoreOrders(new AbortController().signal);
  asked = was;
  expect(had.rows).toEqual(all.rows);
  expect(had.cutBefore).toBe(all.cutBefore);
}

describe("the store's orders in memory", () => {
  beforeEach(() => {
    orders = [];
    log = [];
    clock = 0;
    asked = [];
    down = false;
    off = 0;
    hold = null;
    who.server = true;
    accountChanged();
    [1, 2, 3].forEach((id) => put(row(id)));
  });

  it("reads everything once, for every page that asks, then only what changed; the others stay the same objects", async () => {
    await Promise.all([readOrders(false), readOrders(false)]);
    expect(asked).toEqual(["/api/orders?all=1", "/api/orders?all=1&before=2"]);
    const a = readNow();
    put(row(2, { status: "delivered" }));
    await readOrders(false);
    const b = readNow();
    expect(asked.slice(2)).toEqual(["/api/orders?all=1&since=t3"]);
    expect([b.rows[0] === a.rows[0], b.rows[1] === a.rows[1], b.rows[2] === a.rows[2]]).toEqual([true, false, true]);
    /* the list he sees is never changed in place */
    expect(a.rows[1].status).toBe("pending");
    await whole();
    /* nothing written */
    await readOrders(false);
    expect(readNow().rows).toBe(b.rows);
  });

  it("a new order, one whose number is under another's, and one deleted", async () => {
    drop(2);
    await readOrders(false);
    put(row(5));
    put(row(2));
    await readOrders(false);
    expect(ids()).toEqual([5, 3, 2, 1]);
    await whole();
    const n = asked.length;
    drop(3);
    await readOrders(false);
    expect(ids()).toEqual([5, 2, 1]);
    expect(asked.slice(n)).toEqual(["/api/orders?all=1&since=t5", "/api/orders?all=1", "/api/orders?all=1&before=2"]);
    /* one gone and one come: as many as before, and still noticed */
    drop(2);
    put(row(6));
    await readOrders(false);
    expect(ids()).toEqual([6, 5, 1]);
  });

  it("the versions must add up to what the server says: else everything is read, and the next check goes on from there", async () => {
    await readOrders(false);
    off = 1;
    asked = [];
    await readOrders(false);
    expect(asked).toEqual(["/api/orders?all=1&since=t3", "/api/orders?all=1", "/api/orders?all=1&before=2"]);
    await whole();
    off = 0;
    asked = [];
    await readOrders(false);
    expect(asked).toEqual(["/api/orders?all=1&since=t3"]);
  });

  it("a server that can't say what changed answers with the first page of a whole read, which is used", async () => {
    await readOrders(false);
    const read = readNow();
    put(row(4));
    asked = [];
    const got = await fetchStoreOrders(new AbortController().signal, undefined, { ...read, tag: "old" });
    expect(asked).toEqual(["/api/orders?all=1&since=old", "/api/orders?all=1&before=3"]);
    expect(got.rows.map((o) => Number(o.serverId))).toEqual([4, 3, 2, 1]);
    /* one with no tag at all (an older version of it), or a list read whole long ago: everything */
    for (const had of [{ ...read, tag: null }, { ...read, wholeAt: Date.now() - 61 * 60_000 }]) {
      asked = [];
      await fetchStoreOrders(new AbortController().signal, undefined, had);
      expect(asked[0]).toBe("/api/orders?all=1");
    }
  });

  it("more orders than are read can't be checked: everything is read each time, and the note moves with them", async () => {
    put(row(4));
    await readOrders(false);
    expect(readNow().cutBefore).toBeNull();
    /* the one that makes them too many is noticed */
    for (const step of [() => put(row(5)), () => put(row(6)), () => put(row(1, { status: "refunded" })), () => put(row(4, { status: "delivered" }))]) {
      step();
      await readOrders(false);
      expect(asked.slice(-2)).toEqual(["/api/orders?all=1", expect.stringContaining("&before=")]);
      await whole();
    }
    expect(ids()).toEqual([6, 5, 4, 3]);
    expect(readNow().cutBefore).toBe(row(3).created);
  });

  it("a first read cut in the middle is nothing; a later one that fails keeps the numbers", async () => {
    let n = 0;
    await expect(fetchStoreOrders(new AbortController().signal, (async (u: string) => (++n > 1 ? { ok: false, status: 503 } : { ok: true, json: async () => answer(u) })) as never)).rejects.toThrow();
    down = true;
    await readOrders(false);
    expect(ordersNow()).toMatchObject({ state: "failed", read: null });
    down = false;
    await readOrders(true);
    expect(ordersNow().state).toBe("ready");
    const at = ordersNow().at;
    down = true;
    put(row(9));
    await readOrders(false);
    expect(ordersNow()).toMatchObject({ state: "ready", at });
    expect(ids()).toEqual([3, 2, 1]);
    down = false;
    await readOrders(false);
    expect(ids()).toEqual([9, 3, 2, 1]);
  });

  it("another account, or the tour: nothing of the one before, not even from an answer still on its way", async () => {
    await readOrders(false);
    let go = () => {};
    hold = new Promise((r) => (go = r));
    const late = readOrders(true);
    accountChanged();
    expect(ordersNow()).toMatchObject({ state: "loading", read: null });
    go();
    await late;
    expect(ordersNow().read).toBeNull();
    hold = null;
    await readOrders(false);
    expect(ids()).toEqual([3, 2, 1]);
    who.server = false;
    expect(ordersNow().read).toBeNull();
  });

  it("a read goes on for the page that opens in another's place, and stops when none is left", async () => {
    let go = () => {};
    hold = new Promise((r) => (go = r));
    const first = onOrders(() => {});
    const done = readOrders(false);
    first();
    const second = onOrders(() => {});
    void readOrders(false);
    await new Promise((r) => setTimeout(r, 5));
    go();
    await done;
    expect(asked[0]).toBe("/api/orders?all=1");
    expect(asked.filter((u) => u === asked[0])).toHaveLength(1);
    expect(ids()).toEqual([3, 2, 1]);
    hold = new Promise((r) => (go = r));
    put(row(4));
    const stopped = readOrders(false);
    second();
    await new Promise((r) => setTimeout(r, 5));
    go();
    await stopped;
    expect(ids()).toEqual([3, 2, 1]);
  });
});
