import { dayNumberOfKey, dayNumberStart, jordanDayNumber, keyOfDayNumber } from "@/components/jordanTime";
import { EXTRA_DAYS_MAX, freeStart, noExtraDays, planClosed, type PlanId } from "@/components/plans";
import type { StorePlan } from "./plans";

/* Free days staff give one store, on its page in Diwan («أيام إضافية»; owner, 30 Dec 2026). They are a gift, not money:
   no payment is recorded and no sales figure of Bastah's changes. The one place that works out the new last day, for the
   panel that shows it and the save alike (app/api/diwan/shops/[id]/days):

   - A store with a plan: its last paid day (shops.plan_paid_until) moves. A store closed because its plan ended opens by
     itself (server/planEnd.ts), as after a payment.
   - A store with no plan, choosing one or paused for having none: its days to choose go on (shops.free_until,
     server/freeStart.ts) until the end of the new last day, and its orders start again by themselves.
   - The days count from its last day while that is still ahead, else from today: days given are always days to come.
   - Not for a plan with no last day, nor before the free orders are used: there is no day to move (noExtraDays). */

export type DaysGiven = {
  plan: PlanId | null;
  /** its last day as it was, and the new one ("2027-01-10", Jordan days) */
  from: string;
  until: string;
  /** without a plan: the last moment of the new last day (shops.free_until) */
  freeUntil: string | null;
  /** its last day had passed: the days count from today */
  fromToday: boolean;
  /** it was closed, or its orders paused, for want of these days, and customers can really buy again: "open again" is not
      said of a store that is suspended, closed by its merchant or never published */
  back: "store" | "orders" | null;
};

/** A whole number of days that may be given, or null */
export const daysOf = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,3}$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= EXTRA_DAYS_MAX ? n : null;
};

/** Where the plan's last day is now, as the form that gives days shows it and sends it back: another value says something
    changed meanwhile (another plan, a payment, or days given by somebody else) */
export const lastOf = (p: StorePlan, now = Date.now()): string | null => (p.given ? p.paidUntil : (freeStart(p.setting, p.row, 0, now)?.endsAt ?? null));

/** Whether customers can buy from the store once its plan allows it; the columns of a shops row it asks */
export const SELLS = `(status <> 'suspended' AND NOT paused AND published) AS sells`;

/** What `days` more give a store (`sells`: SELLS above), or why it can't have them */
export function giveDays(p: StorePlan, days: number, sells: boolean, now = Date.now()): DaysGiven | { why: "no-date" | "not-started" } {
  const free = freeStart(p.setting, p.row, 0, now);
  const why = noExtraDays({ given: p.given, paidUntil: p.paidUntil, freeEndsAt: free?.endsAt ?? null });
  if (why) return { why };
  const today = jordanDayNumber(now);
  const last = p.given ? dayNumberOfKey(p.paidUntil!)! : jordanDayNumber(Date.parse(free!.endsAt!));
  const to = Math.max(last, today) + days;
  const ended = p.given ? planClosed(p.row, keyOfDayNumber(today)) : free!.paused;
  return {
    plan: p.given ? p.plan : null,
    from: keyOfDayNumber(last),
    until: keyOfDayNumber(to),
    /* a second before midnight, so that it reads as that day wherever its time is shown */
    freeUntil: p.given ? null : new Date(dayNumberStart(to + 1) - 1_000).toISOString(),
    fromToday: last < today || ended,
    back: ended && sells ? (p.given ? "store" : "orders") : null,
  };
}
