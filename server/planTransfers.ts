import type { PoolClient } from "pg";
import type { FoundPayment } from "@/components/diwan/foundPayment";
import { foldText } from "@/components/foldText";
import type { PlanId } from "@/components/plans";
import { foldSql } from "./foldSql";
import { jordanDate } from "./jordanSql";

/* One transfer is never recorded as two payments: how a merchant's waiting CliQ transfer (plan_requests for a plan,
   theme_requests for a theme) and the payments staff recorded are told to be the same money. Used by Diwan's answer to a
   transfer (app/api/diwan/plan-requests/[id] and theme-requests/[id]) and by "Mark as paid"
   (app/api/diwan/shops/[id]/payments). */

/* the same number is typed in Arabic or English digits, in groups, with dashes, or pasted with invisible marks: spaces,
   every dash and what foldText leaves of the invisible marks are dropped too */
const GAPS = "[\\s\\u00ad\\u2010-\\u2015\\u2028-\\u202e\\u2060-\\u206f\\u2212\\ufeff-]";
const GAPS_RE = new RegExp(GAPS, "g");
/** A transfer's number for comparing; "": nothing to compare (empty, or only dashes) */
export const foldReference = (v: string | null | undefined): string => foldText(v ?? "").replace(GAPS_RE, "");
/** The same in SQL (`col`: only a column's name) */
export const foldReferenceSql = (col: string): string => `regexp_replace(${foldSql(`COALESCE(${col}, '')`)}, '${GAPS}', '', 'g')`;

/** One payment with this number at a time, whatever the store: two staff confirming one number for two stores wait for
    each other, and the second sees the first one's payment. Taken after the store's row (FOR UPDATE), never before it. */
