import { JORDAN_TODAY, jordanDate } from "./jordanSql";

/* A store whose paid plan ended closes to its customers (owner, 29 Dec 2026: no free selling days): the one rule in SQL,
   the same as components/plans.ts planClosed. Asked each time a store is read, so it closes at midnight in Jordan with no
   job to run, and a recorded payment (a later paid-until date) opens it at once. Nothing is written on the store: his own
   choice to close or open it (shops.paused) stays his, and counts again as soon as the plan is paid.

   Every query that asks whether customers can open a store reads its pause through shutSql, so a store closed for its plan
   is the same to them as one its merchant closed: the same page, and the same things still working for who ordered before. */

/** Whether the transfer staff have not answered was sent by a shops row's last paid day, so it keeps the store open
    (components/plans.ts StorePlanRow sentInTime). Another sent in its place is a new
    row that keeps the first one's moment (server/planPay.ts askPlan), so correcting a number never closes the store.
    Whether one waits at all: server/planTransfers.ts transferWaitsSql. */
export const sentInTimeSql = (shop: string): string =>
  `EXISTS (SELECT 1 FROM plan_requests ends WHERE ends.account_id = ${shop}.account_id AND ends.status = 'waiting' AND ${jordanDate("ends.created_at")} <= ${shop}.plan_paid_until)`;

/** Whether a shops row is closed because its plan ended: its last paid day passed, no transfer sent by then waits for
    staff, and no other plan he paid for is about to start (server/nextPlan.ts). `shop`: the row's name in the query, never a value from outside. */
export const planClosedSql = (shop: string): string =>
  `COALESCE(${shop}.plan IS NOT NULL AND ${shop}.plan_paid_until < ${JORDAN_TODAY} AND ${shop}.next_plan IS NULL AND NOT ${sentInTimeSql(shop)}, false)`;

/** Whether a shops row is closed to customers: by its merchant, or because its plan ended */
export const shutSql = (shop: string): string => `(${shop}.paused OR ${planClosedSql(shop)})`;

/** Whether customers can open a shops row's store, its plan aside: published, and not closed by its merchant or by staff */
export const liveSql = (shop: string): string => `COALESCE(${shop}.published AND NOT ${shop}.paused AND ${shop}.status <> 'suspended', false)`;
