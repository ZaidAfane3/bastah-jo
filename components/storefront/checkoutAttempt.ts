/* The public store's checkout, remembered in this tab while an order is not known to be in (Cart.tsx CartPanel): so one
   press never becomes two orders, and a reload never brings back details he has changed since. */

import { dropKeys } from "./dropKeys";
import { pageLocal, pageTab } from "../pageStorage";
import { jordanMobile } from "../phone";
import { forgetCartKeys } from "./visitorCart";

/** The basket's checkout and «اشترِ الآن» / "Buy it now" each keep their own: one never answers for the other */
export type Checkout = "basket" | "quick";

/** What he chose and wrote for this order only (his name, mobile, city… are kept by keepDetails) */
export type CheckoutNow = { note: string; deliveryNote: string; fulfil: string; pay: string; speed: string };
const NOW_KEYS = ["note", "deliveryNote", "fulfil", "pay", "speed"] as const;

/** The key of an order as it was sent. `of`: what a "Buy it now" is of (its product, size and colour), as one of another
    product is another purchase; "" for the basket, which is one checkout however it changes. `who`: whose it is
    (whoOf). `at`: when he last pressed Place with it. `told`: a page was told the order is in, but he has not seen its
    thank-you yet: its number and how many pieces it holds (`left`: nor has the page emptied his basket of it yet). */
export type SentKey = { key: string; of: string; who?: string; at?: number; told?: { no: number; pieces: number; left?: boolean } };
/** An order on its way: `fp` is the order as sent (JSON) */
export type Attempt = SentKey & { fp: string };
/** `key` and `fp`: the order on its way; both "" once the server refused it. `prev`: the sends before it that got no
    answer. `now`: his choices as they are now, not as sent. */
export type KeptAttempt = Attempt & { prev: SentKey[]; now: Partial<CheckoutNow> };

const ATTEMPTS = "bastah-checkout";
/** Where a customer's details are kept for a store, in this browser (Cart.tsx keepDetails), before the store's link */
export const DETAILS = "bastah-details:";
/* an order sent this long ago is not brought back (a tab the browser opened again days later) */
const KEEP_MS = 86_400_000;
/** Only one sent this lately opens the cart by itself: later it may be somebody else at the same computer */
const OPENS_MS = 15 * 60_000;
export const opensItself = (k: SentKey): boolean => k.at !== undefined && Date.now() - k.at < OPENS_MS;

