/* A long list (a category, the search results) opened inside the store draws its first products at once and the rest by
   themselves; what the server sends has every product. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultConfig, type SectionConfig } from "./config";
import { cardsTo, FIRST_CARDS, useFill } from "./fillList";
import { CategoryPage, renderSection, SearchResults, type Ctx } from "./sections";
import type { StoreProduct } from "./useStoreData";

/* `useFill` alone, with React's hooks played by hand (there is no browser here): `hooks.on` only while a test plays */
const hooks = vi.hoisted(() => ({ on: false, sent: false, state: undefined as unknown, effect: undefined as undefined | (() => unknown), deps: [] as unknown[] }));
vi.mock("react", async (real) => {
  const r = await real<typeof import("react")>();
  return {
    ...r,
    startTransition: (f: () => void) => (hooks.on ? f() : r.startTransition(f)),
    useSyncExternalStore: (...a: Parameters<typeof r.useSyncExternalStore>) => (hooks.on ? hooks.sent : r.useSyncExternalStore(...a)),
    useState: (first: unknown) => {
      if (!hooks.on) return r.useState(first);
      hooks.state ??= (first as () => unknown)();
      return [hooks.state, (v: unknown) => void (hooks.state = typeof v === "function" ? v(hooks.state) : v)];
    },
    useEffect: (f: () => void, deps?: unknown[]) => (hooks.on ? void (hooks.effect = f) : r.useEffect(f, deps)),
  };
});

describe("the products after the first ones", () => {
  let idle: (() => void)[] = [];
  beforeEach(() => {
    Object.assign(hooks, { on: true, sent: false, state: undefined });
    idle = [];
    vi.stubGlobal("window", { location: { href: "https://x.test/s?category=Bags" }, scrollY: 0, innerHeight: 800, history: { state: { sfY: 0 } }, requestIdleCallback: (f: () => void) => idle.push(f), cancelIdleCallback: () => {} });
  });
  afterEach(() => {
    hooks.on = false;
    vi.unstubAllGlobals();
  });
  /* one drawing, then what it leaves for later */
  const draw = (total: number, of = "a", gradual = true) => {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- its hooks are the ones above, played by hand
    const n = Math.min(total, useFill(total, of, 2, gradual));
    hooks.effect?.();
    return n;
  };
  const later = () => idle.splice(0).forEach((f) => f());

  it("follow by themselves all of them, then nothing more is asked for", () => {
    expect(draw(1400)).toBe(48);
    later();
    expect(draw(1400)).toBe(1400);
    expect(idle).toEqual([]);
  });
  it("without requestIdleCallback (Safari) too", () => {
    vi.useFakeTimers();
    Object.assign(window, { requestIdleCallback: undefined });
    draw(100);
    vi.runAllTimers();
    expect(draw(100)).toBe(100);
    vi.useRealTimers();
  });
  it("another filter or sorting starts again, never shorter than where he is on the page", () => {
    hooks.state = { of: "a", n: 1400 };
    expect(draw(1400, "b")).toBe(48);
    Object.assign(window, { scrollY: 12000 });
    expect(draw(1400, "c")).toBe(272);
  });
  it("Back to a place far down the list draws enough to reach it at once", () => {
    Object.assign(window.history, { state: { sfY: 12000 } });
    expect(draw(1400)).toBe(272);
  });
  it("what the server sent, and the designer: every one at once", () => {
    hooks.sent = true;
    expect(draw(1400)).toBe(1400);
    Object.assign(hooks, { sent: false, state: undefined });
    expect(draw(1400, "a", false)).toBe(1400);
  });
  it("a list the browser loaded from its own address (a link, a reload) is whole even when drawn again; one opened after it is not", async () => {
    for (const [loaded, now, n] of [
      ["/s?category=Bags", "/s?category=Bags", 1400],
      ["/s?lang=en&q=bag", "/s?lang=en&q=bag", 1400],
      ["/s?category=Bags", "/s?category=Hats", 48],
      ["/s", "/s?category=Bags", 48],
      /* the results of a search show a moment before their address does */
      ["/s", "/s", 48],
    ] as const) {
      vi.resetModules();
      Object.assign(window, { location: { href: loaded } });
      const { useFill: fresh } = await import("./fillList");
      Object.assign(window, { location: { href: now } });
      hooks.state = undefined;
      expect(fresh(1400, "a", 2, true)).toBe(n === 1400 ? Infinity : n);
    }
  });
  it("the cards for a place always reach past the screen there, however low they are", () => {
    for (const cols of [1, 2, 3, 4, 5, 6]) for (const y of [1, 900, 5000, 40000]) for (const card of [100, 180, 420]) expect((cardsTo(y, 800, cols) / cols) * card).toBeGreaterThanOrEqual(y + 800);
    expect([cardsTo(0, 800, 2), cardsTo(5000, 800, undefined as unknown as number)]).toEqual([FIRST_CARDS, 66]);
  });
});

describe("the page the server sends", () => {
  const many = Array.from({ length: 130 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}`, category: "Bags", price: i + 1, sale: null, quantity: 1, images: [], sizes: [], colours: [], description: "", notes: [] }) as unknown as StoreProduct);
  const ctx = (over: Partial<Ctx> = {}) => ({ lang: "en", compact: false, data: { products: many, categories: ["Bags"], pages: [], catList: [] }, config: defaultConfig, shop: "products", interactive: true, qty: {}, setQty: () => {}, openProduct: () => {}, openCategory: () => {}, sells: {}, hrefs: { product: (id: number) => `/s?p=${id}`, category: (c: string) => `/s?category=${c}` }, ...over }) as unknown as Ctx;
  const all = { id: "products", type: "products", visible: true, settings: { title: { en: "All", ar: "الكل" }, columns: 4, showFilters: true } } as SectionConfig;
  const pages = (c: Ctx) => [<CategoryPage key="c" name="Bags" items={many} ctx={c} onBack={() => {}} />, <SearchResults key="s" query="item" items={many} ctx={c} onClear={() => {}} />, renderSection(all, c)].map((x) => renderToStaticMarkup(<>{x}</>));
  const links = (html: string) => new Set(html.match(/\/s\?p=\d+/g)).size;
  it("links to every product in a category, a search and a home list of all of them, with nothing to press", () => {
    for (const html of pages(ctx())) {
      expect(links(html)).toBe(130);
      expect(html).not.toContain("Show more");
    }
  });
});
