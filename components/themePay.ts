/* Paying for a theme of the theme store by CliQ (owner, 29 Dec 2026), as a plan is paid for (planPay.ts): the merchant sends
   its price to Bastah's CliQ name uploads the transfer's receipt and types its number in the checkout; the request waits in Diwan > Payments,
   and the theme is his once staff see the money and confirm it (app/api/themes/pay, app/api/diwan/theme-requests). No
   ticket is part of it. What the pages and the server share: no React, no database. */

import type { Said } from "./merchantApi";
import type { PlanCliq, Receipt } from "./planPay";

/** His request for a theme: waiting for staff, or their answer */
export type ThemeRequest = { id: string; theme: string; amount: number; reference: string; sentAt: string; status: "waiting" | "received" | "refused"; reason: string; receipt: Receipt | null };

/** GET /api/themes/pay */
export type ThemePayInfo = {
  /** where to send the money; empty: a paid theme can't be bought yet */
  cliq: PlanCliq;
  /** his store number, for the transfer's note */
  storeNumber: string;
  /** his last request: waiting; refused, until he sends another or gets the theme; or received, while that is news */
  request: ThemeRequest | null;
};

export type ThemePayState = { is: "loading" } | { is: "failed"; said: Said } | { is: "ready"; info: ThemePayInfo };

export const themePayState = (r: Said): ThemePayState =>
  r?.status === 200 && r.data.result === "ok" && r.data.cliq && typeof r.data.cliq === "object" ? { is: "ready", info: r.data as unknown as ThemePayInfo } : { is: "failed", said: r };

/** The checkout's sample in the tour and for a guest: it writes its own words where Bastah's CliQ name stands */
export const sampleThemePay = (): ThemePayInfo => ({ cliq: { cliq: "sample", name: "sample" }, storeNumber: "12345", request: null });

/** What the checkout showed when he first opened it, which he may have paid by */
export type ThemeSeen = { price: number; cliq: string };

/** Prices have fils: under half a fils apart is the same price */
export const samePrice = (a: number, b: number): boolean => Math.abs(a - b) < 0.0005;

/** What Bastah changed since he first saw the checkout, maybe after he sent the money */
export const themeChanged = (first: ThemeSeen | undefined, now: ThemeSeen): "price" | "cliq" | null =>
  !first ? null : first.cliq !== now.cliq ? "cliq" : samePrice(first.price, now.price) ? null : "price";

/** The amount of his last request for this theme, refused or about to be replaced by another, when it costs something else
    now, or null: sent again as it is, the new price would be asked for a transfer of the old one */
export const askedThemeAmount = (r: ThemeRequest | null, theme: string, price: number): number | null =>
  r && r.status !== "received" && r.theme === theme && !samePrice(r.amount, price) ? r.amount : null;

/** The bell's newest notice of an answer that came after `request` was sent, or null: the page then reads its own again */
export const themeAnswerNotice = (list: { id: string; kind: string; at?: number }[], request: ThemeRequest | null): string | null =>
  request?.status === "waiting" ? (list.find((n) => (n.kind === "themePaymentRefused" || n.kind === "themePaid") && (n.at ?? 0) >= Date.parse(request.sentAt))?.id ?? null) : null;

/** The theme the bell's newest "the theme is yours" is about, with that notice's id, when it is not the one heard last (`heard`) */
export const newThemePaid = (list: { id: string; kind: string; params?: Record<string, string> }[], heard: string): { id: string; theme: string } | null => {
  const n = list.find((x) => x.kind === "themePaid");
  return n && n.id !== heard ? { id: n.id, theme: n.params?.theme ?? "" } : null;
};

/** What a theme's checkout shows. `free`: it is taken at once; never while his request for it waits, even if it costs nothing
    now: the request must stay in reach. `replaced`: the request of his that waits, while the form is open to send another in
    its place (`another`: its id, from "Send another request"); never once it is answered or can't be paid for here any more.
    `form`: the box for the transfer's number is on the page */
export function themeCheckout(state: ThemePayState, theme: string, price: number, another: string | null = null): { free: boolean; form: boolean; replaced: ThemeRequest | null } {
  const info = state.is === "ready" ? state.info : null;
  const waits = info?.request?.status === "waiting";
  const free = !(price > 0) && !(waits && info?.request?.theme === theme);
  const open = !!info?.cliq.cliq;
  const replaced = open && waits && price > 0 && info.request?.theme === theme && info.request.id === another ? info.request : null;
  return { free, form: !free && open && (!waits || !!replaced), replaced };
}

/** The theme store, with this theme's checkout open */
export const payThemeHref = (theme: string): string => `/themes?theme=${encodeURIComponent(theme)}&pay=1`;
