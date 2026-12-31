/* The store's loading screen is sent only the products it can draw (loadingProducts): in every theme it must look exactly as
   it did with the whole catalogue, or the page would jump when the store takes its place */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, describe, vi } from "vitest";
import { PublicStore } from "@/app/[slug]/PublicStore";
import { PrefsProvider } from "../Prefs";
import type { PublicStoreOpen } from "../publicStore";
import { themes } from "../themes";
import type { SectionConfig, StorefrontConfig } from "./config";
import { loadingProducts } from "./loadingProducts";

vi.mock("next/navigation", async () => ({ ServerInsertedHTMLContext: (await vi.importActual<typeof import("react")>("react")).createContext(null), useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/s", useSearchParams: () => new URLSearchParams() }));

const CATS = ["عطور", "ملابس", "Bags", "أحذية", "Home", "هدايا", "Toys"];
/* the first 60 can't be bought, pinned and discounted ones come late, the last category only at the very end */
const products = Array.from({ length: 700 }, (_, i): Record<string, unknown> => ({
  id: i + 1,
  name: `منتج رقم ${"كلمة ".repeat(i % 5)}`,
  ...(i > 690 ? { category: "Toys" } : i % 11 ? { categories: i % 7 ? [CATS[i % 5]] : [CATS[i % 5], "هدايا"] } : {}),
  price: 5 + (i % 40),
  ...(i > 200 && i % 3 === 0 ? { sale: 4 } : {}),
  ...(i > 300 && i % 4 === 0 ? { featured: true } : {}),
  quantity: i < 60 || i % 9 === 0 ? 0 : 10,
  images: i % 6 ? [`/api/pictures/${i}`] : [],
}));
const store = (design: StorefrontConfig): PublicStoreOpen => ({
  status: "open",
  setup: { name: "متجر", description: "", color: "#ae72ff", slug: "s", logo: "", phone: "", whatsapp: "", pickup: true, shipping: null } as PublicStoreOpen["setup"],
  design,
  template: null,
  products,
  categories: [{ id: "c1", ar: "حقائب", en: "Bags" }],
  pages: [],
  freeDelivery: { on: false, min: 0 },
});
type View = { product: number | null; page: number | null; cat: string | null };
const drawn = (s: PublicStoreOpen, view: View, phone: boolean) =>
  renderToStaticMarkup(<PrefsProvider><PublicStore store={s} view={view} phone={phone} lang="ar" skeleton /></PrefsProvider>);
/* the numbers of a count ("120 products") are drawn as a block, never read; a picture is held back, only its place shows; a
   sample's items get a new key at each drawing */
const looks = (html: string) => html.replace(/data-item="[^"]*"/g, "").replace(/<img[^>]*>/g, "<img>").replace(/\d+/g, "0");
const trimmed = (s: PublicStoreOpen, view: View): PublicStoreOpen => ({ ...s, products: loadingProducts(s, { product: view.product, category: view.cat }) });
const HOME: View = { product: null, page: null, cat: null };

/* a list with no end is drawn only as far as the first screens go */
const ended = (c: StorefrontConfig): StorefrontConfig => ({ ...c, sections: c.sections.map((x: SectionConfig) => (x.type === "products" ? { ...x, settings: { ...x.settings, limit: Math.min(x.settings.limit || 48, 48) } } : x)) });
const all = themes.map((t) => [t.id, ended(t.build("ar", { samples: false }))] as const);

describe("the loading screen with only the products it draws", () => {
  it("covers the themes", () => expect(all.length).toBeGreaterThan(5));
  it.each(all)("looks the same: %s", (_, config) => {
    const s = store(config);
    expect(trimmed(s, HOME).products.length).toBeLessThan(330);
    for (const [view, phone] of [[HOME, true], [HOME, false], [{ ...HOME, product: 677 }, true]] as const) expect(looks(drawn(trimmed(s, view), view, phone))).toBe(looks(drawn(s, view, phone)));
  });
  /* the category page draws every product of the category; the first screens hold far fewer than 48 */
  it.each(["عطور", "هدايا", "Toys", "حقائب", "أخرى"])("a category's page starts the same: %s", (cat) => {
    const s = store(all[0][1]);
    const view = { ...HOME, cat };
    const start = (html: string) => looks(html).split("<article").slice(1, 25);
    const [a, b] = [start(drawn(trimmed(s, view), view, true)), start(drawn(s, view, true))];
    expect(a.length).toBeGreaterThan(6);
    expect(a).toEqual(b);
  });
});

describe("the products kept for the loading screen", () => {
  const ids = (x: Partial<PublicStoreOpen>, open: { product: number | null; category: string | null } = { product: null, category: null }) => loadingProducts({ ...store(all[0][1]), design: null, ...x }, open).map((p) => p.id as number);
  it("keeps the store's order, and a small store whole", () => {
    expect(ids({})).toEqual([...ids({})].sort((a, b) => a - b));
    expect(ids({ products: products.slice(0, 48) })).toHaveLength(48);
  });
  it("keeps what the address opens and what a design or a page names", () => {
    const at = [601, 602, 603];
    expect(ids({}).filter((n) => at.includes(n))).toEqual([]);
    expect(ids({ design: { sections: [{ settings: { productIds: [601] } }] }, pages: [{ sections: [{ settings: { items: [{ link: "product:602" }] } }] }] }, { product: 603, category: null }).filter((n) => at.includes(n))).toEqual(at);
  });
  it("keeps a full list of a category the design lists, in either of its names", () => {
    const bags = (x: number[]) => x.filter((n) => products[n - 1].categories && (products[n - 1].categories as string[])[0] === "Bags").length;
    const plain = bags(ids({}));
    expect(bags(ids({ design: { sections: [{ settings: { source: "categories", categories: ["حقائب"] } }] } }))).toBeGreaterThan(plain + 10);
    expect(bags(ids({}, { product: null, category: "حقائب" }))).toBeGreaterThan(plain + 10);
  });
  it("keeps some of every category, so no menu entry or picture tile goes missing", () => {
    expect(ids({}).some((n) => products[n - 1].category === "Toys")).toBe(true);
  });
});
