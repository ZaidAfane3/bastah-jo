/* The kept store pages (keptStorePages.ts) on a real Postgres: everything a store's page is drawn from changes it on the
   very next visit, and nothing drawn while something was wrong is kept. The page itself is drawn here by publicStore, the
   same reader app/[slug]/page.tsx draws from. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in
   the environment of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../kept_test npx vitest run server/keptStorePages.pg.test.ts */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreVariant } from "@/components/storeVariant";
import { PLANS_DEFAULT } from "@/components/plans";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("kept store pages on a local Postgres", () => {
  let pool: import("pg").Pool;
  let kept: typeof import("./keptStorePages");
  let read: typeof import("./publicStore");
  let hostOfStore: typeof import("./customDomains").hostOfStore;
  let storeClock: typeof import("@/components/publicStore").storeClock;
  let n = Date.now() % 1_000_000_000;
  let drawn = 0;
  /* the page as Next sends it (settledHtml.ts), as far as it matters here */
  const next = (page: string, after = "", end = "</body></html>") => `<html><head></head><body>${page}<script id="_R_"></script>${after}${end}`;
  let html = (store: string, clock: number) => next(store.replace(/</g, "&lt;"), `<script>self.__next_f.push(\\"clock\\":${clock})</script>`);
  const plainHtml = html;
  let during: (() => Promise<unknown>) | null = null;
  let more: Record<string, string> = {};
  const V: StoreVariant = { search: "", lang: "ar", phone: false, asks: false, host: "" };
  /* a moment in the middle of a minute, so no test crosses one by itself */
  const NOON = Date.UTC(2027, 0, 5, 9, 0, 10);

  async function store(design: object = {}) {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`k${k}@example.test`, `+9627${k}`])).rows[0].id);
    const slug = `kept-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro')
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`,
      [id, slug],
    );
    const save = (key: string, value: unknown) =>
      pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3) ON CONFLICT (account_id, key) DO UPDATE SET value = $3`, [id, key, JSON.stringify(value)]);
    await save("seen-setup", { name: slug, slug, phone: "0790000000", shipping: { mode: "own", name: "C", phone: "0791111111", fee: 2 } });
    await save("seen-storefront", design);
    await save("seen-products", [{ id: 1, name: "قميص", price: 10, quantity: 5 }]);
    await save("seen-pages", []);
    const visit = async (v = V) => {
      const p = await kept.keptStorePage(slug, v);
      return p && p.body.toString();
    };
    /* visited until it is kept: the first visit is drawn for itself */
    const warm = async () => {
      await visit();
      const page = await visit();
      expect(page).not.toBeNull();
      const before = drawn;
      expect(await visit()).toBe(page);
      expect(drawn).toBe(before);
      return page as string;
    };
    return { id, slug, save, visit, warm };
  }

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify(PLANS_DEFAULT)]);
    kept = await import("./keptStorePages");
    read = await import("./publicStore");
    ({ hostOfStore } = await import("./customDomains"));
    ({ storeClock } = await import("@/components/publicStore"));
  }, 120_000);
  afterAll(async () => void (await pool?.end()));
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOON });
    vi.stubEnv("CUSTOM_DOMAIN_TARGET", "connect.example.test");
    vi.stubEnv("CUSTOM_DOMAIN_IP", "192.0.2.1");
    vi.stubGlobal("fetch", async (url: string) => {
      drawn++;
      const slug = new URL(url).pathname.slice(1);
      const page = [await read.publicStore(slug), await hostOfStore(slug)];
      await during?.();
      return new Response(html(JSON.stringify(page), storeClock()), { headers: { "content-type": "text/html; charset=utf-8", "x-frame-options": "SAMEORIGIN", ...more } });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    during = null;
    more = {};
    html = plainHtml;
  });

  it("the first visit is drawn for itself, the second keeps the page, and the next ones get it with the time it is then", async () => {
    const s = await store();
    expect(await s.visit()).toBeNull();
    const was = drawn;
    const first = await s.visit();
    vi.setSystemTime(NOON + 7_000);
    const later = await s.visit();
    expect(drawn).toBe(was + 1);
    expect(first).toContain(`\\"clock\\":${storeClock(NOON)}`);
    expect(later).toBe(first?.replace(String(storeClock(NOON)), String(storeClock(NOON + 7_000))));
  });

  it("what is kept is what a fresh drawing gives, and keeps the page's headers", async () => {
    const s = await store();
    const page = await s.warm();
    expect(page).toBe(html(JSON.stringify([await read.publicStore(s.slug), null]), storeClock()));
    const headers = new Headers(JSON.parse((await kept.keptStorePage(s.slug, V))?.headers ?? "[]"));
    expect(headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(headers.get("content-type")).toBe("text/html; charset=utf-8");
  });

  /* every row the page is drawn from, each changed as the app changes it, and what the page then shows */
  const order = async (id: string) =>
    String((await pool.query(`INSERT INTO store_orders (account_id, number, status, customer_name, items, subtotal, total, payment_method) VALUES ($1, $2, 'delivered', 'A', '[]', 1, 1, 'cash') RETURNING id`, [id, ++n])).rows[0].id);
  const CHANGES: Record<string, (s: Awaited<ReturnType<typeof store>>) => Promise<unknown>> = {
    "a price": (s) => s.save("seen-products", [{ id: 1, name: "قميص", price: 9, quantity: 5 }]),
    "a product sold out": (s) => s.save("seen-products", [{ id: 1, name: "قميص", price: 10, quantity: 0 }]),
    "his details": (s) => s.save("seen-setup", { name: "Other", slug: s.slug, phone: "0790000000" }),
    "his design": (s) => s.save("seen-storefront", { theme: { primary: "#112233" } }),
    "his pages": (s) => s.save("seen-pages", [{ id: 9001, title: { ar: "عنا", en: "About" }, published: true, sections: [] }]),
    "his categories": (s) => s.save("seen-categories", [{ id: "w", ar: "شتوي", en: "Winter", made: true }]),
    "his discounts": (s) => s.save("seen-coupons", [{ id: "d", name: "خصم", type: 0, kind: "percent", value: 10, active: true, method: "auto" }]),
    "a courier approved": (s) => pool.query(`INSERT INTO documents (account_id, kind, name, status, mime, bytes, draft) VALUES ($1, 'courier_proof', 'x', 'approved', 'image/png', 1, false)`, [s.id]),
    "returns off": (s) => pool.query(`INSERT INTO store_returns (account_id, enabled, days) VALUES ($1, false, 7)`, [s.id]),
    "a rating": async (s) => pool.query(`INSERT INTO store_ratings (order_id, account_id, stars, text, show_on_store) VALUES ($1, $2, 5, 'رائع', true)`, [await order(s.id), s.id]),
    "his pixel": (s) => pool.query(`UPDATE shops SET meta_pixel = '123456789012345' WHERE account_id = $1`, [s.id]),
    "his analytics": async (s) => {
      await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('google_analytics', '{"on":true}') ON CONFLICT (key) DO UPDATE SET value = '{"on":true}'`);
      await pool.query(`UPDATE shops SET ga_id = 'G-ABC1234567', ga_on = true WHERE account_id = $1`, [s.id]);
    },
    "his own domain": (s) => pool.query(`INSERT INTO store_domains (account_id, domain, status, verified_at, proof) VALUES ($1, $2, 'active', now(), 'cname')`, [s.id, `${s.slug}.example.com`]),
    "new orders paused": (s) => pool.query(`UPDATE shops SET plan = NULL, free_used_at = now() - interval '900 days', free_used_of = 100000 WHERE account_id = $1`, [s.id]),
  };
  for (const [what, change] of Object.entries(CHANGES))
    it(`shows on the next visit: ${what}`, async () => {
      const s = await store();
      const page = await s.warm();
      await change(s);
      const next = await s.visit();
      expect(next).not.toBeNull();
      expect(next).not.toBe(page);
      expect(next).toBe(html(JSON.stringify([await read.publicStore(s.slug), await hostOfStore(s.slug)]), storeClock()));
    });

  it("shows on the next visit: a rating taken back, and one whose order is no longer delivered", async () => {
    const s = await store();
    const o = await order(s.id);
    await CHANGES["a rating"](s);
    await pool.query(`INSERT INTO store_ratings (order_id, account_id, stars, text, show_on_store) VALUES ($1, $2, 4, 'جيد', true)`, [o, s.id]);
    expect(await s.warm()).toContain("جيد");
    await pool.query(`UPDATE store_orders SET status = 'cancelled' WHERE id = $1`, [o]);
    const one = await s.visit();
    expect(one).not.toContain("جيد");
    expect(one).toContain("رائع");
    await pool.query(`UPDATE store_ratings SET show_on_store = false WHERE account_id = $1`, [s.id]);
    expect(await s.visit()).not.toContain("رائع");
  });

  it("shows on the next visit: Bastah's settings, its starter design and the themes for sale", async () => {
    const s = await store();
    const setting = (key: string, v: object) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(v)]);
    for (const change of [
      () => setting("starter_template", { theme: { primary: `#${String(n).slice(-6)}` } }),
      () => setting("meta_pixel", { on: false }),
      () => setting("plans", PLANS_DEFAULT),
      () => pool.query(`INSERT INTO catalog_themes (id, source, status, price) VALUES ($1, 'code', 'live', 20)`, [`kept-${n}`]),
      () => pool.query(`UPDATE catalog_themes SET price = 0 WHERE id = $1`, [`kept-${n}`]),
      () => pool.query(`DELETE FROM catalog_themes WHERE id = $1`, [`kept-${n}`]),
      () => pool.query(`INSERT INTO theme_purchases (account_id, theme_id) VALUES ($1, 'kept')`, [s.id]),
    ]) {
      await s.warm();
      const was = drawn;
      await change();
      expect(await s.visit()).not.toBeNull();
      expect(drawn).toBe(was + 1);
    }
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('starter_template', 'meta_pixel', 'google_analytics')`);
  });

  it("a store suspended, closed, taken down, or closed because its plan ended is gone from the next visit, and so is its old link", async () => {
    for (const sql of [
      `UPDATE shops SET status = 'suspended' WHERE account_id = $1`,
      `UPDATE shops SET paused = true WHERE account_id = $1`,
      `UPDATE shops SET published = false WHERE account_id = $1`,
      `UPDATE shops SET plan_paid_until = '2020-01-01' WHERE account_id = $1`,
      `UPDATE shops SET slug = slug || '-new' WHERE account_id = $1`,
      `DELETE FROM accounts WHERE id = $1`,
    ]) {
      const s = await store();
      await s.warm();
      await pool.query(sql, [s.id]);
      expect(await s.visit()).toBeNull();
      expect(await s.visit()).toBeNull();
    }
  });

  it("the same values saved again, or changed and changed back, is another version", async () => {
    const s = await store();
    await s.warm();
    const was = await kept.stateOf(s.slug);
    await s.save("seen-storefront", {});
    expect(await kept.stateOf(s.slug)).not.toEqual(was);
  });

  it("variants are kept apart", async () => {
    const s = await store();
    html = (page, clock) => plainHtml(`${++drawnAs}${page}`, clock);
    let drawnAs = 0;
    const all: StoreVariant[] = [V, { ...V, lang: "en" }, { ...V, phone: true }, { ...V, asks: true }, { ...V, search: "?p=1" }, { ...V, host: "www.example.com" }];
    for (const v of all) {
      expect(await s.visit(v)).toBeNull();
      await s.visit(v);
    }
    const pages = await Promise.all(all.map((v) => s.visit(v)));
    expect(new Set(pages).size).toBe(all.length);
    expect(drawnAs).toBe(all.length);
  });

  it("is drawn again in the next minute, and half a minute after it was drawn", async () => {
    const s = await store();
    await s.warm();
    let was = drawn;
    vi.setSystemTime(NOON + 29_000);
    await s.visit();
    expect(drawn).toBe(was);
    vi.setSystemTime(NOON + 30_000);
    await s.visit();
    expect(drawn).toBe(was + 1);
    was = drawn;
    vi.setSystemTime(NOON + 49_999);
    await s.visit();
    expect(drawn).toBe(was);
    vi.setSystemTime(NOON + 50_000);
    await s.visit();
    expect(drawn).toBe(was + 1);
  });

  it("is not kept past the moment its free days to choose a plan end", async () => {
    const s = await store();
    const days = PLANS_DEFAULT.chooseDays * 86_400_000;
    await pool.query(`UPDATE shops SET plan = NULL, free_used_at = $2, free_used_of = 100000 WHERE account_id = $1`, [s.id, new Date(NOON + 5_000 - days)]);
    expect(await s.warm()).not.toContain("ordersPaused");
    vi.setSystemTime(NOON + 5_000);
    expect(await s.visit()).toContain("ordersPaused");
  });

  it("visitors at the same moment share one drawing", async () => {
    const s = await store();
    await s.visit();
    const was = drawn;
    const pages = await Promise.all(Array.from({ length: 20 }, () => s.visit()));
    expect(drawn).toBe(was + 1);
    expect(new Set(pages).size).toBe(1);
  });

  it("keeps nothing drawn while its store changed, or while a question to the database failed", async () => {
    /* the changed store is tried again at once, a bad moment two seconds later */
    for (const [wait, wrong] of [
      [0, (s: Awaited<ReturnType<typeof store>>) => s.save("seen-products", [])],
      [2_000, () => pool.query(`SELECT 1 FROM no_such_table`).catch(() => null)],
    ] as const) {
      const s = await store();
      await s.visit();
      during = () => wrong(s);
      expect(await s.visit()).toBeNull();
      during = null;
      const was = drawn;
      vi.setSystemTime(NOON + wait);
      expect(await s.visit()).not.toBeNull();
      expect(drawn).toBe(was + 1);
      vi.setSystemTime(NOON);
    }
  });

  it("keeps nothing that isn't the whole store, or that is for one visitor", async () => {
    const pages: (() => void)[] = [
      () => (html = (p, c) => next(`${p}\\"clock\\":${c}`, "", "")),
      () => (html = (p, c) => next(`<div data-sf-skeleton="">${p}\\"clock\\":${c}</div>`)),
      () => (html = (p, c) => next(`<!--$?--><template id="B:0"></template><!--/$-->${p}\\"clock\\":${c}`)),
      () => (html = (p, c) => next(`<!--$!--><template data-dgst="123"></template><!--/$-->${p}\\"clock\\":${c}`)),
      () => (html = (p) => next(p)),
      () => (html = (p, c) => next(`${p}\\"clock\\":${c} \\"clock\\":${c}`)),
      () => ((html = plainHtml), (more = { "set-cookie": "a=b" })),
      () => ((html = plainHtml), (more = { "content-type": "text/plain" })),
    ];
    for (const page of pages) {
      [html, more] = [plainHtml, {}];
      const s = await store();
      page();
      await s.visit();
      const was = drawn;
      expect(await s.visit()).toBeNull();
      expect(drawn).toBe(was + 1);
    }
  });

  it("a page that can't be kept isn't drawn again for keeping, till its store changes or half a minute passed", async () => {
    const s = await store();
    const good = html;
    html = (p) => next(p);
    await s.visit();
    const was = drawn;
    /* those who wait for the drawing that fails go on to their own page */
    expect(await Promise.all([s.visit(), s.visit(), s.visit()])).toEqual([null, null, null]);
    for (const later of [0, 10_000, 29_999]) {
      vi.setSystemTime(NOON + later);
      expect(await s.visit()).toBeNull();
    }
    expect(drawn).toBe(was + 1);
    /* another variant is another page */
    const phone = { ...V, phone: true };
    await s.visit(phone);
    await s.visit(phone);
    expect(drawn).toBe(was + 2);
    html = good;
    await s.save("seen-products", [{ id: 1, name: "قميص", price: 8, quantity: 5 }]);
    expect(await s.visit()).toContain("8");
    expect(drawn).toBe(was + 3);
    vi.setSystemTime(NOON + 30_000);
    await s.visit(phone);
    expect(await s.visit(phone)).not.toBeNull();
  });

  it("a drawing that broke off is tried again two seconds later", async () => {
    const s = await store();
    await s.visit();
    vi.spyOn(console, "error").mockImplementation(() => {});
    during = () => Promise.reject(new Error("too long"));
    expect(await s.visit()).toBeNull();
    during = null;
    const was = drawn;
    expect(await s.visit()).toBeNull();
    expect(drawn).toBe(was);
    vi.setSystemTime(NOON + 2_000);
    expect(await s.visit()).not.toBeNull();
    vi.mocked(console.error).mockRestore();
  });

  it("a product's words that look like the page's time change nothing", async () => {
    const s = await store();
    await s.save("seen-products", [{ id: 1, name: 'x \\"clock\\":1234567890123 "clock":1234567890123', price: 1 }]);
    html = (p, c) => plainHtml(JSON.stringify(p).slice(1, -1), c);
    await s.visit();
    expect(await s.visit()).toContain("1234567890123");
  });

  /* If this fails, a page is drawn from something stateOf doesn't look at: add its rows there, or a change of it would show
     up to half a minute late. */
  it("looks at every table the page is drawn from", async () => {
    const s = await store({ theme: { primary: "#112233" } });
    await CHANGES["his pixel"](s);
    await CHANGES["his analytics"](s);
    const asked: string[] = [];
    const query = pool.query.bind(pool);
    pool.query = ((...a: unknown[]) => (asked.push(String((a[0] as { text?: string })?.text ?? a[0])), (query as (...x: unknown[]) => unknown)(...a))) as never;
    try {
      const tables = (sql: string[]) => new Set(sql.flatMap((q) => [...q.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]{3,})/g)].map((m) => m[1])).filter((t) => t !== "one"));
      await read.publicStore(s.slug);
      await hostOfStore(s.slug);
      const page = tables(asked);
      asked.length = 0;
      await kept.stateOf(s.slug);
      const looked = tables(asked);
      expect(page.size).toBeGreaterThan(8);
      expect([...page].filter((t) => !looked.has(t))).toEqual([]);
    } finally {
      pool.query = query as never;
    }
  });
});
