import type { Checkout } from "./checkoutAttempt";
import { latin } from "../digits";
import { GA_ID } from "../googleAnalytics";
import { roundFils } from "../moneyText";
import { pageLocal } from "../pageStorage";
import { fromFils, splitFils, toFils } from "../storeNumbers";
import { forgetJar, openSealed, type SealedFrame } from "./sealedFrame";

/* A merchant's Google Analytics in his public store (owner, 29 Dec 2026). What holds it:
   - nothing of Google's is loaded or sent before the visitor accepted (consent.ts, useAnalytics.ts);
   - Google gets products, amounts, an order's number and the store's public addresses. Never a name, phone, email, address,
     note, coupon code or typed word: the events below are built here alone, and each page's address is made from the page
     that is open (pageHref), never copied from the browser's, which can hold the private link of a cart;
   - Google's script runs sealed (sealedFrame.ts, public/frames/google-analytics.html), so what the merchant switches on in
     his Google account (form, scroll, link, search and email collection) finds nothing to collect;
   - each store has its own Google cookies, so a visitor of two stores is two people to Google;
   - blocked or failing, it goes away by itself, and the store and the checkout never wait for it.
   The events as Google documents them: developers.google.com/analytics/devguides/collection/ga4/reference/events */

const FRAME = "/frames/google-analytics.html";
const jarKey = (slug: string) => `bastah-ga:${slug.toLowerCase()}`;
const sentKey = (slug: string) => `bastah-ga-sent:${slug.toLowerCase()}`;

/* ---------- the address and the site he came from ---------- */

const LABELS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];
/* a mobile number, with or without its country code, among other letters or alone */
const PHONE = /(?<!\d)(?:\+?962|00962|0)?7[789]\d{7}(?!\d)/;
/** A campaign label another company may have (Google here, Meta in pixel.ts): never one that holds an email or a mobile number */
export const cleanLabel = (v: string | null): string | null => {
  const s = (v ?? "").trim();
  return s && s.length <= 100 && !/@|%(25)*40/i.test(s) && !PHONE.test(latin(s).replace(/[\s().-]/g, "")) ? s : null;
};

/** The address Google is given: `path`, the open page's own (store, product, page or category), and the campaign labels of
    the link he came by. Nothing else of the browser's address is read. A click on a Google ad is told by its usual labels,
    never by the click's own code (gclid), which could be tied to him. */
export function pageHref(origin: string, path: string, search: string): string {
  const out = new URL(path, origin);
  const from = new URLSearchParams(search);
  const labels = LABELS.map((k) => [k, cleanLabel(from.get(k))] as const).filter((x): x is readonly [string, string] => !!x[1]);
  if (!from.get("utm_source") && ["gclid", "gbraid", "wbraid"].some((k) => from.has(k))) labels.push(["utm_source", "google"], ["utm_medium", "cpc"]);
  for (const [k, v] of labels) {
    const longer = new URL(out);
    longer.searchParams.set(k, v);
    /* Google reads the first 1000 letters of an address */
    if (longer.href.length <= 1000) out.searchParams.set(k, v);
  }
  return out.href;
}

/** The site he came from, its name only. "" for a page of Bastah itself: which other store he was in is nobody's business. */
export function cameFrom(referrer: string, hostname: string): string {
  try {
    const u = new URL(referrer);
    return /^https?:$/.test(u.protocol) && u.hostname !== hostname ? `${u.origin}/` : "";
  } catch {
    return "";
  }
}

/* ---------- the events ---------- */

/** `name`: the product's main name, whatever language the store is shown in, or one product becomes two in the merchant's
    reports. `off`: what its own discounts took off the whole line (JOD). */
export type Line = { id: number; name: string; qty: number; price: number | null; off?: number };
type Item = { item_id: string; item_name: string; quantity: number; price?: number; discount?: number };
export type ShopEvent = { event: "page_view" | "view_item" | "add_to_cart" | "begin_checkout" | "purchase" | "user_engagement"; data: { items?: Item[]; value?: number; currency?: "JOD"; shipping?: number; transaction_id?: string } };

