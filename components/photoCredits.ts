import { arCount } from "./arCount";
import { isObj } from "./isObj";
import type { Said } from "./merchantApi";
import type { PlanCliq, Receipt } from "./planPay";
import { bi } from "./site/words";

/* «رصيد الصور» / "Photo credits" (owner, 30 Dec 2026): photos a merchant buys for «حسّن الصورة» once his plan's free ones of
   the month are used. One credit is one photo. He pays by CliQ as for a plan or a theme (/settings/photo-credits) and staff
   confirm it in Diwan > Payments; only then are they his. What the pages, Diwan and the server (server/photoCredits.ts,
   server/photoCreditPay.ts) share: no React, no database. */

/** Diwan's setting: a photo's price in JOD, the fewest a pack can have, and the three packs */
export type PhotoCreditsSetting = { each: number; min: number; packs: number[] };
/** The owner's: 0.15 JOD a photo, so 20 for 3, 50 for 7.5 and 100 for 15 */
export const PHOTO_CREDITS_DEFAULT: PhotoCreditsSetting = { each: 0.15, min: 20, packs: [20, 50, 100] };
export const PACKS = 3;
export const PACK_MAX = 10_000;
export const EACH_MAX = 100;

const fils = (n: number) => Math.round(n * 1_000);
/** What a pack costs, in whole fils */
export const packPrice = (s: PhotoCreditsSetting, credits: number): number => Math.round(fils(s.each) * credits) / 1_000;

/** The setting as it is saved, or null when any part of it is wrong: the price in whole fils, and three different packs,
    smallest first, none under the smallest allowed */
export function cleanPhotoCredits(v: unknown): PhotoCreditsSetting | null {
  if (!isObj(v)) return null;
  const { each, min, packs } = v;
  const whole = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= PACK_MAX;
  if (typeof each !== "number" || !(each > 0) || each > EACH_MAX || Math.abs(each * 1_000 - fils(each)) > 1e-6 || !whole(min)) return null;
  if (!Array.isArray(packs) || packs.length !== PACKS || !packs.every(whole)) return null;
  if (packs.some((p, i) => p < min || (i > 0 && p <= packs[i - 1]))) return null;
  return { each: fils(each) / 1_000, min, packs: [...packs] };
}

/** "50 photos" */
export const photosText = (n: number, lang: "en" | "ar"): string =>
  lang === "ar" ? arCount(n, { one: "صورة واحدة", two: "صورتان", few: "صور", many: "صورة" }) : `${n.toLocaleString("en-US")} ${n === 1 ? "photo" : "photos"}`;

/** Said before he pays (owner's rule, 30 Dec 2026) */
export const NO_REFUND = bi("Unused credits can't be refunded, unless the mistake is ours.", "لا يُسترد ثمن الرصيد غير المستخدم، إلا إذا كان الخطأ منا.");

/** A line of the record: credits added (staff confirmed a payment), used by a photo, returned as that photo failed, or
    adjusted: added or removed by Bastah's staff by hand */
export const CREDIT_KINDS = ["added", "used", "returned", "adjusted"] as const;
export type CreditKind = (typeof CREDIT_KINDS)[number];
export type CreditLine = { id: string; kind: CreditKind; amount: number; balance: number; at: string };

/** The most credits staff add or remove at once: ten of the biggest pack */
export const ADJUST_MAX = 1_000;
/** A change staff may make by hand, or null: a whole number, never 0, below zero to remove */
export const changeOf = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v !== 0 && Math.abs(v) <= ADJUST_MAX ? v : null);

/** His request for a pack: waiting for staff, or their answer */
export type CreditRequest = { id: string; credits: number; amount: number; reference: string; sentAt: string; status: "waiting" | "received" | "refused"; reason: string; receipt: Receipt | null };

/** GET /api/photo-credits */
export type PhotoCreditsInfo = {
  /** whether «حسّن الصورة» is on: off, nothing can be bought or used, and his credits stay */
  on: boolean;
  /** his plan's free photos this month: how many, and how many he made */
  limit: number;
  used: number;
  credits: number;
  /** where to send the money; empty: paying isn't open yet */
  cliq: PlanCliq;
  storeNumber: string;
  packs: { credits: number; price: number }[];
  /** his last request: waiting; refused, until he sends another; or received, while that is news */
  request: CreditRequest | null;
  /** the newest lines, and where the older ones start */
  history: CreditLine[];
  next: string | null;
};

export type CreditsState = { is: "loading" } | { is: "failed"; said: Said } | { is: "ready"; info: PhotoCreditsInfo };
export const creditsState = (r: Said): CreditsState =>
  r?.status === 200 && r.data.result === "ok" && Array.isArray(r.data.packs) ? { is: "ready", info: r.data as unknown as PhotoCreditsInfo } : { is: "failed", said: r };

/** Whether Settings has the card: while it is on, or he has something to see */
export const creditsShown = (i: PhotoCreditsInfo): boolean => i.on || i.credits > 0 || i.history.length > 0 || i.request !== null;

/** The packs the page offers. `replaced`: his waiting request, being corrected: its pack stays as he paid for it, whatever
    Diwan changed since. */
export const offers = (i: PhotoCreditsInfo, replaced: CreditRequest | null): PhotoCreditsInfo["packs"] =>
  replaced ? [...i.packs.filter((p) => p.credits !== replaced.credits), { credits: replaced.credits, price: replaced.amount }].sort((x, y) => x.credits - y.credits) : i.packs;

/** What changed since he first saw the page, on which he may have paid: Bastah's CliQ name, or this pack's price */
export const creditsChanged = (first: PhotoCreditsInfo | null, now: PhotoCreditsInfo, pack: { credits: number; price: number }): "price" | "cliq" | null => {
  if (!first?.cliq.cliq) return null;
  if (first.cliq.cliq !== now.cliq.cliq) return "cliq";
  const was = first.packs.find((p) => p.credits === pack.credits);
  return was && was.price !== pack.price ? "price" : null;
};

/** His record as the page has it: the newest lines just read, over the older ones he opened */
export type Lines = Pick<PhotoCreditsInfo, "history" | "next">;
export const joinLines = (shown: Lines | null, read: Lines): Lines => {
  const last = read.history[read.history.length - 1]?.id;
  const at = shown ? shown.history.findIndex((l) => l.id === last) : -1;
  return shown && at >= 0 ? { history: [...read.history, ...shown.history.slice(at + 1)], next: shown.next } : { history: read.history, next: read.next };
};

/** The bell's newest notice that changes what the page shows, or null: the page then reads its own again. An answer that
    came after `request` was sent, or credits staff changed by hand since the page was opened (`opened`). */
export const creditsAnswer = (list: { id: string; kind: string; at?: number }[], request: CreditRequest | null, opened: number): string | null =>
  list.find((n) =>
    n.kind === "creditsAdjusted" ? (n.at ?? 0) >= opened : (n.kind === "creditsAdded" || n.kind === "creditsRefused") && request?.status === "waiting" && (n.at ?? 0) >= Date.parse(request.sentAt),
  )?.id ?? null;

/** Where credits are bought, and seen */
export const PHOTO_CREDITS_HREF = "/settings/photo-credits";
