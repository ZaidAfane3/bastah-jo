/* A long list (a category, the search results, a home list set to "All") draws its first products only, says how many
   there are, and leads to the rest: a real link for search engines, the whole list at ?show=all. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultConfig, type SectionConfig } from "./config";
import { CategoryPage, renderSection, SearchResults, type Ctx } from "./sections";
import { FIRST_CARDS, moreAtStart, moreOf, wholeRows } from "./ShowMore";
import type { StoreProduct } from "./useStoreData";

const product = (i: number) => ({ id: i, name: `Item ${i}`, category: "Bags", price: i, sale: null, qty: i % 2 ? 1 : 0, images: [], sizes: [], colours: [], description: "", notes: [], tags: [] }) as unknown as StoreProduct;
const many = (n: number) => Array.from({ length: n }, (_, i) => product(i + 1));
const ctx = (over: Partial<Ctx> = {}, n = 130) =>
  ({ lang: "en", compact: false, data: { products: many(n), categories: ["Bags"], pages: [], catList: [] }, config: defaultConfig, shop: "products", interactive: true, qty: {}, setQty: () => {}, openProduct: () => {}, openCategory: () => {}, sells: {}, hrefs: { product: (id: number) => `/s?p=${id}`, category: (c: string) => `/s?category=${c}`, all: (c: string | null) => (c ? `/s?category=${c}&show=all` : "/s?show=all") }, ...over }) as unknown as Ctx;
const cards = (html: string) => html.match(/<article/g)?.length ?? 0;
const list = (settings: object, id = "products") => ({ id, type: "products", visible: true, settings: { title: { en: "All", ar: "الكل" }, columns: 4, showFilters: true, ...settings } }) as SectionConfig;
const draw = (x: React.ReactNode) => renderToStaticMarkup(<>{x}</>);
const category = (c: Ctx, props: object = {}) => draw(<CategoryPage name="Bags" items={c.data.products} ctx={c} onBack={() => {}} {...props} />);

describe("a long list of products", () => {
  it("a category: the first ones, the count of all, and a link to all of them, in both languages", () => {
    const html = category(ctx());
    expect(cards(html)).toBe(FIRST_CARDS);
    expect(html).toContain("130 products");
    expect(html).toContain(`${FIRST_CARDS} of 130 products`);
    expect(html).toContain('href="/s?category=Bags&amp;show=all"');
    expect(category(ctx({ lang: "ar" }))).toContain("عرض المزيد");
  });
  it("whole rows: five in a row draw 50, never a gap above the button", () => {
    expect([2, 3, 4, 5, 6].map((c) => wholeRows(FIRST_CARDS, c))).toEqual([48, 48, 48, 50, 48]);
    expect([wholeRows(48, 1), wholeRows(48, undefined as unknown as number)]).toEqual([48, 48]);
    expect(cards(category(ctx(), { perRow: { columns: 5, phone: 2 }, tools: { filters: false } }))).toBe(50);
  });
  it("a short category is drawn whole, with no button", () => {
    const html = category(ctx({}, FIRST_CARDS));
    expect(cards(html)).toBe(FIRST_CARDS);
    expect(html).not.toContain("data-sf-more");
  });
  it("?show=all draws every product of the category or the home list it names, and of no other", () => {
    expect(cards(category(ctx({ whole: "Bags" })))).toBe(130);
    expect(cards(category(ctx({ whole: "" })))).toBe(FIRST_CARDS);
    expect(cards(draw(renderSection(list({ limit: 8 }), ctx({ whole: "" }))))).toBe(130);
    expect(cards(draw(renderSection(list({ limit: 8 }), ctx({ whole: "Bags" }))))).toBe(8);
  });
  it("the search results: the first ones and a button (their address is drawn in the browser only)", () => {
    const c = ctx();
    const html = draw(<SearchResults query="item" items={c.data.products} ctx={c} onClear={() => {}} />);
    expect(cards(html)).toBe(FIRST_CARDS);
    expect(html).toMatch(/<button[^>]*>Show more/);
  });
  it('a home list set to "All", the main one or not: the first ones, then the rest; a number of his own stays', () => {
    for (const id of ["products", "other"]) {
      const html = draw(renderSection(list({ limit: 0 }, id), ctx()));
      expect(cards(html)).toBe(FIRST_CARDS);
      expect(html).toContain('href="/s?show=all"');
    }
    expect(draw(renderSection(list({ limit: 8 }), ctx()))).toContain("8 of 130 products");
    expect(draw(renderSection(list({ limit: 8 }, "other"), ctx()))).not.toContain("data-sf-more");
  });
  it("a filter or the sorting starts again at the first ones; a search he comes back to is as long as he left it", () => {
    const more = { page: "q:shirt", of: "none", n: 96 };
    expect(moreOf(more, "q:shirt", "none", more)).toBe(more);
    expect(moreOf(more, "q:shirt", "priceUp", more).n).toBe(0);
    expect(moreOf(more, "q:shoe", "none").n).toBe(0);
    const shoe = { page: "q:shoe", of: "none", n: 0 };
    expect(moreOf(shoe, "q:shirt", "none", more)).toBe(more);
    expect(moreOf(shoe, "q:shirt", "priceUp", more).n).toBe(0);
  });
  it("opens as long as it was left; the whole list stays whole after its loading screen kept the first ones", () => {
    const loading = { page: "cat:en:Bags", of: "none", n: 0 };
    expect(moreAtStart(true, "cat:en:Bags", "none", loading).n).toBe(Infinity);
    expect(moreAtStart(true, "cat:en:Bags", "none").n).toBe(Infinity);
    expect(moreAtStart(false, "cat:en:Bags", "none", { ...loading, n: 96 }).n).toBe(96);
    expect(moreAtStart(false, "cat:en:Bags", "none").n).toBe(0);
  });
  it("in the designer: no link that would leave it", () => {
    expect(category(ctx({ design: {} as Ctx["design"] }))).not.toContain("show=all");
  });
});