/* only these go in, whatever else the caller's objects hold */
const items = (lines: readonly Line[]): Item[] =>
  lines.slice(0, 200).map((l) => ({ item_id: String(Number(l.id)), item_name: String(l.name).slice(0, 100), quantity: Number(l.qty), ...(l.price === null ? {} : pieceOf(l.price, Number(l.qty), l.off ?? 0)) }));
/* Google's rule: the price is one piece's after the discount, which is told beside it */
function pieceOf(price: number, qty: number, off: number): { price: number; discount?: number } {
  const paid = off > 0 && qty > 0 ? Math.max(0, roundFils(price - off / qty)) : roundFils(price);
  return { price: paid, ...(paid < roundFils(price) ? { discount: roundFils(price - paid) } : {}) };
}
/* the products of a checkout or an order, which come to `value` together: what is off the order as a whole is spread over
   them by their worth, as the merchant's reports do (storeNumbers.ts lineShares) */
function itemsFor(lines: readonly Line[], value: number): Item[] {
  const left = lines.map((l) => Math.max(0, toFils(l.price ?? 0) * Number(l.qty) - toFils(l.off ?? 0)));
  const more = left.reduce((n, x) => n + x, 0) - toFils(value);
  const share = more > 0 ? splitFils(more, left) : [];
  return items(lines.map((l, i) => ({ ...l, off: (l.off ?? 0) + fromFils(share[i] ?? 0) })));
}
const money = (value: number | null) => (value !== null && Number.isFinite(value) ? { currency: "JOD" as const, value: roundFils(value) } : {});

export const pageView = (): ShopEvent => ({ event: "page_view", data: {} });
export const viewItem = (l: Omit<Line, "qty">): ShopEvent => ({ event: "view_item", data: { ...money(l.price), items: items([{ ...l, qty: 1 }]) } });
export const addToCart = (l: Line): ShopEvent => ({ event: "add_to_cart", data: { ...money(l.price === null ? null : l.price * l.qty), items: items([l]) } });
/** `value`: the products after discounts. Google's rule: delivery is never in it. */
/** An order's lines under the names the store's other events give its products: the main name, or, in a store with one
    language, the only name its pages have (server/publicStore.ts). A product no longer there keeps the order's. */
export const storeNames = <T extends { id: number; name: string }>(lines: readonly T[], products: readonly { id: number; name: string; mainName?: string }[]): T[] =>
  lines.map((l) => {
    const p = products.find((x) => x.id === l.id);
    return p ? { ...l, name: p.mainName ?? p.name } : l;
  });
export const beginCheckout = (lines: readonly Line[], value: number): ShopEvent => ({ event: "begin_checkout", data: { ...money(value), items: itemsFor(lines, value) } });

/* ---------- Google's script, in its frame ---------- */

type Place = { address: string; title: string };
let live: { id: string; slug: string; frame: SealedFrame; place: Place; from: string; since: number | null; seen: number; /* in sight in all, as told so far */ all: number; ten: number } | null = null;

/* how long the store was in sight since the last event: Google's script counts it by the page it runs in, which nobody sees */
function seenMs(): number {
  if (!live) return 0;
  const now = Date.now();
  const ms = live.seen + (live.since === null ? 0 : now - live.since);
  live.seen = 0;
  if (live.since !== null) live.since = now;
  /* a computer that slept: not a visit of hours */
  return Math.min(ms, 30 * 60_000);
}
function sight() {
  if (!live) return;
  if (document.visibilityState === "visible") return void (live.since ??= Date.now());
  if (live.since !== null) live.seen += Date.now() - live.since;
  live.since = null;
  if (live.seen >= 1000) track({ event: "user_engagement", data: {} });
}

