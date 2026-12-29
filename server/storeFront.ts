import { isObj } from "@/components/isObj";
import { inBin } from "@/components/safeOrder";

/* The little shop front of a store in Diwan's list of stores (components/diwan/StoreFront.tsx; owner, 29 Dec 2026): its
   main colour, its cover's picture and the first pictures of its products, kept on the shops row (server/shops.ts syncShop)
   so the list needs no store's saved data and no request per store. Only the addresses of pictures any visitor of the store
   can open: never a product's name, price or number, and nothing of a hidden product or one in the bin. */
export type StoreFront = { color: string; cover: string; items: string[] };

/* a picture kept by Bastah (/media/<id>) or one of Bastah's own; picture data and other sites' addresses are left out */
const ADDRESS = /^\/(media\/[A-Za-z0-9_-]{24}|[a-z0-9][a-z0-9/_-]*(\.[a-z0-9_-]+)*\.(jpe?g|png|webp|gif))$/i;
const address = (v: unknown): string => (typeof v === "string" && v.length <= 200 && ADDRESS.test(v.trim()) ? v.trim() : "");
const color = (v: unknown): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : "");
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObj) : []);

/* the first picture of the store's cover, when it shows one */
function coverOf(design: unknown): string {
  const hero = list(isObj(design) ? design.sections : null).find((s) => s.type === "hero" && s.visible !== false);
  const s = hero && isObj(hero.settings) ? hero.settings : null;
  if (!s) return "";
  return list(s.backgrounds).filter((b) => b.kind === "image").map((b) => address(b.image)).find(Boolean) || address(s.photo);
}

/** `design`: seen-storefront, `products`: seen-products, `setupColor`: the colour picked in the setup */
export function storeFrontOf(design: unknown, products: unknown, setupColor: string): StoreFront {
  const theme = isObj(design) && isObj(design.theme) ? design.theme : null;
  const items: string[] = [];
  for (const p of list(products)) {
    if (items.length === 3) break;
    if (inBin(p) || p.hidden) continue;
    const pic = [...(Array.isArray(p.images) ? p.images : []), ...list(p.colours).flatMap((c) => (Array.isArray(c.images) ? c.images : []))].map(address).find(Boolean);
    if (pic) items.push(pic);
  }
  return { color: color(theme?.primary) || color(setupColor), cover: coverOf(design), items };
}