type Customer = Record<"name" | "phone" | "email" | "city" | "address", string>;
/* (cyrb53: a short mark to compare by, not a secret) */
function markOf(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** A mark of who an order is for, to tell the same customer again after a reload: his five details and the order's own
    random key together, so it is another mark on each order. Somebody at this tab who already has the other four could
    still try every mobile against it, so it is never sent nor kept outside the tab, and goes with the key. */
export const whoOf = (c: Customer, key: string): string =>
  markOf(JSON.stringify([key, ...[c.name, jordanMobile(c.phone) || c.phone, c.email, c.city, c.address].map((v) => v.trim().replace(/\s+/g, " ").toLowerCase())]));

/** Whether what he places now is an order known to be in, whose thank-you he missed: the very same "Buy it now" by the same
    customer. Another quantity is a new choice, and the basket was emptied of its order, so what is in it now is another
    one (not emptied yet, `left`: the page went that moment, and it still holds that order). Such an order is asked for by its own key, which only reads it: it never goes among the `previous`, whose order
    the server writes the new details on (server/storeOrders.ts putRight). */
export const isAgain = (k: SentKey, which: Checkout, pieces: number, c: Customer): boolean =>
  !!k.told && (which === "quick" || !!k.told.left) && k.told.pieces === pieces && k.who === whoOf(c, k.key);

const attemptStore = (slug: string, which: Checkout) => `${ATTEMPTS}${which === "quick" ? "-quick" : ""}:${slug.trim().toLowerCase()}`;
const ATTEMPT_KEY = /^[A-Za-z0-9-]{16,64}$/;
/* (one kept before 24 Dec 2026 is a key alone, with no word on what it was of) */
const sentKey = (k: unknown): SentKey | null => {
  const v = typeof k === "string" ? { key: k } : (k as Partial<SentKey> | null);
  if (!v || !ATTEMPT_KEY.test(String(v.key)) || (v.of !== undefined && typeof v.of !== "string")) return null;
  const at = typeof v.at === "number" ? v.at : undefined;
  if (at !== undefined && Date.now() - at > KEEP_MS) return null;
  const { no, pieces, left } = v.told ?? {};
  return { key: String(v.key), of: v.of ?? "", ...(typeof v.who === "string" ? { who: v.who } : {}), ...(at === undefined ? {} : { at }), ...(typeof no === "number" && typeof pieces === "number" ? { told: { no, pieces, ...(left === true ? { left } : {}) } } : {}) };
};
/* the ones known to be in are written apart: a page from before they were kept would take them for unanswered */
const parted = (keys: readonly SentKey[]) => ({ prev: keys.filter((k) => !k.told), ...(keys.some((k) => k.told) ? { told: keys.filter((k) => k.told) } : {}) });

export function keptAttempt(slug: string, which: Checkout): KeptAttempt | null {
  try {
    const v = JSON.parse(pageTab.getItem(attemptStore(slug, which)) ?? "null") as { key?: unknown; of?: unknown; fp?: unknown; prev?: unknown; now?: unknown; told?: unknown } | null;
    if (!v || typeof v !== "object") return null;
    const keys = (x: unknown) => (Array.isArray(x) ? x.flatMap((k) => sentKey(k) ?? []).slice(-5) : []);
    const prev = [...keys(v.told), ...keys(v.prev)];
    const n = v.now && typeof v.now === "object" ? (v.now as Record<string, unknown>) : {};
    const now: Partial<CheckoutNow> = {};
    for (const k of NOW_KEYS) if (typeof n[k] === "string") now[k] = (n[k] as string).slice(0, 1000);
    const { fp } = v;
    const last = sentKey(v);
    return last && typeof fp === "string" ? { ...last, fp, prev, now } : prev.length || Object.keys(now).length ? { key: "", of: "", fp: "", prev, now } : null;
  } catch {
    return null;
  }
}

/** Kept as an order is sent; null: an order is in, nothing is left to remember but its key until he saw its thank-you,
    and the sends of another "Buy it now" */
export function keepAttempt(slug: string, which: Checkout, v: Attempt | null, prev: SentKey[] = []) {
  if (!slug) return;
  try {
    if (v) pageTab.setItem(attemptStore(slug, which), JSON.stringify({ ...v, ...parted(prev.filter((k) => k.key !== v.key)), now: keptAttempt(slug, which)?.now }));
    else if (prev.length) pageTab.setItem(attemptStore(slug, which), JSON.stringify(parted(prev)));
    else pageTab.removeItem(attemptStore(slug, which));
  } catch {
    /* storage turned off: the key still holds until the page is left */
  }
}

/** The server refused the order (it is not in): the order as it was sent is forgotten, the keys that got no answer and
    his choices stay */
export function attemptRefused(slug: string, which: Checkout, prev: SentKey[]) {
  if (!slug) return;
  try {
    const now = keptAttempt(slug, which)?.now ?? {};
    if (prev.length || Object.keys(now).length) pageTab.setItem(attemptStore(slug, which), JSON.stringify({ ...parted(prev), now }));
    else pageTab.removeItem(attemptStore(slug, which));
  } catch {
    /* storage turned off: nothing was kept */
  }
}

/** His choices as he changes them, from the first press of Place until an order is in (nothing kept before it, nor beside
    the key of one that is in: keepAttempt null) */
export function keepNow(slug: string, which: Checkout, now: CheckoutNow) {
  try {
    const v = JSON.parse(pageTab.getItem(attemptStore(slug, which)) ?? "null") as object | null;
    if (v && typeof v === "object" && ("key" in v || "now" in v)) pageTab.setItem(attemptStore(slug, which), JSON.stringify({ ...v, now }));
  } catch {
    /* storage turned off */
  }
}

/* the checkouts open on the page: they hold the details too, and would keep them again */
const open = new Set<() => void>();
/** `f` runs when the shopper's details are forgotten; gives the function that stops it */
export function onForgotten(f: () => void): () => void {
  open.add(f);
  return () => void open.delete(f);
}
/* what opens the store's cart (StorefrontTheme.tsx) */
const opens = new Set<() => void>();
/** `f` runs when an order he left the page with is in and its thank-you waits in the closed cart; gives the function that
    stops it */
export function onThanks(f: () => void): () => void {
  opens.add(f);
  return () => void opens.delete(f);
}
export const showThanks = (): void => opens.forEach((f) => f());
/** The shopper signed out or deleted his account (ShopperAccount.tsx): what he typed at any store's checkout in this
    browser goes, so the next person on a shared phone or computer doesn't find it filled in. A customer who never signed
    in keeps his. */
export function forgetCheckouts(): void {
  dropKeys(pageLocal, DETAILS);
  dropKeys(pageTab, ATTEMPTS);
  forgetCartKeys();
  open.forEach((f) => f());
}

/** What to tell him when a choice of his can't be had now (`fields`, as the server refused them), by the checkout's own
    words. `pays`: how many ways to pay the store has now. Null: it was none of these. */
export const refusedChoice = (fields: ReadonlySet<string>, pays: number): "noPay" | "optionsChanged" | "errPay" | null =>
  fields.has("pay") && !pays ? "noPay" : fields.has("city") || fields.has("fulfil") ? "optionsChanged" : fields.has("pay") ? "errPay" : null;

/** Whether the server said what became of an order. No answer, a server error (a gateway that gave up waiting) or a
    success whose body was cut off on the way: the order may be in, so its key is kept and sent with the next one. */
export const orderAnswered = (status: number, body: unknown): boolean =>
  status >= 200 && status < 500 && status !== 408 && !(status < 300 && typeof (body as { result?: unknown } | null)?.result !== "string");
