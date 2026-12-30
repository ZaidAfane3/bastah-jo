import { isPlanId, renewalOf, renewalStep, type PlansSetting } from "@/components/plans";
import { db } from "./db";
import { freePausedSql } from "./freeStart";
import { queueNoticeEmail, type NotifyKind } from "./notify";
import { JORDAN_TODAY } from "./jordanSql";
import { planClosedSql, sentInTimeSql } from "./planEnd";
import { transferWaitsSql } from "./planTransfers";
import { readSetting } from "./settings";
import { storeToday, jordanHour } from "@/components/jordanTime";

/* What a merchant is told near and past the last paid day of his plan (owner, 22 and 29 Dec 2026; until Bastah has a payment
   gateway, staff record each payment in Diwan). The rules are in components/plans.ts renewalOf, and the store closes by
   itself (server/planEnd.ts): nothing here closes or opens it.

   1. from `warnDays` days before the last paid day (Diwan, 3) to that day he is told every day, in the bell and by email;
   2. once it has passed the store is closed, and he is told so once;
   3. a recorded payment (a later paid-until date) opens the store again, and he is told of the payment.

   A plan with no paid-until date never ends. shops.plan_told keeps the last thing he was told, with the date it was about,
   so each is told once however many servers sweep.

   While staff have not answered his transfer for a plan (server/planTransfers.ts), he is never told to renew: 1 waits
   without being marked as told. A transfer sent by the last paid day keeps the store open, so at 2 he is told nothing; one
   sent later doesn't, and he is told that it is being checked. Refused, the next sweep tells him what is
   true then. */

/** Whether a shops row takes no new customer orders because of its plan: its free start's end or its plan's
    (server/plans.ts ordersPaused) */
export const ordersPausedSql = (s: PlansSetting, shop: string): string => `(COALESCE(${freePausedSql(s, shop)}, false) OR ${planClosedSql(shop)})`;

/** Whether a shops row's plan ends within the warning days, its last paid day included */
export const planEndingSql = (s: PlansSetting, shop: string): string =>
  `COALESCE(${shop}.plan IS NOT NULL AND ${shop}.plan_paid_until BETWEEN ${JORDAN_TODAY} AND ${JORDAN_TODAY} + ${Number(s.warnDays)} AND ${shop}.next_plan IS NULL, false)`;

/* the reminders go in the morning, not at midnight; that the store closed is told when it happens */
const FROM_HOUR = 9;

/** One sweep: every store whose plan is ending or ended gets today's notice, once. Gives how many were told. Their
    emails are queued: the caller then awaits notify.ts sendQueuedNotices. A store that fails doesn't stop the others. */
export async function sweepRenewals(now = new Date()): Promise<number> {
  const pool = await db();
  const s = await readSetting("plans", pool);
  const today = storeToday(now);
  const hour = jordanHour(now.getTime());
  const { rows } = await pool.query(
    `SELECT account_id, plan, plan_paid_until::text AS until, plan_told, ${transferWaitsSql("shops")} AS checking, ${sentInTimeSql("shops")} AS sent_in_time FROM shops
      WHERE plan IS NOT NULL AND next_plan IS NULL AND status <> 'suspended' AND plan_paid_until <= $1::date + $2::int`,
    [today, s.warnDays],
  );
  let told = 0;
  let failed = 0;
  for (const r of rows) {
    if (!isPlanId(r.plan)) continue;
    const renewal = renewalOf(s, { plan: r.plan, since: null, paidUntil: r.until, sentInTime: r.sent_in_time }, today);
    const checking = r.checking === true;
    const step = renewal && renewalStep(renewal, checking);
    if (!renewal || !step || (renewal.state === "ending" && hour < FROM_HOUR)) continue;
    const key = `${r.until} ${step}`;
    /* (told that the store closed before he sent the transfer: nothing new to tell) */
    if (r.plan_told === key || (checking && r.plan_told === `${r.until} closed`)) continue;
    const kind: NotifyKind = renewal.state === "ending" ? "planEnding" : "planClosed";
    const params = { plan: r.plan, days: Math.max(0, renewal.left), until: r.until, ...(checking ? { checking: 1 } : {}) };
    try {
      /* a payment recorded meanwhile moved the date, his transfer was sent or answered, or staff suspended the store:
         nothing is told then */
      const done = await pool.query(
        `WITH told AS (
           UPDATE shops SET plan_told = $2 WHERE account_id = $1 AND plan = $3 AND plan_paid_until = $4::date AND plan_told IS DISTINCT FROM $2 AND next_plan IS NULL AND status <> 'suspended' AND ${transferWaitsSql("shops")} = $7
           RETURNING account_id)
         INSERT INTO notifications (account_id, kind, params) SELECT account_id, $5, $6::jsonb FROM told RETURNING id`,
        [r.account_id, key, r.plan, r.until, kind, JSON.stringify(params), checking],
      );
      if (!done.rows.length) continue;
      /* by the time the email goes: the same plan and date, nothing newer told, and his transfer as it was */
      const still = async () =>
        (await pool.query(`SELECT 1 FROM shops WHERE account_id = $1 AND plan_told = $2 AND plan = $3 AND plan_paid_until = $4::date AND next_plan IS NULL AND status <> 'suspended' AND ${transferWaitsSql("shops")} = $5`, [r.account_id, key, r.plan, r.until, checking])).rows.length > 0;
      queueNoticeEmail({ accountId: String(r.account_id), kind, params, noticeId: String(done.rows[0].id), still });
      told++;
    } catch (e) {
      /* told in the next sweep; the database itself is down when a few fail: the sweep ends */
      if (++failed >= 5) throw e;
      console.error(`[plan renewals] store ${r.account_id} could not be told:`, (e as Error)?.message ?? e);
    }
  }
  return told;
}
