import type { Lang } from "../content";
import { countNum, arProducts } from "../arCount";
import { foldText, searchWords } from "../foldText";
import { categoriesOf, categorySearchNames, type CategoryItem } from "./categories";
import type { StoreProduct } from "./useStoreData";

/* The store's search: what a customer types is compared with each product's name, its categories, and the words the
   merchant wrote about it (description, notes line, brand), all folded the same way, so case, accents, Arabic hamza
   forms, taa marbuta, alef maqsura, tashkeel and tatweel never stop a match. Every word typed must be found. */

export { foldText, searchWords };

type Entry = { p: StoreProduct; name: string; cats: string; catList: string[]; rest: string };

/** The products folded once, so each key typed only compares (rebuilt when the products change).
    `list`: his categories list, so a category is found by either of its names */
export function searchIndex(products: StoreProduct[], list: CategoryItem[] = []): Entry[] {
  /* many products share their categories: each set of them is looked up and folded once */
  const folded = new Map<string, Pick<Entry, "cats" | "catList">>();
  const catsOf = (p: StoreProduct) => {
    const own = categoriesOf(p);
    const key = JSON.stringify(own);
    let had = folded.get(key);
    if (!had) {
      const names = categorySearchNames(own, list);
      folded.set(key, (had = { cats: foldText(names.join(" ")), catList: names.map(foldText) }));
    }
    return had;
  };
  return products.map((p) => ({
    p,
    /* and its name in the store's other language: found by either, whichever is shown */
    name: foldText(Array.from(new Set([p.name, p.mainName, p.nameAr, p.nameEn].filter(Boolean))).join(" ")),
    ...catsOf(p),
    rest: foldText([p.description, p.notes, p.brand].filter(Boolean).join(" ")),
  }));
}

/** searchIndex, made only when it is first asked for: most visits never search, and the server never types */
export function lazySearchIndex(products: StoreProduct[], list: CategoryItem[] = []): () => Entry[] {
  let made: Entry[] | null = null;
  return () => (made ??= searchIndex(products, list));
}

/** The products that match every word: the products of a category named exactly so first (a category of the sidebar
    is searched by its name), then the ones whose name has them all, then name and category, then the rest, each in the
    store's order */
export function searchProducts(index: Entry[], query: string): StoreProduct[] {
  const words = searchWords(query);
  if (!words.length) return [];
  const whole = foldText(query);
  const found: { p: StoreProduct; rank: number; at: number }[] = [];
  index.forEach((e, at) => {
    const all = `${e.name} ${e.cats} ${e.rest}`;
    if (!words.every((w) => all.includes(w))) return;
    const rank = e.catList.includes(whole) ? -1 : words.every((w) => e.name.includes(w)) ? 0 : words.every((w) => e.name.includes(w) || e.cats.includes(w)) ? 1 : 2;
    found.push({ p: e.p, rank, at });
  });
  return found.sort((a, b) => a.rank - b.rank || a.at - b.at).map((x) => x.p);
}

/** "3 products" / "3 منتجات", with the Arabic forms of the number (one, two, 3 to 10, 11 to 99, and 100 and up) */
export function productCount(n: number, lang: Lang): string {
  if (lang === "en") return n === 1 ? "1 product" : `${countNum(n)} products`;
  if (n === 0) return "لا منتجات";
  return arProducts(n);
}

/** The words of the results view, with the search set apart so it reads the right way in either language */
export const searchCopy = {
  en: {
    results: (q: string) => `Results for “⁨${q}⁩”`,
    none: (q: string) => `No products match “⁨${q}⁩”.`,
    clear: "Clear search",
    /* the list under the box while typing (decision #25) */
    suggest: "Suggestions",
    all: (n: number) => `See all results (${n})`,
  },
  ar: {
    results: (q: string) => `نتائج البحث عن «⁨${q}⁩»`,
    none: (q: string) => `لا توجد منتجات تطابق «⁨${q}⁩».`,
    clear: "مسح البحث",
    suggest: "اقتراحات",
    all: (n: number) => `عرض كل النتائج (${n})`,
  },
};

/** The longest search kept (in the box's address too) */
export const SEARCH_MAX = 100;
