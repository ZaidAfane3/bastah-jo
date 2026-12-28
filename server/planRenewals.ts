import { isPlanId, renewalOf, renewalStep, type PlansSetting } from "@/components/plans";
import { db } from "./db";
import { freePausedSql } from "./freeStart";
import { queueNoticeEmail, type NotifyKind } from "./notify";
import { JORDAN_TODAY, jordanMoment } from "./jordanSql";
import { transferWaitsSql } from "./planTransfers";
import { readSetting } from "./settings";
import { storeToday, jordanHour } from "@/components/jordanTime";

/* A paid plan near and past its last paid day (owner, 22 Dec 2026; until Bastah has a payment gateway, staff record each
   payment in Diwan). The rules are in components/plans.ts renewalOf:

   1. from `warnDays` days before the last paid day (Diwan, 3) he is told every day, in the bell and by email;
   2. after it the store keeps selling for `graceDays` days (Diwan, 7): he is told on the first day and again every day of
      the last `warnDays`;
   3. then new customer orders pause, as at the end of the free start, and he is told once;
   4. a recorded payment (a later paid-until date) starts orders again at once.

   With Diwan's `overdue` set to "notice" or "basic" nothing pauses: he is told once that the paid time ended. A plan with
   no paid-until date is never late. shops.plan_told keeps the last thing he was told, with the date it was about, so each
   is told once however many servers sweep.

   While staff have not answered his transfer for a plan (server/planTransfers.ts), he is never told to renew: 1 and 2 wait
   without being marked as told, and at 3 he is told that the transfer is being checked. Refused or taken back, the next
   sweep tells him what is true then. */

/** Whether a shops row's orders are paused because its paid time ended, as SQL (the same rule as renewalOf). Only numbers
    go into the text. */
const planPausedSql = (s: PlansSetting, shop: string): string =>
  s.overdue === "pause" ? `COALESCE(${shop}.plan IS NOT NULL AND ${shop}.plan_paid_until + ${Number(s.graceDays)} < ${JORDAN_TODAY}, false)` : "false";

/** Whether a shops row's new customer orders are paused, by its free start or its plan's end (server/plans.ts ordersPaused) */
export const ordersPausedSql = (s: PlansSetting, shop: string): string => `(COALESCE(${freePausedSql(s, shop)}, false) OR ${planPausedSql(s, shop)})`;

/** When a shops row's orders paused, as SQL, for a row they are paused on: the end of its days to choose a plan, or the
    start (in Jordan) of the first day after its paid plan's late days. Only numbers go into the text. */
export const pausedSinceSql = (s: PlansSetting, shop: string): string =>
  `(CASE WHEN ${shop}.plan IS NULL THEN ${shop}.free_used_at + make_interval(hours => ${Number(s.chooseDays) * 24})
         ELSE ${jordanMoment(`${shop}.plan_paid_until + ${Number(s.graceDays) + 1}`)} END)`;

/** Whether a shops row's plan ends within the warning days, its last paid day included */
export const planEndingSql = (s: PlansSetting, shop: string): string =>
  `COALESCE(${shop}.plan IS NOT NULL AND ${shop}.plan_paid_until BETWEEN ${JORDAN_TODAY} AND ${JORDAN_TODAY} + ${Number(s.warnDays)}, false)`;

/* the reminders go in the morning, not at midnight; a pause is told when it happens */
const FROM_HOUR = 9;
const KINDS: Record<"ending" | "late" | "paused", NotifyKind> = { ending: "planEnding", late: "planLate", paused: "planPaused" };

/** One sweep: every store whose plan is ending, late or paused gets today's notice, once. Gives how many were told. Their
    emails are queued: the caller then awaits notify.ts sendQueuedNotices. A store that fails doesn't stop the others. */
export async function sweepRenewals(now = new Date()): Promise<number> {
  const pool = await db();
  const s = await readSetting("plans", pool);
  const today = storeToday(now);
  const hour = jordanHour(now.getTime());
  const { rows } = await pool.query(
    `SELECT account_id, plan, plan_paid_until::text AS until, plan_told, ${transferWaitsSql("shops")} AS checking FROM shops
      WHERE plan IS NOT NULL AND status <> 'suspended' AND plan_paid_until <= $1::date + $2::int`,
    [today, s.warnDays],
  );
  let told = 0;
  let failed = 0;
  for (const r of rows) {
    if (!isPlanId(r.plan)) continue;
    const renewal = renewalOf(s, { plan: r.plan, since: null, paidUntil: r.until }, today);
    const step = renewal && renewalStep(s, renewal);
    if (!renewal || !step || (renewal.state !== "paused" && hour < FROM_HOUR)) continue;
    const checking = r.checking === true;
    if (checking && renewal.state !== "paused") continue;
    const plain = `${r.until} ${step}`;
    const key = checking ? `${plain} checking` : plain;
    /* (told that orders paused before he sent the transfer: nothing new to tell) */
    if (r.plan_told === key || (checking && r.plan_told === plain)) continue;
    const kind = KINDS[renewal.state];
    const params = { plan: r.plan, days: Math.max(0, renewal.left), until: r.until, ...(renewal.stopsOn ? { stops: renewal.stopsOn } : {}), ...(checking ? { checking: 1 } : {}) };
    try {
      /* a payment recorded meanwhile moved the date, his transfer was sent or answered, or staff suspended the store:
         nothing is told then */
      const done = await pool.query(
        `WITH told AS (
           UPDATE shops SET plan_told = $2 WHERE account_id = $1 AND plan = $3 AND plan_paid_until = $4::date AND plan_told IS DISTINCT FROM $2 AND status <> 'suspended' AND ${transferWaitsSql("shops")} = $7
           RETURNING account_id)
         INSERT INTO notifications (account_id, kind, params) SELECT account_id, $5, $6::jsonb FROM told RETURNING id`,
        [r.account_id, key, r.plan, r.until, kind, JSON.stringify(params), checking],
      );
      if (!done.rows.length) continue;
      /* by the time the email goes: the same plan and date, nothing newer told, and his transfer as it was */
      const still = async () =>
        (await pool.query(`SELECT 1 FROM shops WHERE account_id = $1 AND plan_told = $2 AND plan = $3 AND plan_paid_until = $4::date AND status <> 'suspended' AND ${transferWaitsSql("shops")} = $5`, [r.account_id, key, r.plan, r.until, checking])).rows.length > 0;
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
