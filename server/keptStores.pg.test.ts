/* The stores this process keeps (server/keptStores.ts) are never shown after a change, on a real Postgres. It writes rows,
   so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name
   ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_kept_test npx vitest run server/keptStores.pg.test.ts */
import type pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultConfig } from "@/components/storefront/config";
import type { PublicStoreOpen } from "@/components/publicStore";
import { seal } from "./crypto";
import type { KeptStores } from "./keptStores";
import { publicStore, storeLoadingLook, storeRows, returnsWhilePaused } from "./publicStore";
import { addValue, changeValue, putValue, putValues } from "./store/values";

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);

describe.skipIf(!ok)("a kept store on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  /* the letters of saved values the last storeRows was sent */
  let sent = 0;
  const w = (t: string) => ({ en: t, ar: t });
  const product = (id: number, more: object = {}) => ({ id, name: `Oud ${id}`, nameAr: `عود ${id}`, price: 5, quantity: 3, category: "Oud", categories: ["Oud"], images: ["/demo/a.webp"], ...more });
  const design = (more: object = {}) => ({ ...defaultConfig, sections: [{ id: "chips", type: "chips", visible: true, settings: { items: [{ label: w("One"), color: "", link: "" }] } }, ...defaultConfig.sections], ...more });
  const page = (id: number, t: string) => ({ id, type: 0, published: true, footer: true, title: w(t), content: w(t), sections: [] });
  const coupon = (code: string) => ({ id: code, name: `Offer ${code}`, method: "auto", active: true, kind: "percent", value: 10 });
  const START: Record<string, unknown> = {
    "seen-setup": { name: "First", slug: "x", pickup: true, pays: ["cash"], phone: "" },
    "seen-storefront": design(),
    "seen-products": [product(1), product(2)],
    "seen-pages": [page(5, "Ours")],
    "seen-themes": { active: "", custom: [] },
    "seen-coupons": [coupon("A")],
    "seen-categories": [{ id: "a", en: "Oud", ar: "عود", made: true }],
  };
  type Store = { id: string; slug: string };
  async function store(more: Record<string, unknown> = {}): Promise<Store> {
    const k = ++n, slug = `kept-${k}`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`k${k}@example.test`, `+9625${k}`])).rows[0].id);
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, opened_at) VALUES ($1, $2, $2, 6, true, now())
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, opened_at = now()`,
      [id, slug],
    );
    await putValues(pool, id, Object.entries({ ...START, ...more }).map(([key, v]) => [key, JSON.stringify(v)] as const));
    return { id, slug };
  }
  const list = () => (globalThis as unknown as { bastahStores: KeptStores }).bastahStores;
  const forget = (s: Store) => list().put(s.slug, new Map());
  const rowsOf = async (s: Store) => {
    const r = await storeRows(s.slug);
    if (!r?.kept) throw new Error("no such store");
    return { ...r, kept: r.kept };
  };
  /* the names made for a design's pieces that have none are new each time it is cleaned (safeDesign.ts itemKey) */
  const said = (x: unknown) => JSON.stringify(x).replace(/"key":"k[a-z0-9]{1,8}"/g, '"key":"made"');
  /* the visit as it is, then the same with nothing kept: the whole answers are the same, and the first is given back */
  async function visit(s: Store) {
    const kept = await publicStore(s.slug);
    const bytes = sent;
    forget(s);
    expect(said(kept)).toBe(said(await publicStore(s.slug)));
    expect(list().get(s.slug) || !kept || !("products" in kept)).toBeTruthy();
    return { store: kept as PublicStoreOpen, bytes };
  }

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const query = pool.query.bind(pool) as (...a: unknown[]) => Promise<pg.QueryResult>;
    (pool as unknown as { query: unknown }).query = async (...a: unknown[]) => {
      const r = await query(...a);
      if (/AS mark/.test(String(a[0]))) sent = r.rows.reduce((t: number, x: { value: string | null }) => t + (x.value?.length ?? 0), 0);
      return r;
    };
  }, 60_000);

  it("a second visit is sent none of the values, and only the changed one after a change", async () => {
    const s = await store();
    const first = await publicStore(s.slug);
    expect(sent).toBeGreaterThan(1000);
    const again = (await publicStore(s.slug)) as PublicStoreOpen;
    expect(sent).toBe(0);
    /* the very same, the names made for the design's pieces too */
    expect(JSON.stringify(again)).toBe(JSON.stringify(first));
    expect(again.products).toBe((first as PublicStoreOpen).products);
    const setup = JSON.stringify({ ...(START["seen-setup"] as object), name: "Second" });
    await putValue(pool, s.id, "seen-setup", setup);
    expect(((await publicStore(s.slug)) as PublicStoreOpen).setup.name).toBe("Second");
    expect(sent).toBe(setup.length);
  });

  it("every kind of change shows on the very next visit, and the whole answer is the one of a process that kept nothing", async () => {
    const s = await store();
    const changes: [string, unknown, (x: PublicStoreOpen) => unknown, unknown][] = [
      ["seen-setup", { ...(START["seen-setup"] as object), name: "New", shipping: { mode: "own", phone: "0790000000", fee: 2 } }, (x) => x.setup.name, "New"],
      ["seen-products", [product(1, { price: 7 }), product(3)], (x) => x.products.map((p) => [p.id, p.price]), [[1, 7], [3, 5]]],
      ["seen-products", [product(1, { hidden: true }), product(2, { deletedAt: 1 }), product(4, { soldOnline: { 1: 4 } })], (x) => x.products.map((p) => p.id), [4]],
      ["seen-storefront", design({ header: { ...defaultConfig.header, storeLanguage: "en", showLanguage: false } }), (x) => x.onlyLang, "en"],
      ["seen-storefront", design({ header: { ...defaultConfig.header, storeLanguage: "both", showLanguage: true } }), (x) => x.onlyLang, undefined],
      ["seen-pages", [page(5, "Ours"), page(6, "More"), { ...page(7, "Draft"), published: false }], (x) => x.pages?.map((p) => (p as { id: number }).id), [5, 6]],
      ["seen-coupons", [coupon("A"), coupon("B")], (x) => x.discounts?.length, 2],
      ["seen-coupons", [{ ...coupon("A"), end: "2020-01-01" }], (x) => x.discounts?.length, 0],
      ["seen-categories", [{ id: "a", en: "Woods", ar: "خشب", made: true }], (x) => (x.categories as { en: string }[]).map((c) => c.en), ["Woods"]],
      /* a category nobody made on purpose shows while a product on show is in it: the products' change says so */
      ["seen-categories", [{ id: "a", en: "Oud", ar: "عود" }], (x) => (x.categories as { id: string }[] | undefined)?.map((c) => c.id), ["a"]],
      ["seen-products", [product(1, { hidden: true })], (x) => (x.categories as { id: string }[] | undefined)?.map((c) => c.id), undefined],
      ["seen-products", [product(1)], (x) => (x.categories as { id: string }[] | undefined)?.map((c) => c.id), ["a"]],
      ["seen-themes", { active: "lamma", custom: [] }, (x) => x.status, "open"],
      ["seen-storefront", design({ theme: { ...defaultConfig.theme, titleStyle: "pop" } }), (x) => x.status, "open"],
    ];
    for (const [key, value, look, want] of changes) {
      await publicStore(s.slug);
      await putValue(pool, s.id, key, JSON.stringify(value));
      expect(look((await visit(s)).store), key).toEqual(want);
    }
    /* a value taken away, and put there again */
    await pool.query(`DELETE FROM store_data WHERE account_id = $1 AND key = 'seen-coupons'`, [s.id]);
    expect((await visit(s)).store.discounts).toEqual([]);
    await addValue(pool, s.id, "seen-coupons", JSON.stringify([coupon("A")]));
    expect((await visit(s)).store.discounts).toHaveLength(1);
    await changeValue(pool, s.id, "seen-products", "[]");
    expect((await visit(s)).store.products).toEqual([]);
  });

  it("several saves in one transaction, one undone, and the same text saved again", async () => {
    const s = await store();
    const price = async () => (await visit(s)).store.products[0].price;
    const save = (q: Pick<pg.Pool, "query">, p: number) => putValue(q as pg.Pool, s.id, "seen-products", JSON.stringify([product(1, { price: p })]));
    for (let i = 10; i < 20; i++) {
      await publicStore(s.slug);
      const c = await pool.connect();
      await c.query("BEGIN");
      await save(c, i);
      await save(c, i + 100);
      /* not saved yet: visitors see what was */
      expect(await price()).toBe(i === 10 ? 5 : i % 2 ? i + 99 : 1);
      await c.query(i % 2 ? "ROLLBACK" : "COMMIT");
      c.release();
      expect(await price()).toBe(i % 2 ? i + 99 : i + 100);
      if (i % 2) await save(pool, 1);
    }
    await save(pool, 1);
    await publicStore(s.slug);
    await save(pool, 1);
    expect((await visit(s)).bytes).toBeGreaterThan(0);
  });

  it("a row put back from a copy, at any place and with any version Postgres gives it, shows what it holds", async () => {
    const s = await store();
    const read = async () => (await pool.query(`SELECT '#' || value AS v FROM store_data WHERE account_id = $1 AND key = 'seen-setup'`, [s.id])).rows[0].v.slice(1) as string;
    const before = await read();
    await putValue(pool, s.id, "seen-setup", JSON.stringify({ ...(START["seen-setup"] as object), name: "After" }));
    expect((await visit(s)).store.setup.name).toBe("After");
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-setup'`, [s.id, before]);
    expect((await visit(s)).store.setup.name).toBe("First");
    /* the table written anew: every row somewhere else, the values the same: still nothing to send */
    await publicStore(s.slug);
    await pool.query("VACUUM FULL store_data");
    expect((await publicStore(s.slug))?.status).toBe("open");
    expect(sent).toBe(0);
  });

  it("a value from before encryption is never kept", async () => {
    const s = await store();
    const plain = (name: string) => pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-setup'`, [s.id, JSON.stringify({ ...(START["seen-setup"] as object), name })]);
    for (const name of ["Aa", "Bb", "Cc"]) {
      await plain(name);
      expect((await visit(s)).store.setup.name).toBe(name);
      expect(list().get(s.slug)?.has("seen-setup")).toBe(false);
    }
    expect(list().get(s.slug)?.has("seen-products")).toBe(true);
  });

  it("a page being drawn from the version before stays whole while a new one is read, and its late answer brings nothing back", async () => {
    const s = await store();
    const old = await rowsOf(s);
    const was = said(await publicStore(s.slug, old));
    await putValues(pool, s.id, [["seen-products", JSON.stringify([product(9)])], ["seen-setup", JSON.stringify({ ...(START["seen-setup"] as object), name: "New" })]]);
    const now = (await publicStore(s.slug)) as PublicStoreOpen;
    expect([now.setup.name, now.products.map((p) => p.id)]).toEqual(["New", [9]]);
    expect(said(await publicStore(s.slug, old))).toBe(was);
    /* the slower of two reads ends last and leaves its older rows here */
    list().put(s.slug, old.kept);
    expect(((await publicStore(s.slug)) as PublicStoreOpen).products.map((p) => p.id)).toEqual([9]);
    /* the store is let go while its read is on the way */
    const going = storeRows(s.slug);
    forget(s);
    expect((await going)?.data.size).toBe(7);
  });

  it("many visits during many saves: each sees one whole save, never older than the one done before it asked", async () => {
    const s = await store();
    let saved = 0, on = true;
    const save = async () => {
      for (let i = 1; i <= 60; i++) {
        await putValues(pool, s.id, [["seen-products", JSON.stringify([product(1, { price: i })])], ["seen-setup", JSON.stringify({ ...(START["seen-setup"] as object), name: `v${i}` })]]);
        saved = i;
      }
      on = false;
    };
    const look = async () => {
      while (on) {
        const least = saved;
        const x = (await publicStore(s.slug)) as PublicStoreOpen;
        if (least) expect(Number(x.products[0].price)).toBeGreaterThanOrEqual(least);
        if (x.setup.name !== "First") expect(x.setup.name).toBe(`v${x.products[0].price}`);
      }
    };
    await Promise.all([save(), look(), look(), look()]);
    expect((await visit(s)).store.setup.name).toBe("v60");
  });

  it("closed, suspended, given up its link: at once, whatever is kept", async () => {
    const s = await store(), other = await store({ "seen-setup": { ...(START["seen-setup"] as object), name: "Other" } });
    const set = (sql: string) => pool.query(`UPDATE shops SET ${sql} WHERE account_id = $1`, [s.id]);
    const state = async () => (await visit(s)).store?.status ?? null;
    for (const [sql, is] of [["paused = true", "paused"], ["paused = false", "open"], ["status = 'suspended'", "unavailable"], ["status = 'active'", "open"], ["published = false", "soon"], ["published = true", "open"]]) {
      await publicStore(s.slug);
      await set(sql);
      expect(await state(), sql).toBe(is);
    }
    await set("paused = true");
    await publicStore(s.slug);
    const back = await returnsWhilePaused(await rowsOf(s));
    expect([back?.status, back?.products]).toEqual(["open", []]);
    await set(`slug = 'gone-${n}'`);
    expect(await publicStore(s.slug)).toBeNull();
    await pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [other.id, s.slug]);
    expect((await visit(s)).store.setup.name).toBe("Other");
  });

  it("a paid theme bought or taken back, and the starter design, are asked every time; what is kept is never changed", async () => {
    /* (frozen here: a visit that changed a kept part would throw: keptStores.ts) */
    const s = await store({ "seen-themes": { active: "lamma", custom: [] }, "seen-storefront": design({ theme: { ...defaultConfig.theme, titleStyle: "pop" } }) });
    await pool.query(`DELETE FROM theme_purchases WHERE account_id = $1`, [s.id]);
    const title = async () => ((await visit(s)).store.design as typeof defaultConfig).theme.titleStyle;
    const free = await title();
    expect(free).not.toBe("pop");
    await publicStore(s.slug);
    await pool.query(`INSERT INTO theme_purchases (account_id, theme_id, price) VALUES ($1, 'lamma', 10)`, [s.id]);
    expect(await title()).toBe("pop");
    await publicStore(s.slug);
    await pool.query(`DELETE FROM theme_purchases WHERE account_id = $1`, [s.id]);
    expect(await title()).toBe(free);
    await storeLoadingLook(await rowsOf(s));
  });

  it("a live store with no pages saved gets the legal pages, kept as its own, and shows them on the next visit too", async () => {
    const s = await store();
    await pool.query(`DELETE FROM store_data WHERE account_id = $1 AND key = 'seen-pages'`, [s.id]);
    const first = (await publicStore(s.slug)) as PublicStoreOpen;
    expect((await visit(s)).store.pages).toEqual(first.pages);
  });

  it("the row's mark is not opened as a sealed text, and a store of another account with the same text is its own", async () => {
    const s = await store();
    const kept = (await rowsOf(s)).kept;
    for (const [, r] of kept) expect(r.mark).toMatch(/^#e1:[A-Za-z0-9+/]{38}$/);
    expect(kept.has("seen-orders")).toBe(false);
    const both = seal(JSON.stringify([product(8)]));
    const t = await store();
    for (const x of [s, t]) await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [x.id, both]);
    for (const x of [s, t, s, t]) expect(((await publicStore(x.slug)) as PublicStoreOpen).products.map((p) => p.id)).toEqual([8]);
  });
});
