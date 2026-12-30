import type { PayKind, SentReceipt } from "../planPay";
import type { PlanId } from "../plans";

/** Why a transfer is refused, ready to press (owner, 30 Dec 2026): written into the reason, where staff can change it. Each
    long enough to be sent as it is (STAFF_TEXT.reasonMin). */
export const REFUSE_REASONS = [
  { en: "The transfer didn't arrive.", ar: "لم تصل الحوالة." },
  { en: "The amount that arrived isn't the amount of the request.", ar: "المبلغ الذي وصل لا يساوي مبلغ الطلب." },
  { en: "We found no transfer with this number.", ar: "لم نجد حوالة بهذا الرقم." },
  { en: "This transfer was already used for an earlier request.", ar: "استُخدمت هذه الحوالة لطلب سابق." },
] as const;

/* What every waiting transfer has: who sent it, how much and its number */
type Sent = {
  id: string;
  shopId: string;
  shop: string | null;
  storeNumber: number | null;
  owner: string;
  /** the language he uses Bastah in (Arabic until he chose one): a ready reason is written to him in it */
  lang: "ar" | "en";
  /** staff suspended the store: said before its money is confirmed */
  suspended: boolean;
  amount: string;
  reference: string;
  /** the receipt he uploaded (app/api/diwan/receipts); null: sent before receipts were asked for */
  receipt: SentReceipt | null;
  sentAt: string;
  /** the store's plan now, and its last paid day */
  current: { plan: PlanId | null; paidUntil: string | null };
};
/** A merchant's CliQ transfer for a plan, waiting for staff to see the money (components/planPay.ts) */
export type PlanTransfer = Sent & {
  plan: PlanId;
  /** the store's last paid day has passed: answered first */
  ended?: boolean;
  /** and only this transfer, sent by that day, keeps the plan from closing the store (server/planEnd.ts): any answer that
      doesn't give the plan closes it at once, if it is open (`live`) */
  held?: boolean;
  /** customers can open the store now, its plan aside: not closed by its merchant or staff, so an answer can close it */
  live?: boolean;
  /** what confirming it today gives: the last day the plan is paid for, and the days kept from the old plan */
  gives: { kind: PayKind; until: string; starts: string | null };
};
/** The same for a theme of the theme store (components/themePay.ts), with its name */
export type ThemeTransfer = Sent & { theme: string; themeName: { en: string; ar: string } };
/** The same for photo credits (components/photoCredits.ts): the photos of the pack */
export type CreditTransfer = Sent & { credits: number };
export type WaitingTransfer = PlanTransfer | ThemeTransfer | CreditTransfer;
/** GET /api/diwan/plan-requests */
export type WaitingTransfers = { rows: PlanTransfer[]; themes?: ThemeTransfer[]; credits?: CreditTransfer[] };
