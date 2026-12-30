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
   - Not for a plan with no last day, nor before the free orders are used: there is no day to move (noExtraDays).
   - Not while the store is open only because its transfer is checked (server/planEnd.ts): the renewed month goes on from the
     old last day, so days counted from today would also give away the days it waited. The transfer is answered first.
   - Given by mistake, they can be taken back (owner, 30 Dec 2026): never more than were given, so no day he paid for goes,
     and never to before today. The merchant is not told (owner). */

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

/** A whole number of days that may be taken back: as many as were given, in one or several times */
export const daysBackOf = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,5}$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 99_999 ? n : null;
};

/** Whether customers can buy from the store once its plan allows it; the columns of a shops row it asks */
export const SELLS = `(status <> 'suspended' AND NOT paused AND published) AS sells`;

/** What `days` more give a store (`sells`: SELLS above), or why it can't have them */
export function giveDays(p: StorePlan, days: number, sells: boolean, now = Date.now()): DaysGiven | { why: "no-date" | "not-started" | "waiting" } {
  const free = freeStart(p.setting, p.row, 0, now);
  const why = noExtraDays({ given: p.given, paidUntil: p.paidUntil, freeEndsAt: free?.endsAt ?? null });
  if (why) return { why };
  const today = jordanDayNumber(now);
  const last = p.given ? dayNumberOfKey(p.paidUntil!)! : jordanDayNumber(Date.parse(free!.endsAt!));
  const to = Math.max(last, today) + days;
  const ended = p.given ? planClosed(p.row, keyOfDayNumber(today)) : free!.paused;
  if (p.given && last < today && !ended) return { why: "waiting" };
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

export type DaysTaken = {
  plan: PlanId | null;
  from: string;
  until: string;
  /** without a plan: the last moment of the new last day (shops.free_until), or null when no given day is left */
  freeUntil: string | null;
  /** the new last day is today, and customers can buy now: what stops when it ends */
  ends: "store" | "orders" | null;
};

/** The most days that can be taken back now: those given that are still to come. `extra`: shops.extra_days (a store with
    no plan has them in its own date: whatever is past its days to choose was given) */
export function mostBack(p: StorePlan, extra: number, now = Date.now()): number {
  const today = jordanDayNumber(now);
  if (p.given) return p.paidUntil ? Math.max(0, Math.min(extra, dayNumberOfKey(p.paidUntil)! - today)) : 0;
  const free = freeStart(p.setting, p.row, 0, now);
  if (!free?.endsAt || free.paused) return 0;
  return Math.max(0, jordanDayNumber(Date.parse(free.endsAt)) - Math.max(today, ownEnd(p, now)));
}

/* the day a store with no plan would have had to choose one by, had it been given none */
const ownEnd = (p: StorePlan, now: number): number => jordanDayNumber(Date.parse(freeStart(p.setting, { ...p.row, freeUntil: null }, 0, now)!.endsAt!));

/** What taking `days` of them back leaves the store, or that it has fewer (`most`) */
export function takeDays(p: StorePlan, days: number, extra: number, sells: boolean, now = Date.now()): DaysTaken | { why: "too-many"; most: number } {
  const most = mostBack(p, extra, now);
  if (days > most) return { why: "too-many", most };
  const today = jordanDayNumber(now);
  const last = p.given ? dayNumberOfKey(p.paidUntil!)! : jordanDayNumber(Date.parse(lastOf(p, now)!));
  const to = last - days;
  return {
    plan: p.given ? p.plan : null,
    from: keyOfDayNumber(last),
    until: keyOfDayNumber(to),
    freeUntil: p.given || to === ownEnd(p, now) ? null : new Date(dayNumberStart(to + 1) - 1_000).toISOString(),
    /* another plan he paid for starts the day after (server/nextPlan.ts): nothing stops */
    ends: to === today && sells && !p.row.next ? (p.given ? "store" : "orders") : null,
  };
}
