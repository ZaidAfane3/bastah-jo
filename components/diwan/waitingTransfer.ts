import type { PayKind } from "../planPay";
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
  sentAt: string;
  /** the store's plan now, and its last paid day */
  current: { plan: PlanId | null; paidUntil: string | null };
};
/** A merchant's CliQ transfer for a plan, waiting for staff to see the money (components/planPay.ts) */
export type PlanTransfer = Sent & {
  plan: PlanId;
  /** the store's last paid day has passed: answered first */
  ended?: boolean;
  /** what confirming it today gives: the last day the plan is paid for, and the days kept from the old plan */
  gives: { kind: PayKind; until: string; credit: number };
};
/** The same for a theme of the theme store (components/themePay.ts), with its name */
export type ThemeTransfer = Sent & { theme: string; themeName: { en: string; ar: string } };
export type WaitingTransfer = PlanTransfer | ThemeTransfer;
/** GET /api/diwan/plan-requests */
export type WaitingTransfers = { rows: PlanTransfer[]; themes?: ThemeTransfer[] };
