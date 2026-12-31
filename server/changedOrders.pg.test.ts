/* What changed since the last read (server/changedOrders.ts), put in what the browser has (components/storeOrdersMemory.ts),
   is exactly a whole read: every money figure is made of it. Each kind of write there is goes through its own code, and
   the two are compared after each one, through the real route. It writes rows, so it runs only with LOCAL_PG=1 and a
   DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_changed_test npx vitest run server/changedOrders.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import type { Pool, PoolClient } from "pg";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ReadOrders } from "@/components/storeOrdersMemory";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

describe.skipIf(!ok)("orders changed since, on a local Postgres", { timeout: 60_000 }, () => {
  let pool: Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; email: string; slug: string; cookie: string };
  const req = (s: Store, path: string, method = "GET", body?: unknown) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json", "x-forwarded-for": `10.7.${n % 250}.${++n % 250}`, "X-Dukkan-Account": encodeURIComponent(s.email) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  async function store(): Promise<Store> {
    const k = ++n;
    const s: Store = { id: "", email: `c${k}@example.test`, slug: `chg-${k}`, cookie: "" };
    s.id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [s.email, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [s.id, s.slug]);
    const setup = { name: s.slug, slug: s.slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash", "cliq"] };
    const products = [
      { id: 1, name: "Oud", price: 10, quantity: 500, kind: "standard", cost: 4 },
      { id: 2, name: "Musk", price: 5, quantity: 500, kind: "standard", cost: 2 },
    ];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}], ["seen-coupons", []]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [s.id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, new NextRequest(`http://${HOST}/`), s.id);
    s.cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    return s;
  }
  type Placed = { id: string; number: number };
  async function place(s: Store, pay = "cash"): Promise<Placed> {
    const { placeStoreOrder } = await import("./storeOrders");
    const r = await placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 3 }, { id: 2, qty: 1 }], customer: { name: "Sara Test", phone: `079${1_000_000 + ((++n * 7919) % 8_999_999)}`, email: `b${n}@example.test`, fulfil: "pickup", pay }, lang: "en" });
    expect(r.status).toBe(200);
    const { rows } = await pool.query(`SELECT id, number FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id]);
    return { id: String(rows[0].id), number: Number(rows[0].number) };
  }
  /* an order as a plain row, on a connection of the test's own */
  const raw = async (c: Pool | PoolClient, s: Store, number: number, id?: string): Promise<string> =>
    String((await c.query(`INSERT INTO store_orders (${id ? "id, " : ""}account_id, number, items, subtotal, total, customer_name, payment_method) VALUES (${id ? "$4, " : ""}$1, $2, $3, 10, 10, 'Raw', 'cash') RETURNING id`, [s.id, number, JSON.stringify([{ id: 1, name: "Oud", qty: 1, price: 10 }]), ...(id ? [id] : [])])).rows[0].id);

  /* the browser's side, over the real route */
  const read = async (s: Store, had: ReadOrders | null, asked: string[] = []): Promise<ReadOrders> => {
    const { fetchStoreOrders } = await import("@/components/storeOrdersMemory");
    const { GET } = await import("@/app/api/orders/route");
    return fetchStoreOrders(new AbortController().signal, (async (u: string) => (asked.push(u), GET(req(s, u)))) as unknown as typeof fetch, had);
  };
  /* what the tab has after its check, which must be a whole read now; `whole`: the check had to read everything */
  async function check(s: Store, had: ReadOrders, o: { whole?: boolean; say?: string } = {}): Promise<ReadOrders> {
    const urls: string[] = [];
    const now = await read(s, had, urls);
    const all = await read(s, null);
    expect(now.rows, o.say).toEqual(all.rows);
    expect(JSON.stringify(now.rows), o.say).toBe(JSON.stringify(all.rows));
    expect([...now.hand].sort(), o.say).toEqual([...all.hand].sort());
    expect(now.cutBefore, o.say).toBe(all.cutBefore);
    expect(urls[0], o.say).toContain("&since=");
    /* everything was read again only where it had to be */
    expect(now.wholeAt !== had.wholeAt, o.say).toBe(!!o.whole);
    return now;
  }
  const changedOf = (a: ReadOrders, b: ReadOrders) => b.rows.filter((r) => !a.rows.includes(r)).map((r) => r.serverId);

  beforeAll(async () => {
    pool = await (await import("./db")).db();
  }, 120_000);

  it("nothing changed: nothing is sent, and every order stays the same object in the same list", async () => {
    const s = await store();
    await place(s);
    await place(s);
    await vi.waitFor(async () => expect((await pool.query(`SELECT 1 FROM store_orders WHERE account_id = $1 AND shopper_hash IS NULL`, [s.id])).rows).toEqual([]), { timeout: 5000 }).catch(() => {});
    const a = await check(s, await read(s, null));
    const { changedOrders } = await import("./changedOrders");
    expect(await changedOrders(s.id, a.tag as string)).toMatchObject({ orders: [], hand: null, sum: a.rows.reduce((n, r) => n + (r.v as number), 0) });
    const b = await check(s, a);
    expect(b.rows).toBe(a.rows);
    expect(b.hand).toBe(a.hand);
  });

  it("a store with no orders, then its first", async () => {
    const s = await store();
    let had = await check(s, await read(s, null));
    expect(had.rows).toEqual([]);
    const o = await place(s);
    had = await check(s, had);
    expect(had.rows.map((r) => r.serverId)).toEqual([o.id]);
  });

  it("every status, a payment received, the courier's marks, the archive and back", async () => {
    const { setStoreOrderStatus, confirmStoreOrderPayment, archiveStoreOrders } = await import("./storeOrders");
    const { markShipOrder } = await import("./shipOrders");
    const s = await store();
    const other = await place(s);
    const o = await place(s);
    const cliq = await place(s, "cliq");
    let had = await read(s, null);
    for (const st of ["processing", "shipping", "delivered", "refunded", "delivered", "cancelled", "pending", "processing", "delivered"]) {
      expect(await setStoreOrderStatus(s.id, o.id, st), st).toMatchObject({ result: "ok" });
      const now = await check(s, had, { say: st });
      expect(changedOf(had, now)).toEqual([o.id]);
      had = now;
    }
    expect(await confirmStoreOrderPayment(s.id, cliq.id)).toMatchObject({ result: "ok" });
    had = await check(s, had, { say: "paid" });
    for (const on of [true, false]) {
      expect(await archiveStoreOrders(s.id, [o.id], on)).toMatchObject({ result: "ok", moved: 1 });
      had = await check(s, had, { say: `archive ${on}` });
    }
    /* Bastah Ship's */
    const staff = (await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'S', 'owner', 'none') RETURNING id`, [`st${++n}@example.test`])).rows[0];
    await pool.query(`UPDATE store_orders SET ship_by = 'dukkan', fulfil = 'delivery', status = 'shipping' WHERE id = $1`, [other.id]);
    had = await check(s, had, { say: "ship_by" });
    for (const body of [{ state: "failed", note: "No answer" }, { state: "waiting" }, { state: "delivered" }, { state: "waiting" }]) {
      expect(await markShipOrder(req(s, "/", "PATCH"), { id: String(staff.id), name: "S", email: "", role: "owner" } as never, other.id, body)).toBe("ok");
      had = await check(s, had, { say: JSON.stringify(body) });
    }
    expect(had.rows.length).toBe(3);
  });

  it("a return: asked, accepted, received and its money given back", async () => {
    const { setStoreOrderStatus } = await import("./storeOrders");
    const r = await import("./returns");
    const s = await store();
    await place(s);
    const o = await place(s);
    for (const st of ["processing", "delivered"]) await setStoreOrderStatus(s.id, o.id, st);
    let had = await read(s, null);
    const a = await r.askReturn({ accountId: s.id, source: "store", number: o.number }, { lines: [{ i: 0, q: 2 }], reason: "damaged" }, "merchant");
    if (a.result !== "ok") throw new Error(a.result);
    had = await check(s, had, { say: "asked" });
    await r.answerReturn(s.id, a.id, true);
    had = await check(s, had, { say: "accepted" });
    expect(await r.receiveReturn(s.id, a.id, [true])).toMatchObject({ result: "ok" });
    had = await check(s, had, { say: "received" });
    expect(await r.refundReturn(s.id, a.id, { amount: 20, pay: "cash" })).toMatchObject({ result: "ok" });
    had = await check(s, had, { say: "refunded" });
    expect(had.rows[0].facts?.parts?.[0]).toMatchObject({ amount: 20 });
    /* the money of a refund, undone */
    await setStoreOrderStatus(s.id, o.id, "refunded");
    had = await check(s, had, { say: "the rest refunded" });
    await setStoreOrderStatus(s.id, o.id, "delivered");
    had = await check(s, had, { say: "undone" });
    expect(had.rows[0].facts?.refunds?.[0].undoneAt).toBeGreaterThan(0);
  });

  it("the orders he keeps himself: added, moved, refunded; their facts come only then", async () => {
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const change = async (s: Store, id: string | number, op: object) => {
      const r = await POST(req(s, `/api/store/change/orders/${id}`, "POST", { do: [{ kind: "orders", id: String(id), ...op }] }));
      return { status: r.status, body: await r.json() };
    };
    const s = await store();
    await place(s);
    let had = await read(s, null);
    const added = await change(s, `n${(++n).toString(36).padStart(10, "0")}`, { op: "add", value: { customer: "Ali Hasan", phone: "0791234567", way: "pickup", city: "", address: "", fee: "", pay: "cash", lines: [{ id: 1, qty: 2 }] }, expect: 20 });
    expect(added.status, JSON.stringify(added.body)).toBe(200);
    had = await check(s, had, { say: "added" });
    const id = Number(JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-orders'`, [s.id])).rows[0].value)[0].id);
    expect(had.hand.has(id)).toBe(true);
    for (const [from, to] of [["pending", "processing"], ["processing", "delivered"], ["delivered", "refunded"]]) {
      const was = had.hand.get(id);
      expect((await change(s, id, { op: "move", moves: [{ id, from, to }] })).status).toBe(200);
      had = await check(s, had, { say: to });
      expect(had.hand.get(id)).not.toEqual(was);
    }
    const quiet = await check(s, had);
    expect(quiet.hand).toBe(had.hand);
  });

  it("a write that sets no time of its own, on any table an order is read from", async () => {
    const { setStoreOrderStatus } = await import("./storeOrders");
    const s = await store();
    const a = await place(s);
    const b = await place(s);
    await setStoreOrderStatus(s.id, a.id, "refunded");
    let had = await read(s, null);
    for (const sql of [
      `UPDATE store_orders SET items = '[{"id":1,"name":"Put right","qty":1,"price":10}]' WHERE id = $1`,
      `UPDATE store_orders SET customer_name = 'Another', city = 'Irbid' WHERE id = $1`,
      `UPDATE store_orders SET customer_email = NULL, customer_email_hash = NULL WHERE id = $1`,
      `UPDATE store_orders SET shopper_hash = '' WHERE id = $1`,
      `UPDATE order_refunds SET amount = 1.5 WHERE store_order_id = $1`,
      `UPDATE order_status_history SET changed_at = changed_at - interval '10 minutes' WHERE store_order_id = $1`,
      `INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor, refunded_at) SELECT account_id, number, id, 'store', 2, 'merchant', now() - interval '3 days' FROM store_orders WHERE id = $1`,
      `DELETE FROM store_orders WHERE id = $1`,
    ])
      had = await check(s, (await pool.query(sql, [a.id]), had), { say: sql, whole: sql.startsWith("DELETE") });
    expect(had.rows.map((r) => r.serverId)).toEqual([b.id]);
    /* one deleted while another came: as many as before, and still noticed */
    await pool.query(`DELETE FROM store_orders WHERE id = $1`, [b.id]);
    await place(s);
    await check(s, had, { whole: true });
  });

  it("a change still open when the orders were read is not missed when it is saved later, however much came between", async () => {
    const s = await store();
    const a = await place(s);
    const b = await place(s);
    const late = await pool.connect();
    const slow = await pool.connect();
    try {
      let had = await read(s, null);
      /* its number and its time are given now, before those of all that follows */
      await late.query("BEGIN");
      await late.query(`UPDATE store_orders SET status = 'delivered', delivered_at = now(), updated_at = now() WHERE id = $1`, [a.id]);
      await late.query(`INSERT INTO order_status_history (account_id, order_no, store_order_id, source, from_value, to_value, actor) VALUES ($1, $2, $3, 'store', 'pending', 'delivered', 'merchant')`, [s.id, a.number, a.id]);
      /* in a part of a transaction of its own (a savepoint has its own number) */
      await slow.query("BEGIN");
      await slow.query("SAVEPOINT x");
      await slow.query(`UPDATE store_orders SET customer_name = 'Slow' WHERE id = $1`, [b.id]);
      await slow.query("RELEASE SAVEPOINT x");
      const lateId = await raw(late, s, 900_001);
      for (let i = 0; i < 3; i++) {
        await place(s);
        had = await check(s, had, { say: `while open ${i}` });
      }
      expect(had.rows.some((r) => r.serverId === lateId)).toBe(false);
      await late.query("COMMIT");
      const now = await check(s, had, { say: "saved late" });
      expect(changedOf(had, now).sort()).toEqual([a.id, lateId].sort());
      /* in its place, under the orders that came meanwhile */
      expect(now.rows.findIndex((r) => r.serverId === lateId)).toBe(3);
      await slow.query("COMMIT");
      expect(changedOf(now, await check(s, now, { say: "saved later still" }))).toEqual([b.id]);
    } finally {
      await late.query("ROLLBACK");
      await slow.query("ROLLBACK");
      late.release();
      slow.release();
    }
  });

  it("changes made while a whole read is on its way come with the next check", async () => {
    const s = await store();
    const a = await place(s);
    const { GET } = await import("@/app/api/orders/route");
    const { fetchStoreOrders } = await import("@/components/storeOrdersMemory");
    const had = await read(s, null);
    await pool.query(`UPDATE store_orders SET customer_name = 'Meanwhile' WHERE id = $1`, [a.id]);
    await place(s);
    /* the tag was taken before these, the orders read after them */
    const mixed = await fetchStoreOrders(new AbortController().signal, (async (u: string) => {
      const j = await (await GET(req(s, u))).json();
      return NextResponse.json({ ...j, tag: had.tag });
    }) as unknown as typeof fetch);
    expect(mixed.rows.length).toBe(2);
    await check(s, mixed);
    await check(s, had);
  });

  it("an order the archive's time takes comes again, though nothing was written; another time chosen reads everything", async () => {
    const { setStoreOrderStatus, setStoreArchiveHours } = await import("./storeOrders");
    const s = await store();
    await place(s);
    const o = await place(s);
    await setStoreOrderStatus(s.id, o.id, "delivered");
    let had = await read(s, null);
    await setStoreArchiveHours(s.id, 72);
    had = await check(s, had, { whole: true, say: "another time" });
    await pool.query(`UPDATE store_orders SET delivered_at = now() - interval '72 hours' + interval '2 seconds' WHERE id = $1`, [o.id]);
    had = await check(s, had);
    expect(had.rows[0].archived).toBeUndefined();
    await new Promise((r) => setTimeout(r, 2100));
    had = await check(s, had, { say: "archived by time" });
    expect(had.rows[0].archived).toBeGreaterThan(0);
  });

  it("a month closed since, another account's tag, another start's, an old one or a made-up one: everything is read", async () => {
    const { changedOrders } = await import("./changedOrders");
    const s = await store();
    await place(s);
    const had = await read(s, null);
    const tag = had.tag as string;
    const { openBytes, sealBytes } = await import("./crypto");
    const t = JSON.parse(String(openBytes(Buffer.from(tag, "base64url")))) as { same: string; at: number };
    const sealed = (x: object) => sealBytes(Buffer.from(JSON.stringify({ ...t, ...x }))).toString("base64url");
    /* start, account, archive time, the database's start, closed months */
    const parts = t.same.split("|");
    expect(parts).toHaveLength(5);
    const as = (i: number, v: string) => sealed({ same: parts.map((x, k) => (k === i ? v : x)).join("|") });
    expect(await changedOrders(s.id, as(0, parts[0]))).not.toBeNull();
    expect(await changedOrders(s.id, tag)).not.toBeNull();
    for (const bad of [as(0, "000000000000"), as(1, "1"), as(2, "9"), as(3, "1"), as(4, "2020-01:1"), sealed({ at: Date.now() - 25 * 3_600_000 }), "x", "", JSON.stringify(t), `A${tag}`]) expect(await changedOrders(s.id, bad), bad).toBeNull();
    const b = await store();
    expect(await changedOrders(b.id, tag)).toBeNull();
    await pool.query(`INSERT INTO closed_months (account_id, month, data, marks) VALUES ($1, '2020-01', 'x', '{"h":0,"r":0,"u":[]}')`, [s.id]);
    await check(s, had, { whole: true });
  });

  it("a row of an order's history, or a refund, deleted by hand: nothing is written, and it is noticed at once", async () => {
    const { setStoreOrderStatus } = await import("./storeOrders");
    const s = await store();
    await place(s);
    const o = await place(s);
    for (const st of ["processing", "delivered", "refunded"]) await setStoreOrderStatus(s.id, o.id, st);
    let had = await read(s, null);
    for (const table of ["order_refunds", "order_status_history"]) {
      expect((await pool.query(`DELETE FROM ${table} WHERE id = (SELECT max(id) FROM ${table} WHERE store_order_id = $1)`, [o.id])).rowCount).toBe(1);
      had = await check(s, had, { whole: true, say: table });
    }
    /* of an order he keeps himself: his orders' facts come again */
    await pool.query(`INSERT INTO order_status_history (account_id, order_no, source, to_value, actor) VALUES ($1, 77, 'hand', 'delivered', 'merchant')`, [s.id]);
    const { changedOrders } = await import("./changedOrders");
    had = await check(s, had);
    await pool.query(`DELETE FROM order_status_history WHERE account_id = $1 AND source = 'hand'`, [s.id]);
    expect((await changedOrders(s.id, had.tag as string))?.hand).not.toBeNull();
  });

  it("the store's rows put back as they were before (a backup restored under a running server)", async () => {
    const s = await store();
    const a = await place(s);
    await place(s);
    const c = await pool.connect();
    try {
      await c.query(`CREATE TEMP TABLE kept AS SELECT * FROM store_orders WHERE account_id = ${s.id}`);
      await pool.query(`UPDATE store_orders SET status = 'cancelled', total = 99 WHERE id = $1`, [a.id]);
      await place(s);
      const had = await read(s, null);
      await c.query("BEGIN");
      await c.query(`DELETE FROM store_orders WHERE account_id = $1`, [s.id]);
      await c.query(`INSERT INTO store_orders SELECT * FROM kept`);
      await c.query("COMMIT");
      const now = await check(s, had, { whole: true });
      expect(now.rows.find((r) => r.serverId === a.id)?.status).toBe("pending");
      expect(now.rows).toHaveLength(2);
    } finally {
      await c.query("DROP TABLE IF EXISTS kept");
      c.release();
    }
  });

  it("whatever the browser holds that is not the store's now, or a check that leaves a change out, ends in a whole read", async () => {
    const s = await store();
    const a = await place(s);
    const b = await place(s);
    const had = await read(s, null);
    const older = had.rows[1];
    await pool.query(`UPDATE store_orders SET customer_name = 'New' WHERE id = $1`, [a.id]);
    const now = await read(s, had);
    /* (after the change, as if it had been missed: the tag says it was seen, the order is the one before) */
    const missed = { ...now, rows: now.rows.map((r) => (r.serverId === a.id ? older : r)) };
    const twice = { ...now, rows: [...now.rows, now.rows[1]] };
    const lost = { ...now, rows: now.rows.slice(1) };
    const bare = { ...now, rows: now.rows.map(({ v: _, ...r }) => r) };
    for (const [say, bad] of Object.entries({ missed, twice, lost, bare })) await check(s, bad, { whole: true, say });
    /* a check that forgets one of two changes */
    await pool.query(`UPDATE store_orders SET customer_name = 'Newer' WHERE id = ANY($1::bigint[])`, [[a.id, b.id]]);
    const { GET } = await import("@/app/api/orders/route");
    const { fetchStoreOrders } = await import("@/components/storeOrdersMemory");
    const got = await fetchStoreOrders(new AbortController().signal, (async (u: string) => {
      const j = await (await GET(req(s, u))).json();
      return NextResponse.json(j.changed ? { ...j, changed: j.changed.slice(1) } : j);
    }) as unknown as typeof fetch, now);
    expect(got.wholeAt).not.toBe(now.wholeAt);
    expect(got.rows).toEqual((await read(s, null)).rows);
  });

  it("many orders and many changes at random", async () => {
    const { setStoreOrderStatus } = await import("./storeOrders");
    const s = await store();
    for (let i = 0; i < 60; i++) await raw(pool, s, 5000 + i);
    let had = await read(s, null);
    let seed = 7;
    const rnd = (k: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
    const all = ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"];
    for (let round = 0; round < 40; round++) {
      for (let i = rnd(6); i >= 0; i--) await setStoreOrderStatus(s.id, had.rows[rnd(had.rows.length)].serverId as string, all[rnd(6)]);
      if (rnd(3) === 0) await raw(pool, s, 6000 + round);
      if (rnd(3) === 0) await pool.query(`INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor) SELECT account_id, number, id, 'store', 1, 'merchant' FROM store_orders WHERE id = $1`, [had.rows[rnd(had.rows.length)].serverId]);
      /* now and then a row goes, of any of the tables */
      const gone = rnd(4) ? "" : ["store_orders", "order_refunds", "order_status_history"][rnd(3)];
      const left = gone ? (await pool.query(`DELETE FROM ${gone} WHERE id = (SELECT max(id) FROM ${gone} WHERE account_id = $1)`, [s.id])).rowCount : 0;
      const now = await read(s, had);
      expect(now.rows, `round ${round} ${gone} ${left}`).toEqual((await read(s, null)).rows);
      had = now;
    }
  });
});
