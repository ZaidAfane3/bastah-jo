import type { AcceptedPayment, BastahPayment, PaidStatus, PaymentsAnswer } from "@/components/paidToBastah";
import { paymentNumber } from "@/components/paidToBastah";
import { isPlanId } from "@/components/plans";
import { THEME_NAMES } from "@/components/themeNames";
import { db } from "./db";
import { jordanDate } from "./jordanSql";
import { spentSql } from "./planTransfers";
import { sells } from "./photoCreditPay";
import { readSetting, type Reader } from "./settings";
import { storeNumberText } from "./storeNumber";
import { sentReceiptOf } from "./transferReceipts";

/* One store's own payments to Bastah (components/paidToBastah.ts), and the pop-up that tells him once that a CliQ
   transfer of his was confirmed, or refused. Every query names the signed-in account: nothing here takes a store from the page. */

/* more than anyone has: a plan paid each month for 40 years */
const MOST = 500;

/* every row of the list, in one shape. A confirmed transfer is its payment's row, with the receipt he sent with it; a payment kept with no
   number has the transfer's. Photo credits staff add or remove by hand are no payment (server/photoCredits.ts): never here.
   over: a refused one he paid later, or has the theme of, as on the payment page (server/planPay.ts
   and themePay.ts requestOf). $1: the account. */
const ROWS = `
  SELECT 'p' || p.id AS key, p.id::text AS payment, 'received' AS status, p.plan, p.months, tp.theme_id, pc.credits, p.amount::float8 AS amount, p.paid_on::text AS day, p.method,
         COALESCE(NULLIF(p.reference, ''), pc.reference, q.reference, '') AS reference, COALESCE(pc.receipt_id, q.receipt_id) AS receipt_id, '' AS reason, p.created_at AS at, false AS over
    FROM payments p LEFT JOIN theme_purchases tp ON tp.payment_id = p.id LEFT JOIN photo_credit_requests pc ON pc.payment_id = p.id
    LEFT JOIN LATERAL (SELECT r.reference, r.receipt_id FROM plan_requests r WHERE r.payment_id = p.id
                       UNION ALL SELECT r.reference, r.receipt_id FROM theme_requests r WHERE r.payment_id = p.id LIMIT 1) q ON true
   WHERE p.account_id = $1
  UNION ALL
  SELECT 'r' || r.id, NULL, r.status, r.plan, 1, NULL, NULL, r.amount::float8, ${jordanDate("r.created_at")}::text, 'cliq', r.reference, r.receipt_id, r.reason, r.created_at,
         r.status = 'refused' AND EXISTS (SELECT 1 FROM payments p WHERE p.account_id = r.account_id AND p.created_at > r.decided_at AND NOT ${spentSql("p")})
    FROM plan_requests r WHERE r.account_id = $1 AND r.status <> 'received'
  UNION ALL
  SELECT 't' || r.id, NULL, r.status, NULL, NULL, r.theme_id, NULL, r.amount::float8, ${jordanDate("r.created_at")}::text, 'cliq', r.reference, r.receipt_id, r.reason, r.created_at,
         r.status = 'refused' AND EXISTS (SELECT 1 FROM theme_purchases tp WHERE tp.account_id = r.account_id AND tp.theme_id = r.theme_id)
    FROM theme_requests r WHERE r.account_id = $1 AND r.status <> 'received'
  UNION ALL
  SELECT 'c' || r.id, NULL, r.status, NULL, NULL, NULL, r.credits, r.amount::float8, ${jordanDate("r.created_at")}::text, 'cliq', r.reference, r.receipt_id, r.reason, r.created_at,
         r.status = 'refused' AND EXISTS (SELECT 1 FROM photo_credit_requests o WHERE o.account_id = r.account_id AND o.id > r.id AND o.status = 'received')
    FROM photo_credit_requests r WHERE r.account_id = $1 AND r.status <> 'received'`;

type Row = { key: string; payment: string | null; status: string; plan: string | null; months: number | null; theme_id: string | null; credits: number | null; theme_name: { en?: string; ar?: string } | null; amount: number; day: string; method: string; reference: string; reason: string; over: boolean; receipt_public: string | null; receipt_name: string | null; receipt_mime: string | null };

function shown(r: Row): BastahPayment {
  const code = r.theme_id ? THEME_NAMES[r.theme_id] : undefined;
  const other = !!r.theme_id || r.credits !== null;
  const [en, ar] = [r.theme_name?.en || code?.en, r.theme_name?.ar || code?.ar];
  return {
    key: r.key,
    number: r.payment === null ? null : paymentNumber(r.payment),
    status: r.status as PaidStatus,
    /* a payment that bought a theme or photo credits gives no plan */
    plan: !other && isPlanId(r.plan) ? r.plan : null,
    months: other || !r.months ? null : Number(r.months),
    theme: r.theme_id ? { id: r.theme_id, en: en || ar || r.theme_id, ar: ar || en || r.theme_id } : null,
    credits: r.credits === null ? null : Number(r.credits),
    amount: Number(r.amount),
    day: r.day,
    method: r.method,
    reference: r.reference,
    receipt: sentReceiptOf(r),
    reason: String(r.reason ?? ""),
    ...(r.over ? { over: true as const } : {}),
  };
}

