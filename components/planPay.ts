/* Paying for a plan by CliQ (owner, 28 Dec 2026: joining, renewing and upgrading open a payment page, never a support
   ticket). The merchant sends the money to Bastah's CliQ name (platform setting "plan_cliq", kept in Diwan) uploads the
   transfer's receipt and types its number on /settings/plan; the request waits in Diwan until staff see the money and confirm it, which records
   the payment and starts the plan (app/api/plan/pay, app/api/diwan/plan-requests). No money moves by itself here.
   The rules both sides share: no React, no database. */

import type { Lang } from "./content";
import { latin } from "./digits";
import { isObj } from "./isObj";
import { extendPaidUntil, planDayOf, type PlanId, type PlansSetting } from "./plans";
import { cleanLine } from "./safe";

/** Where the plans' money goes (platform setting "plan_cliq"); both empty: paying is not open yet */
export type PlanCliq = { cliq: string; name: string };
export const PLAN_CLIQ_DEFAULT: PlanCliq = { cliq: "", name: "" };
export const CLIQ_MAX = 40;
export const CLIQ_NAME_MAX = 60;
/** A CliQ name or mobile: letters, digits, "." "_" "-" and a leading "+". Both filled or both empty; null: refused */
export function cleanPlanCliq(v: unknown): PlanCliq | null {
  if (!isObj(v) || typeof v.cliq !== "string" || typeof v.name !== "string") return null;
  const [cliq, name] = [v.cliq.trim(), cleanLine(v.name, 1_000)];
  if (!cliq && !name) return { cliq: "", name: "" };
  return /^\+?[A-Za-z0-9._-]+$/.test(cliq) && cliq.length <= CLIQ_MAX && name.length > 0 && name.length <= CLIQ_NAME_MAX ? { cliq, name } : null;
}

/** The transfer's number as he types it, its digits kept as 0-9 as the bank writes them: one line, 3 to 40 characters;
    null: refused, never cut */
export const REFERENCE_MAX = 40;
export function cleanReference(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = cleanLine(latin(v), 1_000);
  return s.length >= 3 && s.length <= REFERENCE_MAX ? s : null;
}

/** What a payment does for him: his first plan, one more month of the same one, or another plan */
export type PayKind = "start" | "renew" | "change";
/** `sentInTime`: this money is his transfer that was sent by that last paid day (server/planEnd.ts sentInTimeSql) */
type Paid = { plan: PlanId | null; paidUntil: string | null; planDay: number | null; sentInTime?: boolean };

/** The day a payment's months are counted on. A renewal he sent by his last paid day kept his store open while it waited, so
    confirmed after that day it goes on from it: no free days, no lost ones (owner, 30 Dec 2026). Anything else counts from
    today: a store that closed first, and another plan, which starts the day it is confirmed. */
const countsFrom = (now: Paid, to: PlanId, today: string): string =>
  now.sentInTime && now.plan === to && now.paidUntil !== null && now.paidUntil < today ? now.paidUntil : today;

const dayAt = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** One month of `to`, paid today (Jordan's day): what it is, the last day it pays for and the day of the month to keep
    (shops.plan_day). Another plan starts today, and the paid days left of the old one are not lost: they become days of
    the new one worth the same money (20 days of Growth at 19.99 are 9 days of Pro at 39.99, rounded down). */
export function payOutcome(s: PlansSetting, now: Paid, to: PlanId, today: string): { kind: PayKind; until: string; planDay: number | null; credit: number } {
  if (now.plan === to) {
    const from = countsFrom(now, to, today);
    return { kind: "renew", until: extendPaidUntil(now.paidUntil, 1, from, now.planDay), planDay: planDayOf(now.paidUntil, from, now.planDay), credit: 0 };
  }
  const month = extendPaidUntil(null, 1, today);
  if (now.plan === null) return { kind: "start", until: month, planDay: planDayOf(null, today, null), credit: 0 };
  const left = now.paidUntil === null ? 0 : Math.max(0, Math.round((dayAt(now.paidUntil) - dayAt(today)) / 86_400_000));
  const credit = Math.floor((left * s.plans[now.plan].price) / s.plans[to].price + 1e-9);
  if (!credit) return { kind: "change", until: month, planDay: planDayOf(null, today, null), credit: 0 };
  return { kind: "change", until: new Date(dayAt(month) + credit * 86_400_000).toISOString().slice(0, 10), planDay: null, credit };
}

/** The same for `months` months paid at once (staff recording a merchant's transfer by hand): the first as payOutcome
    gives it, the others on from there */
export function payMonths(s: PlansSetting, now: Paid, to: PlanId, months: number, today: string): { until: string; planDay: number | null; credit: number } {
  const { until, planDay, credit } = payOutcome(s, now, to, today);
  const from = countsFrom(now, to, today);
  return months <= 1 ? { until, planDay, credit } : { until: extendPaidUntil(until, months - 1, from, planDay), planDay: planDayOf(until, from, planDay), credit };
}

/** The receipt he uploaded for a transfer (server/transferReceipts.ts): its code and the file's name */
export type Receipt = { id: string; name: string };
/** One a sent request names; `picture`: it opens in the browser, a PDF downloads (components/ReceiptLink.tsx) */
export type SentReceipt = Receipt & { picture: boolean };

/** A request as his page shows it: waiting for staff, or the last one's answer */
export type PlanRequest = { id: string; plan: PlanId; amount: number; reference: string; sentAt: string; status: "waiting" | "received" | "refused"; reason: string; /** null: sent before receipts were asked for */ receipt: Receipt | null };

/** GET /api/plan/pay */
export type PlanPayInfo = {
  /** where to send the money; empty: not open yet, the page says so */
  cliq: PlanCliq;
  /** his store number, for the transfer's note */
  storeNumber: string;
  plan: PlanId | null;
  paidUntil: string | null;
  /** the request that waits was sent by that last paid day, so a renewal goes on from it whichever day it is confirmed
      (also one sent in its place, which keeps the first one's moment) */
  sentInTime?: boolean;
  /** one month of each plan, paid today */
  plans: { id: PlanId; price: number; kind: PayKind; until: string; credit: number }[];
  /** his last request: waiting; refused, until he sends another or a payment is recorded; or received, for the days its
      confirmation is news */
  request: PlanRequest | null;
};

/** How soon he gets what he pays Bastah for by CliQ (owner, 29 Dec 2026), said wherever he pays that way: a plan (his first
    or another one), one more month of the plan he is on, a theme, or photo credits */
export function cliqTimeNote(lang: Lang, bought: "plan" | "renewal" | "theme" | "credits"): string {
  const ar = lang === "ar";
  if (bought === "plan") return ar ? "تحصل على باقتك خلال 5 إلى 60 دقيقة من إرسال الطلب." : "You get your plan within 5 to 60 minutes after you send the request.";
  if (bought === "renewal") return ar ? "يُضاف شهرك الجديد خلال 5 إلى 60 دقيقة من إرسال الطلب." : "Your new month is added within 5 to 60 minutes after you send the request.";
  if (bought === "credits") return ar ? "يُضاف رصيدك خلال 5 إلى 60 دقيقة من إرسال الطلب." : "Your credits are added within 5 to 60 minutes after you send the request.";
  return ar ? "تحصل على الثيم خلال 5 إلى 60 دقيقة من إرسال الطلب." : "You get the theme within 5 to 60 minutes after you send the request.";
}
/** The payment page, with a plan picked or not (then he picks one there) */
export const payPlanHref = (plan: PlanId | null = null): string => (plan ? `/settings/plan?plan=${plan}` : "/settings/plan");
