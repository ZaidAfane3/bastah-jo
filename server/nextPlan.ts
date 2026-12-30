import { storeToday } from "@/components/jordanTime";
import type { Gives } from "@/components/planPay";
import { isPlanId, nextPlanOf, planDayOf, type PlanId } from "@/components/plans";
import { db } from "./db";
import type { Reader } from "./settings";
import { inTransaction } from "./tickets";

/* Another plan paid for while one runs waits for it to end (owner, 30 Dec 2026; the rule: components/planPay.ts
   payOutcome). It is kept as the plan and its months, not as dates, so free days staff give or take back move it too. The
   sweep that runs every minute (server/freeStart.ts) starts it once the last paid day passed; the store stays open in
   that minute (server/planEnd.ts). */

type NextRow = { next_plan?: unknown; next_months?: unknown };
export const nextOf = (r: NextRow): { plan: PlanId; months: number } | null => (isPlanId(r.next_plan) ? { plan: r.next_plan, months: Number(r.next_months) || 1 } : null);

/** Saves what a payment gives on the store's row, which the caller holds locked: its plan now, or the one that waits */
export async function givePlan(c: Reader, shop: string, plan: PlanId, gives: Gives, months: number, today: string): Promise<void> {
  if (gives.starts) await c.query(`UPDATE shops SET next_plan = $2, next_months = $3 WHERE account_id = $1`, [shop, plan, months]);
  else
    await c.query(
      `UPDATE shops SET plan = $2, plan_paid_until = $3::date, plan_day = $5, plan_since = CASE WHEN plan IS DISTINCT FROM $2 THEN $4::date ELSE plan_since END, extra_days = 0 WHERE account_id = $1`,
      [shop, plan, gives.until, today, gives.planDay],
    );
}

/** What its line in the activity log says: the plan and date as they are now, and the plan that waits with its first day */
export const givenPlan = (before: { plan: PlanId | null; paidUntil: string | null }, plan: PlanId, gives: Gives) =>
  gives.starts ? { before, after: { ...before, nextPlan: plan, nextFrom: gives.starts } } : { before, after: { plan, paidUntil: gives.until } };

/** Starts every plan whose turn came. Gives how many. A store that fails doesn't stop the others. */
export async function startNextPlans(today = storeToday()): Promise<number> {
  const { rows } = await (await db()).query(`SELECT account_id FROM shops WHERE next_plan IS NOT NULL AND plan_paid_until < $1::date`, [today]);
  let started = 0;
  for (const { account_id: shop } of rows)
    try {
      await inTransaction(async (c) => {
        /* read again under the lock: a payment, free days or staff may have moved it */
        const { rows: [r] } = await c.query(`SELECT plan_paid_until::text AS until, plan_day, next_plan, next_months FROM shops WHERE account_id = $1 AND next_plan IS NOT NULL AND plan_paid_until < $2::date FOR UPDATE`, [shop, today]);
        const [last, planDay] = [r?.until as string, r?.plan_day == null ? null : Number(r.plan_day)];
        const next = r && nextPlanOf({ paidUntil: last, planDay, next: nextOf(r) });
        if (!next) return;
        await c.query(
          `UPDATE shops SET plan = $2, plan_since = $3::date, plan_paid_until = $4::date, plan_day = $5, extra_days = 0, next_plan = NULL, next_months = NULL WHERE account_id = $1`,
          [shop, next.plan, next.from, next.until, planDayOf(last, last, planDay)],
        );
        started++;
      });
    } catch (e) {
      console.error(`[next plan] store ${shop} could not start its paid plan:`, (e as Error)?.message ?? e);
    }
  return started;
}
