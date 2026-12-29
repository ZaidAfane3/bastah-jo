import { JORDAN_TODAY, jordanDate } from "./jordanSql";

/* A store whose paid plan ended closes to its customers (owner, 29 Dec 2026: no free selling days): the one rule in SQL,
   the same as components/plans.ts planClosed. Asked each time a store is read, so it closes at midnight in Jordan with no
   job to run, and a recorded payment (a later paid-until date) opens it at once. Nothing is written on the store: his own
   choice to close or open it (shops.paused) stays his, and counts again as soon as the plan is paid.

   Every query that asks whether customers can open a store reads its pause through shutSql, so a store closed for its plan
   is the same to them as one its merchant closed: the same page, and the same things still working for who ordered before. */

/* the transfer staff have not answered (one at a time for a store), and the Jordan day he sent it. One taken back is
   deleted and sent again as new, so it counts from the day it was sent again */
const waiting = (shop: string) => `FROM plan_requests ends WHERE ends.account_id = ${shop}.account_id AND ends.status = 'waiting'`;
/** The Jordan day a shops row's waiting transfer was sent ("2026-12-31"), or null: components/plans.ts StorePlanRow transferOn */
export const transferOnSql = (shop: string): string => `(SELECT min(${jordanDate("ends.created_at")})::text ${waiting(shop)})`;

/** Whether a shops row is closed because its plan ended: its last paid day passed, and no transfer sent by then waits for
    staff. `shop`: the row's name in the query, never a value from outside. */
export const planClosedSql = (shop: string): string =>
  `COALESCE(${shop}.plan IS NOT NULL AND ${shop}.plan_paid_until < ${JORDAN_TODAY} AND NOT EXISTS (SELECT 1 ${waiting(shop)} AND ${jordanDate("ends.created_at")} <= ${shop}.plan_paid_until), false)`;

/** Whether a shops row is closed to customers: by its merchant, or because its plan ended */
export const shutSql = (shop: string): string => `(${shop}.paused OR ${planClosedSql(shop)})`;
