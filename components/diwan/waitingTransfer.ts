import type { PayKind, Receipt } from "../planPay";
import type { PlanId } from "../plans";

/* What every waiting transfer has: who sent it, how much and its number */
type Sent = {
  id: string;
  shopId: string;
  shop: string | null;
  storeNumber: number | null;
  owner: string;
  /** staff suspended the store: said before its money is confirmed */
  suspended: boolean;
  amount: string;
  reference: string;
  /** the receipt he uploaded (app/api/diwan/receipts); null: sent before receipts were asked for */
  receipt: (Receipt & { picture: boolean }) | null;
  sentAt: string;
  /** the store's plan now, and its last paid day */
  current: { plan: PlanId | null; paidUntil: string | null };
};
/** A merchant's CliQ transfer for a plan, waiting for staff to see the money (components/planPay.ts) */
export type PlanTransfer = Sent & {
  plan: PlanId;
  /** what confirming it today gives: the last day the plan is paid for, and the days kept from the old plan */
  gives: { kind: PayKind; until: string; credit: number };
};
/** The same for a theme of the theme store (components/themePay.ts), with its name */
export type ThemeTransfer = Sent & { theme: string; themeName: { en: string; ar: string } };
/** The same for photo credits (components/photoCredits.ts): the photos of the pack */
export type CreditTransfer = Sent & { credits: number };
export type WaitingTransfer = PlanTransfer | ThemeTransfer | CreditTransfer;
/** GET /api/diwan/plan-requests */
export type WaitingTransfers = { rows: PlanTransfer[]; themes?: ThemeTransfer[]; credits?: CreditTransfer[] };