async function rowsOf(accountId: string, q: Reader, key: string | null = null): Promise<BastahPayment[]> {
  const { rows } = await q.query(
    `SELECT x.*, ct.name AS theme_name, f.public_id AS receipt_public, f.name AS receipt_name, f.mime AS receipt_mime
       FROM (${ROWS}) x LEFT JOIN catalog_themes ct ON ct.id = x.theme_id LEFT JOIN transfer_receipts f ON f.id = x.receipt_id
      WHERE $2::text IS NULL OR x.key = $2 ORDER BY x.day DESC, x.at DESC, x.key DESC LIMIT ${MOST}`,
    [accountId, key],
  );
  return (rows as Row[]).map(shown);
}

/** His payments to Bastah, newest first, with his store as the receipt names it */
export async function paymentsOf(accountId: string): Promise<PaymentsAnswer> {
  const on = await db();
  const [shop, payments, ai] = await Promise.all([on.query(`SELECT name, store_number FROM shops WHERE account_id = $1`, [accountId]), rowsOf(accountId, on), readSetting("photo_ai", on)]);
  /* no credits sold now: a refused transfer for some has nothing to send again */
  const said = sells(ai) ? payments : payments.map((p) => (p.credits !== null && p.status === "refused" ? { ...p, over: true as const } : p));
  return { store: { name: String(shop.rows[0]?.name ?? ""), number: storeNumberText(shop.rows[0]?.store_number) }, payments: said };
}

/** The oldest CliQ transfer of his that staff confirmed or refused and he was not told of, for a month after it; null: none.
    Told by the payment: the same transfer sent twice and answered as that one payment is told once. A refused one only while
    there is something to send again: not once he sent another, paid, or has the theme (ROWS, over), nor for photo credits
    while none are sold. */
export async function acceptedOf(accountId: string): Promise<AcceptedPayment | null> {
  const on = await db();
  const ai = await readSetting("photo_ai", on);
  const { rows } = await on.query(
    `SELECT x.*, s.plan AS now_plan, s.plan_paid_until::text AS until FROM (
       SELECT 'plan' AS kind, r.id::text AS id, r.payment_id::text AS payment, r.plan, r.decided_at, r.status = 'refused' AS refused, CASE WHEN r.status = 'refused' THEN 'r' || r.id ELSE 'p' || r.payment_id END AS key FROM plan_requests r
        WHERE r.account_id = $1 AND r.told_at IS NULL AND (r.status = 'received' OR r.status = 'refused' AND NOT EXISTS (SELECT 1 FROM plan_requests o WHERE o.account_id = r.account_id AND o.id > r.id))
       UNION ALL
       SELECT 'theme', r.id::text, r.payment_id::text, NULL, r.decided_at, r.status = 'refused', CASE WHEN r.status = 'refused' THEN 't' || r.id ELSE 'p' || r.payment_id END FROM theme_requests r
        WHERE r.account_id = $1 AND r.told_at IS NULL AND (r.status = 'received' OR r.status = 'refused' AND NOT EXISTS (SELECT 1 FROM theme_requests o WHERE o.account_id = r.account_id AND o.id > r.id AND o.theme_id = r.theme_id))
       UNION ALL
       SELECT 'credits', r.id::text, r.payment_id::text, NULL, r.decided_at, r.status = 'refused', CASE WHEN r.status = 'refused' THEN 'c' || r.id ELSE 'p' || r.payment_id END FROM photo_credit_requests r
        WHERE r.account_id = $1 AND r.told_at IS NULL AND (r.status = 'received' OR r.status = 'refused' AND $2::boolean AND NOT EXISTS (SELECT 1 FROM photo_credit_requests o WHERE o.account_id = r.account_id AND o.id > r.id))) x
       LEFT JOIN shops s ON s.account_id = $1
      WHERE (x.payment IS NOT NULL OR x.refused AND EXISTS (SELECT 1 FROM (${ROWS}) y WHERE y.key = x.key AND NOT y.over)) AND NOT EXISTS (SELECT 1 FROM plan_requests o WHERE o.payment_id = x.payment::bigint AND o.told_at IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM theme_requests o WHERE o.payment_id = x.payment::bigint AND o.told_at IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM photo_credit_requests o WHERE o.payment_id = x.payment::bigint AND o.told_at IS NOT NULL) AND x.decided_at > now() - interval '30 days' ORDER BY x.decided_at, x.kind LIMIT 1`,
    [accountId, sells(ai)],
  );
  const r = rows[0];
  const payment = r && (await rowsOf(accountId, on, String(r.key)))[0];
  if (!payment) return null;
  return { kind: r.kind as AcceptedPayment["kind"], id: String(r.id), until: !r.refused && r.kind === "plan" && r.now_plan === r.plan ? ((r.until as string | null) ?? null) : null, payment };
}

const REQUESTS: Record<AcceptedPayment["kind"], string> = { plan: "plan_requests", theme: "theme_requests", credits: "photo_credit_requests" };

/** The pop-up shows: never told of this one again. False: no answered transfer of his has this id. */
export async function accepted(accountId: string, kind: AcceptedPayment["kind"], id: string): Promise<boolean> {
  const { rowCount } = await (await db()).query(
    `UPDATE ${REQUESTS[kind]} SET told_at = COALESCE(told_at, now()) WHERE id = $2 AND account_id = $1 AND status IN ('received', 'refused')`,
    [accountId, id],
  );
  return !!rowCount;
}
