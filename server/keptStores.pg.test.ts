/* The stores this process keeps (server/keptStores.ts) are never shown after a change, on a real Postgres. It writes rows,
   so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name
   ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_kept_test npx vitest run server/keptStores.pg.test.ts */
import type pg from "pg";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { defaultConfig } from "@/components/storefront/config";
import type { PublicStoreOpen } from "@/components/publicStore";
import { seal } from "./crypto";
import { KeptStores } from "./keptStores";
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
    for (const [, r] of kept) expect(r.mark).toMatch(new RegExp(`^${s.id} seen-[a-z]+ #e1:[A-Za-z0-9+/]{38}$`));
    expect(kept.has("seen-orders")).toBe(false);
    const both = seal(JSON.stringify([product(8)]));
    const t = await store();
    for (const x of [s, t]) await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [x.id, both]);
    for (const x of [s, t, s, t]) expect(((await publicStore(x.slug)) as PublicStoreOpen).products.map((p) => p.id)).toEqual([8]);
  });

  /* another process of the app: its own code, its own connections and its own kept stores. `max` 0: one that keeps nothing */
  async function process(max: number) {
    const all = globalThis as unknown as { bastahStores?: KeptStores; dukkanPool?: unknown; dukkanReady?: unknown };
    const ours = { bastahStores: all.bastahStores, dukkanPool: all.dukkanPool, dukkanReady: all.dukkanReady };
    Object.assign(all, { bastahStores: new KeptStores(max), dukkanPool: undefined, dukkanReady: undefined });
    vi.resetModules();
    try {
      const m = await import("./publicStore");
      await m.publicStore("nobody-here");
      const kept = all.bastahStores as KeptStores;
      return { ...m, kept };
    } finally {
      Object.assign(all, ours);
    }
  }

  it("hundreds of random changes: two processes that keep stores answer as one that keeps nothing, after each", async () => {
    let seed = 20261231;
    const rnd = (k: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return Math.floor((seed / 0x7fffffff) * k * 0.999999);
    };
    const pick = <T,>(a: readonly T[]): T => a[rnd(a.length)];
    const [a, b, none] = [await process(1e8), await process(60_000), await process(0)];
    const shops = [await store(), await store(), await store()];
    const words = ["Oud", "عود", "", "e1:oud", "<b>x</b>", "A\u0000b", "عطر Rose", "x".repeat(400), "😀 رائحة"];
    const some = (k: number, f: (i: number) => unknown) => Array.from({ length: rnd(k) }, (_, i) => f(i));
    const value: Record<string, () => unknown> = {
      "seen-setup": () => ({ name: pick(words), slug: "x", pickup: !!rnd(2), pays: pick([["cash"], [], "no"]), phone: pick(["", "0791234567"]), shipping: pick([undefined, { mode: "own", phone: "0790000000", fee: 2 }]) }),
      "seen-products": () => (rnd(8) ? some(6, (i) => product(rnd(9), { nameAr: pick(words), nameEn: pick(words), description: pick(words), category: pick(words), categories: pick([undefined, [pick(words)], 5]), hidden: !rnd(4), ...(rnd(5) ? {} : { deletedAt: 5 }), soldOnline: { 1: rnd(5) }, sizes: some(3, () => ({ name: pick(words), quantity: rnd(5) })), quantity: i })) : pick<unknown>([{}, null, [null, 3, "x"]])),
      "seen-storefront": () => (rnd(8) ? design({ header: { ...defaultConfig.header, storeLanguage: pick(["ar", "en", "both"]), showLanguage: !!rnd(2) }, theme: { ...defaultConfig.theme, titleStyle: pick(["pop", "bold"]) } }) : pick<unknown>([{}, [], null])),
      "seen-pages": () => some(4, (i) => page(i + rnd(3), pick(words))),
      "seen-coupons": () => some(3, (i) => ({ ...coupon(`C${i}`), value: rnd(50), active: !!rnd(3) })),
      "seen-categories": () => some(4, (i) => ({ id: `c${i}`, en: pick(words), ar: pick(words), ...(rnd(2) ? { made: true } : {}), ...(i && !rnd(3) ? { main: "c0" } : {}) })),
      "seen-themes": () => pick([{ active: pick(["", "lamma", "jawhar"]), custom: [] }, null]),
      "seen-maintenance": () => ({ ready: !rnd(3) }),
    };
    /* the products and the design more often: they are what is kept as it was made */
    const keys = [...Object.keys(value), ...Array(3).fill("seen-storefront"), ...Array(2).fill("seen-products")] as string[];
    const text = (key: string) => (rnd(40) ? JSON.stringify(value[key]()) : "{broken");
    const copies: { id: string; key: string; value: string }[] = [];
    const did: Record<string, number> = {};
    let open = 0;
    const langs = new Map<string, string>();
    let turned = 0;
    for (let i = 0; i < 400; i++) {
      const s = pick(shops), key = pick(keys), what = pick(["save", "save", "save", "save", "several", "undone", "delete", "plain", "copy", "back", "back", "swap", "shop", "theme", "same"]);
      did[what] = (did[what] ?? 0) + 1;
      if (what === "save") await putValue(pool, s.id, key, text(key));
      if (what === "several" || what === "undone") {
        const c = await pool.connect();
        await c.query("BEGIN");
        for (let k = 0; k < 3; k++) await putValue(c, s.id, pick([key, "seen-products"]), text(key));
        /* read in the middle: what is not saved yet is nobody's */
        await Promise.all([a.publicStore(s.slug), b.publicStore(s.slug)]);
        await c.query(what === "several" ? "COMMIT" : "ROLLBACK");
        c.release();
      }
      if (what === "delete") await pool.query(`DELETE FROM store_data WHERE account_id = $1 AND key = $2`, [s.id, key]);
      if (what === "plain") await pool.query(`UPDATE store_data SET value = $3 WHERE account_id = $1 AND key = $2`, [s.id, key, text(key)]);
      /* a sealed row copied now, and put back later, in its own store or in another one */
      if (what === "copy") for (const r of (await pool.query(`SELECT account_id AS id, key, '#' || value AS value FROM store_data WHERE account_id = $1 AND key = $2`, [s.id, key])).rows) copies.push({ ...r, value: r.value.slice(1) });
      if (what === "back" && copies.length) {
        const c = pick(copies);
        await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3) ON CONFLICT (account_id, key) DO UPDATE SET value = EXCLUDED.value`, [pick([c.id, s.id]), pick([c.key, c.key, key]), c.value]);
      }
      if (what === "same") await pool.query(`UPDATE store_data SET updated_at = now() WHERE account_id = $1`, [s.id]);
      if (what === "swap") {
        const [x, y] = shops;
        await pool.query(`UPDATE shops SET slug = slug || '-tmp' WHERE account_id = $1`, [x.id]);
        await pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [y.id, x.slug]);
        await pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [x.id, y.slug]);
        [x.slug, y.slug] = [y.slug, x.slug];
      }
      if (what === "shop") await pool.query(`UPDATE shops SET paused = $2, published = $3, status = $4 WHERE account_id = $1`, [s.id, !rnd(4), !!rnd(6), rnd(6) ? "active" : "suspended"]);
      if (what === "theme") await pool.query(rnd(2) ? `INSERT INTO theme_purchases (account_id, theme_id, price) VALUES ($1, 'lamma', 10) ON CONFLICT DO NOTHING` : `DELETE FROM theme_purchases WHERE account_id = $1 AND theme_id = 'lamma'`, [s.id]);
      for (const x of [s, pick(shops)]) {
        /* (the first visit of a store without pages may save the legal ones: before the three are compared) */
        await none.publicStore(x.slug);
        const [ra, rb, rn] = await Promise.all([a.storeRows(x.slug), b.storeRows(x.slug), none.storeRows(x.slug)]);
        if (!ra || !rb || !rn) throw new Error("no such store");
        const now = await none.publicStore(x.slug, rn);
        if (now?.status === "open") {
          const o = now as PublicStoreOpen, l = o.onlyLang ?? "both";
          open++;
          if (o.products.length && (langs.get(x.id) ?? l) !== l) turned++;
          langs.set(x.id, l);
        }
        const want = said([await none.storeLoadingLook(rn), now, await none.returnsWhilePaused(rn)]);
        expect(said([await a.storeLoadingLook(ra), await a.publicStore(x.slug, ra), await a.returnsWhilePaused(ra)]), `${i} ${what} ${key}`).toBe(want);
        expect(said([await b.storeLoadingLook(rb), await b.publicStore(x.slug, rb), await b.returnsWhilePaused(rb)]), `${i} ${what} ${key}`).toBe(want);
      }
    }
    /* every kind of change happened, and the two really kept stores while the third kept none */
    expect(Object.keys(did)).toHaveLength(11);
    expect(open).toBeGreaterThan(300);
    expect(turned).toBeGreaterThan(10);
    expect([a.kept.size.stores > 0, none.kept.size.stores]).toEqual([true, 0]);
  }, 120_000);

  it("when what the database left out is not here after all, everything is read again, as if nothing was kept", async () => {
    const s = await store();
    const right = said(await publicStore(s.slug));
    const kept = list().get(s.slug);
    if (!kept) throw new Error("not kept");
    /* the same marks, held under other keys */
    const keys = Array.from(kept.keys());
    list().put(s.slug, new Map(Array.from(kept.values(), (r, i) => [keys[(i + 1) % keys.length], r])));
    expect(said(await publicStore(s.slug))).toBe(right);
    expect(sent).toBeGreaterThan(1000);
    await publicStore(s.slug);
    expect(sent).toBe(0);
  });
});
