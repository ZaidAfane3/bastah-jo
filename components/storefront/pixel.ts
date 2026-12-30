import { isBastahHost } from "../customDomain";
import { roundFils } from "../moneyText";
import { pageLocal } from "../pageStorage";
import { PIXEL_ID } from "../metaPixel";
import { productId } from "../safeOrder";
import { cleanLabel } from "./analytics";
import { forgetFrame, isolateFrame } from "./frameStorage";

/* Meta Pixel in a public store (owner, 28 Dec 2026). Three rules hold it:
   - nothing of Meta's is loaded or sent without a yes for advertising (consent.ts, usePixel.ts: in Europe and the UK he is asked, elsewhere it is on until he turns it off);
   - Meta gets product numbers, amounts and the store's public addresses. Never a name, phone, email, address, note,
     order number or private link: the events below are built here alone, from numbers;
   - Meta's script runs in an empty hidden frame of its own (public/frames/meta-pixel.html), never in the store's page.
     There it finds no form and no address but the public one it is given, whatever is switched on in the merchant's
     Events Manager (automatic advanced matching reads the forms of the page it runs in). The frame is not sealed by the
     browser as Google's is (sealedFrame.ts): Meta's script takes the address from the page it is in, and a sealed page
     can't be given one. The frame goes when the
     visitor changes his mind, and while a private page of his is open. Its cookies (_fbp, _fbc) and storage are its own,
     one set for each store (frameStorage.ts): all stores are on one address, and would otherwise share them.
   fbq as Meta documents it: developers.facebook.com/docs/meta-pixel (autoConfig false: no button clicks or page details
   sent by themselves; trackSingle with an eventID as its last part). */

const FRAME = "/frames/meta-pixel.html";
const SCRIPT = "https://connect.facebook.net/en_US/fbevents.js";
/* frameStorage.ts: whose cookies these are */
const APP = "meta";

/* ---------- the address Meta is given ---------- */

/* what an ad's own link carries, so Meta and the merchant know which ad brought him */
const LABELS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];

/** The public address of the page he is on: the store, its product, page or category, and the ad he came from. Anything
    else in it is left out (words he searched). null: the page is private (his account, a return, the link that brings a
    cart back) or not this store's, and nothing is sent. */
export function pixelAddress(href: string, slug: string): string | null {
  try {
    const u = new URL(href);
    /* at the merchant's own domain the store is at the top (middleware.ts); Bastah's own home page is no store's */
    const own = u.pathname === "/" && !isBastahHost(u.hostname);
    if (!own && decodeURIComponent(u.pathname).replace(/\/$/, "").toLowerCase() !== `/${slug.toLowerCase()}`) return null;
    if (u.searchParams.has("cart") || u.searchParams.has("account") || u.hash.includes("=")) return null;
    const out = new URL(own ? "/" : `/${encodeURIComponent(slug)}`, u.origin);
    const p = productId(u.searchParams.get("p"));
    if (p !== null) out.searchParams.set("p", String(p));
    for (const k of ["page", "category", "fbclid"]) {
      const v = u.searchParams.get(k);
      if (v && v.length <= 1000 && !/@|%(25)*40/i.test(v)) out.searchParams.set(k, v);
    }
    for (const k of LABELS) {
      const v = cleanLabel(u.searchParams.get(k));
      if (v) out.searchParams.set(k, v);
    }
    return out.href;
  } catch {
    return null;
  }
}

/* ---------- the events ---------- */

type Line = { id: number; qty: number };
type EventData = { content_type: "product"; content_ids: string[]; contents: { id: string; quantity: number }[]; num_items?: number; value?: number; currency?: "JOD" };
export type PixelEvent = { name: "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase"; data?: EventData; eventID?: string };

/* only numbers go in, whatever else the caller's objects hold */
function products(lines: readonly Line[], value: number | null): EventData {
  const qty = new Map<string, number>();
  for (const l of lines) qty.set(String(Number(l.id)), (qty.get(String(Number(l.id))) ?? 0) + Number(l.qty));
  const money = typeof value === "number" && Number.isFinite(value) ? { value: roundFils(value), currency: "JOD" as const } : {};
  return { content_type: "product", content_ids: Array.from(qty.keys()), contents: Array.from(qty, ([id, quantity]) => ({ id, quantity })), ...money };
}
const count = (lines: readonly Line[]) => lines.reduce((n, l) => n + Number(l.qty), 0);

export const pageView = (): PixelEvent => ({ name: "PageView" });
export const viewContent = (id: number, price: number | null): PixelEvent => ({ name: "ViewContent", data: products([{ id, qty: 1 }], price) });
export const addToCart = (id: number, qty: number, price: number | null): PixelEvent => ({ name: "AddToCart", data: products([{ id, qty }], price === null ? null : price * qty) });
export const initiateCheckout = (lines: readonly Line[], total: number): PixelEvent => ({ name: "InitiateCheckout", data: { ...products(lines, total), num_items: count(lines) } });
const purchase = (lines: readonly Line[], total: number, eventID: string): PixelEvent => ({ name: "Purchase", data: { ...products(lines, total), num_items: count(lines) }, eventID });

/* ---------- Meta's script, in its frame ---------- */

type Fbq = { (...args: unknown[]): void; callMethod?: (...args: unknown[]) => void; queue: unknown[][]; push?: unknown; loaded?: boolean; version?: string; disablePushState?: boolean };
/* how long the events wait at most for the Pixel's settings, once Meta's script is there */
const SETTINGS_WAIT_MS = 8_000;

type FrameWindow = Window & { fbq?: Fbq; _fbq?: Fbq };
type Sent = { event: PixelEvent; address: string };
let live: { id: string; slug: string; seat: string; frame: HTMLIFrameElement; waiting: Sent[] | null } | null = null;

