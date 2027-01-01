/* A cart being saved reads only the products its lines name (server/storeCarts.ts namedIn), and shoppers of one store
   saving their carts at the same moment share a read of its products (productsNow). Neither may
   change an answer. The second half writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment (never read from .env.local) of a database on this computer whose name ends in _test, made for it. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { priceCart, productId, sameLines } from "@/components/safeOrder";
import { namedIn } from "./storeCarts";
import { catalogOf } from "./storeOrders";

describe("only the products some lines name", () => {
  /* the same picks each run (a small fixed random) */
  let seed = 7;
  const pick = <T,>(list: readonly T[]): T => list[((seed = (seed * 48271) % 2147483647) >> 8) % list.length];
  const some = <T,>(most: number, make: () => T): T[] => Array.from({ length: pick(Array.from({ length: most + 1 }, (_, i) => i)) }, make);
  const ids = [1, 2, 3, 4, 5, "3", "4", -6];
  const names = ["S", "M", "Medium", "m", "XL"];
  /* what a hand-made or damaged save could hold beside whole products */
  const broken = () => pick<unknown>([null, "x", 7, [], {}, { id: 1 }, { id: "2", sizes: "M", colours: {}, images: 3 }, { id: 3, price: "5", quantity: "4", sizes: [null, 1, {}], colours: [null, { id: "c1" }] }, { id: {}, price: 1 }]);
  const product = () => ({
    id: pick([...ids, null, 1.5]), name: pick(["Bag", "حقيبة", ""]), nameEn: pick(["Bag", ""]), price: pick([5, 2.5, 0, null]), sale: pick([null, 2, 9]),
    quantity: pick([0, 1, 5]), kind: pick(["standard", "clothing", "clothing", "digital", "service"]), shipping: pick([true, true, false]),
    hidden: pick([false, false, false, true]), deletedAt: pick([null, null, null, 5]), categories: some(2, () => pick(["Bags", "New"])), images: some(1, () => pick(["/a.webp", "data:x"])),
    sizes: some(3, () => ({ name: pick(names), quantity: pick([0, 2, 9]), was: some(1, () => pick(names)) })),
    ...pick([{}, {}, { colourPics: true, colours: [{ id: "c1", en: "Red", hex: "#ff0000", quantity: 3, sizes: { M: 2, S: 1 }, images: ["/red.webp"] }, { id: "c2", en: "Blue", hex: "#0000ff", quantity: 0 }] }]),
  });
  const line = () => ({ id: pick<unknown>([...ids, " 2 ", "0x5", "abc", 99, null, {}]), qty: pick<unknown>([1, 1, 2, 7, 0, "1"]), size: pick<unknown>([undefined, ...names]), colour: pick<unknown>([undefined, "c1", "c2", { id: "c1" }]) });

  it("answers about those lines are the ones the whole list gives", () => {
    let priced = 0;
    let same = 0;
    for (let i = 0; i < 10_000; i++) {
      const products = Object.freeze(some(24, () => (pick([1, 2, 3, 4, 5, 6, 7, 8]) === 1 ? broken() : product())).map((p) => (p && typeof p === "object" ? Object.freeze(p) : p)));
      const lines = some(4, line);
      const all = catalogOf(products);
      const few = catalogOf(namedIn(lines, products));
      expect(priceCart(lines, few.catalog)).toEqual(priceCart(lines, all.catalog));
      for (const l of lines) {
        const id = productId(l.id);
        if (id === null) continue;
        for (const at of [id, `${id}|c1`]) expect(few.images.get(at)).toBe(all.images.get(at));
      }
      /* a cart kept before, of these products or of others: compared the same */
      const kept = pick([lines.map((l) => ({ ...l, id: Number(l.id), qty: 1, size: pick(names) })), some(3, line).map((l) => ({ ...l, qty: 1 }))]);
      const bought = priceCart(lines, all.catalog).items;
      expect(sameLines(kept, lines, few.catalog)).toBe(sameLines(kept, lines, all.catalog));
      expect(sameLines(kept, bought, few.catalog)).toBe(sameLines(kept, bought, all.catalog));
      if (bought.length) priced++;
      if (kept.length && sameLines(kept, lines, all.catalog)) same++;
    }
    /* (the picks do reach carts that price to something, and kept carts that are the same) */
    expect(priced).toBeGreaterThan(500);
    expect(same).toBeGreaterThan(50);
  });

  it("a hidden or binned product first in the list leaves its number to the next one; else the first one wins", () => {
    const p = (more: object) => ({ id: 1, name: "P", price: 10, quantity: 5, ...more });
    const price = (list: object[]) => priceCart([{ id: 1, qty: 1 }], catalogOf(namedIn([{ id: 1 }], [{ id: 2, name: "Q", price: 1, quantity: 1 }, ...list])).catalog).subtotal;
    expect(price([p({ hidden: true }), p({ price: 20 }), p({ price: 30 })])).toBe(20);
    expect(price([p({ deletedAt: 1 }), p({ price: 20 })])).toBe(20);
    expect(price([p({}), p({ price: 20 })])).toBe(10);
  });

  it("only those are read; a line whose product can't be told, or a list that is none, is read whole", () => {
    const list = [{ id: 1 }, { id: 2 }, { id: "1" }, null, { id: "x" }];
    expect(namedIn([{ id: 1 }, { id: " 1 " }, { id: 9 }], list)).toEqual([{ id: 1 }, { id: "1" }]);
    for (const l of [null, 5, {}, { id: null }, { id: "0x1" }, { id: [1] }, { id: 1.5 }]) expect(namedIn([{ id: 1 }, l], list)).toBe(list);
    for (const none of [null, {}, "x"]) expect(namedIn([{ id: 1 }], none)).toBe(none);
  });
});

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("many carts of one store saved at once", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  beforeAll(async () => void (pool = await (await import("./db")).db()), 120_000);
  afterAll(async () => void (await pool?.end()));

  async function store(price: number) {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`l${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const slug = `lines-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-products', $2)`, [id, JSON.stringify([{ id: 1, name: "P1", price, quantity: 50 }])]);
    return { id, slug };
  }
  const save = async (slug: string, key: string) => (await import("./storeCarts")).saveStoreCart(slug, { key, lines: [{ id: 1, qty: 1 }], email: `${key}@example.test`, lang: "en" });
  const setPrice = (id: string, price: number) => pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [id, JSON.stringify([{ id: 1, name: "P1", price, quantity: 50 }])]);
  const kept = async (id: string) => (await pool.query(`SELECT subtotal FROM store_carts WHERE account_id = $1 ORDER BY id`, [id])).rows.map((r) => Number(r.subtotal));
  const key = () => `lineskey${++n}`.padEnd(24, "x");

  /* every read of a store's products waits here after the database answered it, until it is let go */
  function hold() {
    const raw = pool.query.bind(pool) as (...a: unknown[]) => Promise<unknown>;
    const reads: { store: string; go: (fail?: boolean) => void }[] = [];
    vi.spyOn(pool, "query").mockImplementation(((...a: unknown[]) => {
      const r = raw(...a);
      const [sql, values] = a as [string, unknown[]];
      if (!/SELECT value FROM store_data/.test(sql) || values[1] !== "seen-products") return r;
      return r.then((x) => new Promise((done, not) => reads.push({ store: String(values[0]), go: (fail) => (fail ? not(new Error("lost")) : done(x)) })));
    }) as never);
    return reads;
  }
  const until = (t: () => boolean) => vi.waitFor(() => expect(t()).toBe(true), 10_000);
  /* long enough for every save to have come to its read */
  const settle = () => new Promise((r) => setTimeout(r, 300));

  it("share the next read, which has a price changed before they came; another store never waits for them", async () => {
    const [s, other] = [await store(10), await store(70)];
    const reads = hold();
    try {
      const first = save(s.slug, key());
      await until(() => reads.length === 1);
      await setPrice(s.id, 25);
      const later = Array.from({ length: 6 }, () => save(s.slug, key()));
      await settle();
      expect(reads.length).toBe(1);
      const away = save(other.slug, key());
      await until(() => reads.length === 2);
      expect(reads[1].store).toBe(other.id);
      reads[1].go();
      expect((await away).status).toBe(200);
      reads[0].go();
      expect((await first).status).toBe(200);
      await until(() => reads.length === 3);
      reads[2].go();
      expect((await Promise.all(later)).map((r) => r.status)).toEqual(Array(6).fill(200));
      /* one read for the six of them */
      expect(reads.length).toBe(3);
    } finally {
      vi.restoreAllMocks();
    }
    expect((await kept(s.id)).sort((a, b) => a - b)).toEqual([10, 25, 25, 25, 25, 25, 25]);
    /* nothing is remembered once they are done */
    await setPrice(s.id, 40);
    await save(s.slug, key());
    expect((await kept(s.id)).at(-1)).toBe(40);
  });

  it("a read that fails is only its own: the ones waiting make another", async () => {
    const s = await store(10);
    const reads = hold();
    try {
      const first = save(s.slug, key()).catch((e: Error) => e.message);
      await until(() => reads.length === 1);
      const later = save(s.slug, key());
      await settle();
      reads[0].go(true);
      expect(await first).toBe("lost");
      await until(() => reads.length === 2);
      reads[1].go();
      expect((await later).status).toBe(200);
    } finally {
      vi.restoreAllMocks();
    }
    expect((await save(s.slug, key())).status).toBe(200);
    expect(await kept(s.id)).toEqual([10, 10]);
  });

  it("a read that never answers does not stop the store's next saves", async () => {
    const s = await store(10);
    const reads = hold();
    try {
      void save(s.slug, key());
      await until(() => reads.length === 1);
      const later = save(s.slug, key());
      await until(() => reads.length === 2);
      reads[1].go();
      expect((await later).status).toBe(200);
      const after = save(s.slug, key());
      await until(() => reads.length === 3);
      reads[2].go();
      expect((await after).status).toBe(200);
      reads[0].go();
    } finally {
      vi.restoreAllMocks();
    }
    await vi.waitFor(async () => expect(await kept(s.id)).toEqual([10, 10, 10]));
    expect((await save(s.slug, key())).status).toBe(200);
  }, 20_000);
});
