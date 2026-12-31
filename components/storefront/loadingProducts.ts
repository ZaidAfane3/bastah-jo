import { productCategories } from "../records";
import { money, productId, salePrice, sellableStock, withColourTotals } from "../safeOrder";
import { cleanCategoryList, inCategory } from "./categories";

type Raw = Record<string, unknown>;

/* The most products of one list the loading screen draws: more than any first screens hold, on a wide computer too */
const SHOWN = 48;
/* and of a category nothing lists by name: enough for its picture tile, its few small pictures (Banners.tsx) and the
   "you may also like" row of a product in it (ProductPage) */
const FEW = 5;

/** The products a store's loading screen needs (app/[slug]/page.tsx): what its sections and the address opened (`product`,
    `category`) can draw on the first screens, not the whole catalogue, which is sent again with the store itself. Kept,
    in the store's order: the product opened, every product his design or a page of his names, the first ones of each list
    a section can hold (all, pinned, on sale, each category his design lists or the address opens) and a few of every
    category, so the menus, the picture tiles and the header's links are the ones the store will have. Those that can be
    bought now are counted by themselves, as some sections show them first (ProductCard.tsx buyableFirst). */
export function loadingProducts(store: { design: unknown; template: unknown; pages: unknown[] | null; categories?: unknown[]; products: Raw[] }, open: { product: number | null; category: string | null }): Raw[] {
  if (store.products.length <= SHOWN) return store.products;
  const list = cleanCategoryList(store.categories);
  /* what his design and pages name: a product by its number (a pick: 12, a link: "product:12"), a category in a list's own `categories` */
  const listed = new Set(open.category === null ? [] : [open.category]);
  const words = JSON.stringify([store.design, store.template, store.pages], (k, v: unknown) => {
    if (k === "categories" && Array.isArray(v)) for (const c of v) if (typeof c === "string" && c.trim()) listed.add(c);
    return v;
  });
  const named = new Set((words.match(/(?<![\w.#%-])\d{1,15}(?![\w.%])/g) ?? []).map(Number));
  if (open.product !== null) named.add(open.product);

  const count = new Map<string, number>();
  /* whether this one is among the first `most` of a list */
  const first = (key: string, most: number) => {
    const n = (count.get(key) ?? 0) + 1;
    count.set(key, n);
    return n <= most;
  };
  return store.products.filter((p) => {
    const own = productCategories(p);
    const groups = own.length ? own : [""];
    const price = money(p.price);
    const can = price !== null && sellableStock(withColourTotals(p)) > 0;
    const pictured = Array.isArray(p.images) && !!p.images[0];
    const lists: [string, number][] = [["all", SHOWN]];
    if (p.featured === true) lists.push(["pinned", SHOWN]);
    if (salePrice(price, p.sale) !== null) lists.push(["sale", SHOWN]);
    for (const c of listed) if (inCategory({ category: groups[0], categories: groups }, c, list)) lists.push([`list:${c}`, SHOWN]);
    for (const c of groups) lists.push([`category:${c.toLowerCase()}`, FEW]);
    let keep = named.has(productId(p.id) ?? NaN);
    /* (every list is counted, also for a product another list keeps already) */
    for (const [key, most] of lists) {
      if (first(key, most)) keep = true;
      if (can && first(`${key}|can`, most)) keep = true;
      if (pictured && most === FEW && first(`${key}|picture`, most)) keep = true;
    }
    return keep;
  });
}