/** Starts it for this store. Only useAnalytics.ts calls this, once he accepted and a public page is open. */
export function startAnalytics(id: string, slug: string, place: Place): void {
  if (live?.id === id && live.slug === slug) return;
  stopAnalytics();
  if (!GA_ID.test(id)) return;
  const frame = openSealed({ page: FRAME, title: "Google Analytics", keep: jarKey(slug), start: { start: id }, onFail: stopAnalytics });
  live = { id, slug, frame, place, from: cameFrom(document.referrer, window.location.hostname), since: document.visibilityState === "visible" ? Date.now() : null, seen: 0, all: 0, ten: 0 };
  document.addEventListener("visibilitychange", sight);
  /* ten seconds are a real visit to Google: told then, for he may close the page before anything else happens */
  live.ten = window.setTimeout(() => live?.since != null && track({ event: "user_engagement", data: {} }), 10_500);
}

/** Takes Google's script off the page */
export function stopAnalytics(): void {
  if (!live) return;
  document.removeEventListener("visibilitychange", sight);
  window.clearTimeout(live.ten);
  live.frame.stop();
  live = null;
}

/** He refused, or changed his mind: what Google's script kept for this store goes too */
export function forgetAnalytics(slug: string): void {
  stopAnalytics();
  forgetJar(jarKey(slug));
}

/** The page he is on now, for the events that follow */
export function atPlace(place: Place): void {
  if (live) live.place = place;
}

/** Tells Google, when it runs; otherwise nothing happens. Never throws: it stands in the way of adding to the cart and of
    an order. */
export function track({ event, data }: ShopEvent): void {
  if (!live) return;
  try {
    const { place, from, frame } = live;
    const ms = seenMs();
    live.all += ms;
    /* Google's script calls a visit a real one once its own clock passes ten seconds, and in a hidden frame that clock
       never runs: after ten seconds in sight it is told to ask for no time at all */
    const real = live.all >= 10_000 ? { session_engaged_time: -1 } : {};
    frame.send({ event, data: { ...data, page_location: place.address, page_title: place.title.slice(0, 300), ...(from ? { page_referrer: from } : {}), engagement_time_msec: ms, ...real } });
  } catch {
    /* the store goes on without it */
  }
}

/* the checkout already told as begun, of the basket and of "Buy it now" apart, with its store */
const begun = new Map<Checkout, string>();
/** A checkout begun: once until it is over, however often he goes back to the basket. One Google wasn't told of (he
    hadn't accepted yet) isn't counted as told. */
export function trackCheckout(which: Checkout, lines: readonly Line[], value: number): void {
  if (!live || begun.get(which) === live.slug) return;
  begun.set(which, live.slug);
  track(beginCheckout(lines, value));
}
/** Its order is placed, or another "Buy it now" is opened */
export const checkoutOver = (which: Checkout): void => void begun.delete(which);

/* the orders already told, so a page opened again, or a second tab that finds the same order, never tells it twice */
const told = new Set<string>();
function firstTime(slug: string, number: string): boolean {
  const key = sentKey(slug);
  let kept: string[] = [];
  try {
    const v = JSON.parse(pageLocal.getItem(key) ?? "[]") as unknown;
    if (Array.isArray(v)) kept = v.filter((x): x is string => typeof x === "string");
  } catch {
    /* storage blocked: this page remembers by itself */
  }
  if (told.has(`${key}:${number}`) || kept.includes(number)) return false;
  told.add(`${key}:${number}`);
  try {
    pageLocal.setItem(key, JSON.stringify([...kept, number].slice(-50)));
  } catch {
    /* the same */
  }
  return true;
}

/** An order placed, once: its number, its products, what they came to after discounts, and its delivery apart (Google's
    rule: "Don't include shipping or tax" in the value; the reports of Bastah count sales the same way) */
export function trackPurchase(o: { number: number; total: number; delivery: number; lines: readonly Line[] }): void {
  if (!live) return;
  const number = String(Number(o.number));
  if (!firstTime(live.slug, number)) return;
  track({ event: "purchase", data: { transaction_id: number, ...money(o.total - o.delivery), shipping: roundFils(o.delivery), items: itemsFor(o.lines, o.total - o.delivery) } });
}
