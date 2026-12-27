/* What the categories window warns about before a delete (a rename or a delete itself reaches everything on the server:
   store/categories.test.ts, store/lists.test.ts, store/design.test.ts), and which
   categories may go without it. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanCoupon, type Coupon, type Product } from "./records";
import { CATEGORY_LIST_MAX, categoryRenames, type CategoryItem } from "./storefront/categories";

/* drawn without a browser, the window still sees the list as it is now (React gives the server's empty one) */
vi.mock("react", async (real) => ({ ...(await real<typeof import("react")>()), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));

/* a stand-in for the browser's storage */
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});

const { discountsLosing, listOfRows, listOnlyCategories, oneNameField, ProductCategories, typedCategory } = await import("./ProductCategories");
const { clearSlots, putSlot } = await import("./store/now");
const { PrefsProvider } = await import("./Prefs");

const before: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Women", made: true }, { id: "k", ar: "", en: "Kids", made: true }];

/* his discounts as the page knows them; not known until then */
const discounts = (list: object[]) => putSlot("discounts", { state: "ready", value: list.map((x, i) => cleanCoupon({ id: `d${i}`, kind: "percent", value: 5, code: `CODE${i}`, ...x }) as Coupon) });

beforeEach(() => {
  store.clear();
  clearSlots();
});

describe("listOfRows", () => {
  it("a name saved before the 30-letter box stays whole when something else is saved", () => {
    const long = "Handmade ceramic plates and bowls set"; /* 37 letters */
    const list: CategoryItem[] = [{ id: "l", ar: "", en: long, made: true }, ...before];
    const saved = listOfRows(list.map((c) => (c.id === "k" ? { ...c, en: "Children" } : c)));
    expect(saved[0]).toEqual(list[0]);
    expect([...categoryRenames(list, saved)]).toEqual([["kids", "Children"]]);
  });
  it("a deleted row goes, and what was under it is under none", () => {
    expect(listOfRows([{ id: "a", ar: "", en: "A", gone: true }, { id: "b", ar: "", en: " B ", main: "a" }, { id: "c", ar: "", en: "C", main: "b" }])).toEqual([
      { id: "b", ar: "", en: "B" },
      { id: "c", ar: "", en: "C" },
    ]);
  });
});

describe("discountsLosing (the warning before a delete)", () => {
  it("names each discount on a deleted category, or says nothing", () => {
    discounts([{ name: "Eid", dtype: "prod", applies: "cats", cats: ["Kids"] }, { code: "SAVE10", dtype: "prod", applies: "cats", cats: ["kids "] }, { name: "Other", dtype: "prod", applies: "cats", cats: ["Women"] }]);
    const r = new Map<string, string | null>([["kids", null]]);
    const en = discountsLosing(r, "en");
    expect(en).toContain("Eid");
    expect(en).toContain("SAVE10");
    expect(en).not.toContain("Other");
    expect(discountsLosing(r, "ar")).not.toBe("");
    expect(discountsLosing(new Map([["women", "Ladies"]]), "en")).toBe("");
    discounts([]);
    expect(discountsLosing(r, "en")).toBe("");
  });
});

describe("listOnlyCategories (a category that may go without the window)", () => {
  const typed: CategoryItem = { id: "t", ar: "", en: "Hats" };
  const design = (sections: object[] = []) => putSlot("design", { state: "ready", value: { config: { sections } } as never });
  it("one no discount and no design names, once all of them are known", () => {
    discounts([]);
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set());
    design();
    putSlot("draft", { state: "ready", value: { kept: null, work: null, language: null } });
    putSlot("pages", { state: "ready", value: { list: [], saved: false } as never });
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set());
    putSlot("themes", { state: "ready", value: { owned: [], custom: [], active: "", names: {} } });
    discounts([{ dtype: "prod", applies: "cats", cats: ["Women"] }]);
    /* and the import's draft, whose posts may name it */
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set());
    putSlot("igDraft", { state: "ready", value: [] });
    /* one made on purpose in the window stays */
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set(["t"]));
    discounts([{ dtype: "prod", applies: "cats", cats: ["hats"] }]);
    expect(listOnlyCategories([typed])).toEqual(new Set());
    discounts([]);
    design([{ type: "products", settings: { categories: ["Hats"] } }]);
    expect(listOnlyCategories([typed])).toEqual(new Set());
  });
});

/* a store in one language shows one name box per category; which name it edits is chosen once per row, not from the text
   as he types (r3 PR #47: emptying "Shoes" in an English store switched the box to «أحذية», and "Sneakers" was saved as
   «أحذيةSneakers» with no English name) */