/* the address goes in first: Meta's script reads the page's own at each event. An error in its script stays here: this
   runs inside the cart and the checkout. */
function give(win: FrameWindow, id: string, { event, address }: Sent) {
  try {
    win.history.replaceState(null, "", address);
    win.fbq?.("trackSingle", id, event.name, event.data ?? {}, ...(event.eventID ? [{ eventID: event.eventID }] : []));
  } catch (e) {
    console.warn("[meta pixel]", e);
  }
}

/** Starts it for this store: `slug` its link, `seat` its own mark (what this browser keeps goes by it). Only usePixel.ts calls this, once he allowed it and the page is a public one. */
export function startPixel(id: string, slug: string, seat = slug): void {
  if (live?.id === id && live.slug === slug && live.seat === seat) return;
  stopPixel();
  if (!PIXEL_ID.test(id)) return;
  const frame = document.createElement("iframe");
  /* (the page's address is never told to the frame: it may hold what he searched) */
  frame.referrerPolicy = "no-referrer";
  frame.title = "Meta Pixel";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  frame.style.display = "none";
  const mine = (live = { id, slug, seat, frame, waiting: [] as Sent[] | null });
  frame.addEventListener("load", () => {
    const win = frame.contentWindow as FrameWindow | null;
    if (live !== mine || !win || win.fbq) return;
    /* a browser that can't keep Meta's cookies apart from the other stores' gets no Pixel */
    if (!isolateFrame(win, APP, seat)) return stopPixel();
    const fbq: Fbq = Object.assign((...args: unknown[]) => void (fbq.callMethod ? fbq.callMethod(...args) : fbq.queue.push(args)), { queue: [] as unknown[][], loaded: true, version: "2.0", disablePushState: true });
    fbq.push = fbq;
    win.fbq = win._fbq = fbq;
    fbq("set", "autoConfig", false, id);
    fbq("init", id);
    const script = win.document.createElement("script");
    script.async = true;
    script.src = SCRIPT;
    /* the events wait here, each with the address it happened at: for the script, then for this Pixel's settings
       (/signals/config/<id>), which it fetches by itself. Until those are there it holds every event and gives them all
       the address of that later moment. Settings that never come: they go after SETTINGS_WAIT_MS. */
    const go = () => {
      if (live !== mine || !mine.waiting || !fbq.callMethod) return;
      const waiting = mine.waiting;
      mine.waiting = null;
      for (const s of waiting) give(win, id, s);
    };
    const settings = (e: Event) => {
      if (String((e.target as Partial<HTMLScriptElement> | null)?.src ?? "").includes("/signals/config/")) go();
    };
    for (const when of ["load", "error"]) win.document.addEventListener(when, settings, true);
    script.onload = () => void setTimeout(go, SETTINGS_WAIT_MS);
    /* blocked or offline: nothing waits for it */
    script.onerror = () => {
      if (live === mine) stopPixel();
    };
    win.document.head.appendChild(script);
  });
  frame.src = FRAME;
  document.body.appendChild(frame);
}

/** Takes Meta's script off the page */
export function stopPixel(): void {
  live?.frame.remove();
  live = null;
}

/** He changed his mind: what Meta's script kept in this browser for this store goes too */
export function forgetPixel(seat: string): void {
  stopPixel();
  forgetFrame(APP, seat);
}

/** Sends one event, when Meta's script is on (he allowed it) and the page is a public one; else nothing, and false */
export function sendPixel(event: PixelEvent): boolean {
  const address = live && pixelAddress(window.location.href, live.slug);
  if (!live || !address) return false;
  const win = live.frame.contentWindow as FrameWindow | null;
  if (live.waiting) live.waiting.push({ event, address });
  else if (win) give(win, live.id, { event, address });
  return true;
}

/* the checkouts Meta was told of, in this page: the basket's and "Buy it now"'s are two */
const begun = new Set<string>();
const begunKey = (slug: string, which: string) => `${slug.toLowerCase()}:${which}`;
/** A checkout begun, told once: back to the basket and to his details again is the same one, until `checkoutOver` */
export function sendCheckout(which: string, lines: readonly Line[], total: number): void {
  const key = live && begunKey(live.slug, which);
  if (key && !begun.has(key) && sendPixel(initiateCheckout(lines, total))) begun.add(key);
}
/** Its order was placed, or another "Buy it now" opened: the next one counts again */
export const checkoutOver = (slug: string, which: string): void => void begun.delete(begunKey(slug, which));

/* the orders this browser already told Meta of (their numbers stay here), so a reload that finds the order again, or
   another tab, never counts it twice */
const TOLD_MAX = 50;
const told = new Set<string>();
/** An order he placed, once */
export function sendPurchase(orderNumber: number, lines: readonly Line[], total: number): void {
  if (!live || !pixelAddress(window.location.href, live.slug)) return;
  const key = `bastah-pixel-orders:${live.seat}`;
  let kept: unknown = [];
  try {
    kept = JSON.parse(pageLocal.getItem(key) ?? "[]");
  } catch {
    /* nothing kept, or storage blocked: this page's own list holds */
  }
  const before = Array.isArray(kept) ? kept.filter((n): n is number => typeof n === "number") : [];
  const here = `${live.seat}:${orderNumber}`;
  if (told.has(here) || before.includes(orderNumber)) return;
  told.add(here);
  try {
    pageLocal.setItem(key, JSON.stringify([...before, orderNumber].slice(-TOLD_MAX)));
  } catch {
    /* storage blocked */
  }
  /* a random id of its own: Meta keeps one of two events with the same id, and it says nothing of the order */
  sendPixel(purchase(lines, total, Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")));
}
