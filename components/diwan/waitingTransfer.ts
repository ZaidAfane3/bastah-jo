import type { PayKind } from "../planPay";
import type { PlanId } from "../plans";

/** A merchant's CliQ transfer for a plan, waiting for staff to see the money (components/planPay.ts) */
export type WaitingTransfer = {
  id: string;
  shopId: string;
  shop: string | null;
  storeNumber: number | null;
  owner: string;
  /** staff suspended the store: said before its money is confirmed */
  suspended: boolean;
  plan: PlanId;
  amount: string;
  reference: string;
  sentAt: string;
  /** the store's plan now, and its last paid day */
  current: { plan: PlanId | null; paidUntil: string | null };
  /** what confirming it today gives: the last day the plan is paid for, and the days kept from the old plan */
  gives: { kind: PayKind; until: string; credit: number };
};