describe("oneNameField", () => {
  it("English store, a category saved in both languages: emptied and retyped, the English name is the one edited", () => {
    const pins = new Map<string, "ar" | "en">();
    const row = { id: "s", ar: "أحذية", en: "Shoes" };
    expect(oneNameField(pins, "en", row)).toBe("en");
    expect(oneNameField(pins, "en", { ...row, en: "" })).toBe("en");
    expect(oneNameField(pins, "en", { ...row, en: "Sneakers" })).toBe("en");
  });
  it("Arabic store: the same the other way round", () => {
    const pins = new Map<string, "ar" | "en">();
    const row = { id: "s", ar: "أحذية", en: "Shoes" };
    expect(oneNameField(pins, "ar", row)).toBe("ar");
    expect(oneNameField(pins, "ar", { ...row, ar: "" })).toBe("ar");
  });
  it("a row with only the other language's name edits that name, also once emptied", () => {
    const pins = new Map<string, "ar" | "en">();
    const row = { id: "k", ar: "أطفال", en: "" };
    expect(oneNameField(pins, "en", row)).toBe("ar");
    expect(oneNameField(pins, "en", { ...row, ar: "" })).toBe("ar");
    expect(oneNameField(pins, "en", { id: "n", ar: "", en: "" })).toBe("en");
  });
});

describe("typedCategory (the «Add» box, and Save with a name still in it)", () => {
  const row = (id: string, ar: string, en: string) => ({ id, ar, en });
  it("nothing typed adds nothing", () => {
    expect(typedCategory("", [])).toBeNull();
    expect(typedCategory("   ", [])).toBeNull();
  });
  it("a new name makes its row, in its own language", () => {
    expect(typedCategory(" Shoes ", [row("w", "نسائي", "Women")])).toMatchObject({ ar: "", en: "Shoes", made: true });
    expect(typedCategory("أحذية", [])).toMatchObject({ ar: "أحذية", en: "" });
  });
  it("a name the list has, in either language and any case, is said", () => {
    expect(typedCategory("women", [row("w", "نسائي", "Women")])).toBe("twice");
    expect(typedCategory("نسائي", [row("w", "نسائي", "Women")])).toBe("twice");
  });
  it("no room is said", () => {
    expect(typedCategory("One more", Array.from({ length: CATEGORY_LIST_MAX }, (_, i) => row(`c${i}`, "", `C${i}`)))).toBe("full");
  });
});

/* each category closes to one line (owner, 27 Dec 2026): a view only, remembered on this device */
describe("a closed category", () => {
  const list = (all: CategoryItem[]) => putSlot("categories", { state: "ready", value: all, shown: all });
  const products = [{ id: 1, name: "Shirt", categories: ["Shirts"] }] as unknown as Product[];
  const draw = (lang: "ar" | "en" = "en", languages: "both" | "en" | "ar" = "both") =>
    renderToStaticMarkup(createElement(PrefsProvider, null, createElement(ProductCategories, { lang, languages, products, onClose: () => {}, onSave: () => {}, state: "idle" })));
  const close = (...ids: string[]) => store.set("bastah-category-folds:", JSON.stringify(ids));
  const isOpen = (html: string, id: string) => {
    const open = html.includes(`aria-expanded="true" aria-controls="pp-cat-${id}"`);
    /* what the arrow says is what shows, and a closed one's boxes stay in the page */
    expect(html.includes(`<div id="pp-cat-${id}" hidden=""`)).toBe(!open);
    return open;
  };
  beforeEach(() => list([{ id: "m", ar: "رجالي", en: "Men", made: true }, { id: "s", ar: "", en: "Shirts", main: "m" }]));

  it("all are open at first; the ones he closed come back closed, saying what is under them", () => {
    expect([isOpen(draw(), "m"), isOpen(draw(), "s")]).toEqual([true, true]);
    expect(draw()).toContain("Close all");
    close("m");
    expect([isOpen(draw(), "m"), isOpen(draw(), "s")]).toEqual([false, true]);
    expect(draw()).toContain("1 category under it");
    expect(draw()).toContain('value="رجالي"');
    close("m", "s");
    expect(draw()).toContain("Under <bdi>Men</bdi>");
    expect(draw()).toContain("Open all");
    expect(draw("ar")).toContain("فتح الكل");
  });
  it("one with a mistake is open even when he had closed it", () => {
    list([{ id: "a", ar: "", en: "Hats" }, { id: "b", ar: "", en: "hats" }, { id: "c", ar: "", en: "Bags" }]);
    close("a", "b", "c");
    expect(["a", "b", "c"].map((id) => isOpen(draw(), id))).toEqual([true, true, false]);
  });
  it("a store in one language: it is called by the name in its box, whatever the dashboard's language", () => {
    const titles = (html: string) => [...html.matchAll(/<b [^>]*><bdi>(.*?)<\/bdi>/g)].map((m) => m[1]);
    list([{ id: "m", ar: "رجالي", en: "Men", made: true }, { id: "s", ar: "قمصان", en: "Shirts", main: "m" }, { id: "o", ar: "أخرى", en: "", made: true }]);
    close("s");
    expect(titles(draw("ar", "en"))).toEqual(["Men", "Shirts", "أخرى"]);
    expect(draw("ar", "en")).toContain("تحت <bdi>Men</bdi>");
    expect(draw("ar", "en")).toContain('<option value="m" selected="">Men</option>');
    expect(titles(draw("en", "ar"))).toEqual(["رجالي", "قمصان", "أخرى"]);
    expect(titles(draw("ar"))).toEqual(["رجالي", "قمصان", "أخرى"]);
  });
  it("a broken note on this device closes nothing", () => {
    store.set("bastah-category-folds:", "{oops");
    expect(draw()).not.toContain('aria-expanded="false"');
  });
});