export async function lockReference(c: PoolClient, folded: string): Promise<void> {
  if (folded) await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('payment-reference:' || $1::text, 0))`, [folded]);
}

/** Whether a store has a transfer staff have not answered yet, as SQL (`shop`: the shops row) */
export const transferWaitsSql = (shop: string): string => `EXISTS (SELECT 1 FROM plan_requests waits WHERE waits.account_id = ${shop}.account_id AND waits.status = 'waiting')`;

/** Whether a payment bought a theme, as SQL (`pay`: the payments row): that money is spent, it gives no plan and no other
    theme */
export const boughtThemeSql = (pay: string): string => `EXISTS (SELECT 1 FROM theme_purchases bought WHERE bought.payment_id = ${pay}.id)`;

/** A payment marked by hand is often dated a day or two before the merchant sends its number */
export const TWIN_DAYS = 3;

/* this store's best match and another store's: the ones with the same number first, this store's before the other's */
const FOUND = `p.id, p.account_id <> $1 AS other, p.amount::text AS amount, p.paid_on::text AS paid_on, p.months, p.plan, ${boughtThemeSql("p")} AS theme`;
const foundOf = (rows: Record<string, unknown>[]): FoundPayment[] =>
  rows
    .map((p): FoundPayment => ({ id: String(p.id), other: p.other === true, amount: String(p.amount), paidOn: String(p.paid_on), why: p.why as FoundPayment["why"], months: p.months == null ? null : Number(p.months), plan: (p.plan as string | null) ?? null, ...(p.theme === true ? { theme: true } : {}) }))
    .sort((a, b) => Number(b.why === "number") - Number(a.why === "number") || Number(a.other) - Number(b.other));

/* the payment `p` has this number: typed with it, or sent by the merchant in the transfer it closed (staff often leave the
   number out, and the transfer keeps it) */
const itsRequest = (is: string): string => `EXISTS (SELECT 1 FROM (SELECT payment_id, reference FROM plan_requests UNION ALL SELECT payment_id, reference FROM theme_requests) sent WHERE sent.payment_id = p.id AND ${foldReferenceSql("sent.reference")} ${is})`;
const hasNumber = (arg: string): string => `(${arg} <> '' AND (${foldReferenceSql("p.reference")} = ${arg} OR ${itsRequest(`= ${arg}`)}))`;

/** The payments that may be this transfer: one with its number, of this store and of another (another store's use of the
    number is always told), or one of this store by CliQ, of the same amount, with no number, paid from TWIN_DAYS before
    it was sent on and not another transfer's already. At most one of this store and one of another. `only`: just that
    payment. */
export async function findTwins(c: PoolClient, r: { shop: string; amount: string; reference: string; sentOn: string }, only: string | null = null): Promise<FoundPayment[]> {
  const number = foldReferenceSql("p.reference");
  const { rows } = await c.query(
    `SELECT DISTINCT ON (other) x.* FROM (
       SELECT ${FOUND}, CASE WHEN ${hasNumber("$2")} THEN 'number' ELSE 'no-number' END AS why
         FROM payments p
        WHERE ($6::bigint IS NULL OR p.id = $6::bigint)
          AND (${hasNumber("$2")}
            OR (p.account_id = $1 AND p.method = 'cliq' AND p.amount = $3::numeric AND ${number} = '' AND p.paid_on >= $4::date - $5::int
                AND NOT EXISTS (SELECT 1 FROM plan_requests q WHERE q.payment_id = p.id) AND NOT ${boughtThemeSql("p")}))) x
      ORDER BY other, (why = 'number') DESC, paid_on DESC, id DESC`,
    [r.shop, foldReference(r.reference), r.amount, r.sentOn, TWIN_DAYS, only],
  );
  return foundOf(rows);
}

/** A payment staff record by hand */
type ByHand = { shop: string; payment: string; amount: string; method: string; reference: string; paidOn: string };

/** The payments recorded already that may be the one just recorded by hand (`payment`, left out): one with its number,
    whatever its date or store; with a number typed, a CliQ payment of the same amount and date that has none; one with
    the same amount, method, date and reference; or, by CliQ with no number typed,
    a merchant's transfer of the same amount that staff confirmed, when this one is dated from TWIN_DAYS before it was
    sent to TWIN_DAYS after it was confirmed. At most one of this store and one of another. */
export async function findRecorded(c: PoolClient, p: ByHand): Promise<FoundPayment[]> {
  const number = foldReferenceSql("p.reference");
  const { rows } = await c.query(
    `SELECT DISTINCT ON (other) x.* FROM (
       SELECT ${FOUND}, CASE WHEN ${hasNumber("$5")} THEN 'number' WHEN $5 <> '' THEN 'no-number' WHEN p.method = $4 AND p.paid_on = $6::date AND ${number} = '' THEN 'same' ELSE 'confirmed' END AS why
         FROM payments p
        WHERE p.id <> $2
          AND (${hasNumber("$5")}
            OR ($5 <> '' AND $4 = 'cliq' AND p.account_id = $1 AND p.amount = $3::numeric AND p.method = $4 AND p.paid_on = $6::date
                AND ${number} = '' AND NOT ${itsRequest("<> ''")})
            OR ($5 = '' AND p.account_id = $1 AND p.amount = $3::numeric AND p.method = $4
                AND ((p.paid_on = $6::date AND ${number} = '')
                  OR ($4 = 'cliq' AND EXISTS (SELECT 1 FROM (SELECT payment_id, status, created_at, decided_at FROM plan_requests
                                                             UNION ALL SELECT payment_id, status, created_at, decided_at FROM theme_requests) q
                      WHERE q.payment_id = p.id AND q.status = 'received'
                        AND $6::date BETWEEN ${jordanDate("q.created_at")} - $7::int AND ${jordanDate("q.decided_at")} + $7::int))))) ) x
      ORDER BY other, (why = 'number') DESC, paid_on DESC, id DESC`,
    [p.shop, p.payment, p.amount, p.method, foldReference(p.reference), p.paidOn, TWIN_DAYS],
  );
  return foundOf(rows);
}

/** The store's waiting transfer a payment recorded by hand is clearly the money of: the same number, or no number typed,
    by CliQ, the same amount and paid no earlier than TWIN_DAYS before it was sent. Null: none. The plan it asks for may
    be another than the payment gives: the caller closes it (closeTransfer) only when they are the same. */
export async function transferOf(c: PoolClient, p: ByHand): Promise<{ id: string; plan: PlanId } | null> {
  const { rows } = await c.query(
    `SELECT id, plan FROM plan_requests
      WHERE account_id = $1 AND status = 'waiting'
        AND (($2 <> '' AND ${foldReferenceSql("reference")} = $2)
          OR ($2 = '' AND $3 = 'cliq' AND amount = $4::numeric AND $5::date >= ${jordanDate("created_at")} - $6::int))
        FOR UPDATE`,
    [p.shop, foldReference(p.reference), p.method, p.amount, p.paidOn, TWIN_DAYS],
  );
  return rows[0] ? { id: String(rows[0].id), plan: rows[0].plan as PlanId } : null;
}

/** Closes a transfer as received, with the payment that is its money */
export async function closeTransfer(c: PoolClient, id: string, payment: string, staff: string, table: "plan_requests" | "theme_requests" = "plan_requests"): Promise<void> {
  await c.query(`UPDATE ${table} SET status = 'received', decided_at = now(), decided_by = $2, payment_id = $3 WHERE id = $1`, [id, staff, payment]);
}
