import type { PoolClient } from "pg";
import { foldText } from "@/components/foldText";
import { foldSql } from "./foldSql";
import { jordanDate } from "./jordanSql";

/* One transfer is never recorded as two payments: how a merchant's waiting CliQ transfer (plan_requests) and the payments
   staff recorded are told to be the same money. Used by Diwan's answer to a transfer (app/api/diwan/plan-requests/[id])
   and by "Mark as paid" (app/api/diwan/shops/[id]/payments). */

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

/** A payment marked by hand is often dated a day or two before the merchant sends its number */
export const TWIN_DAYS = 3;

/** A recorded payment that looks like the transfer's own money (`other`: another store's) */
export type Twin = { id: string; other: boolean; amount: string; paidOn: string; sameNumber: boolean };

/** The payment that may be this transfer: one with its number, whatever the store, or one of this store by CliQ, of the same amount,
    with no number, paid from TWIN_DAYS before it was sent on and not another transfer's already. This store's own first.
    `only`: just that payment. */
export async function findTwin(c: PoolClient, r: { shop: string; amount: string; reference: string; sentOn: string }, only: string | null = null): Promise<Twin | null> {
  const number = foldReferenceSql("p.reference");
  const { rows } = await c.query(
    `SELECT p.id, p.account_id <> $1 AS other, p.amount::text AS amount, p.paid_on::text AS paid_on, (${number} = $2) AS same_number
       FROM payments p
      WHERE ($6::bigint IS NULL OR p.id = $6::bigint)
        AND (($2 <> '' AND ${number} = $2)
          OR (p.account_id = $1 AND p.method = 'cliq' AND p.amount = $3::numeric AND ${number} = '' AND p.paid_on >= $4::date - $5::int
              AND NOT EXISTS (SELECT 1 FROM plan_requests q WHERE q.payment_id = p.id)))
      ORDER BY other, same_number DESC, p.paid_on DESC, p.id DESC LIMIT 1`,
    [r.shop, foldReference(r.reference), r.amount, r.sentOn, TWIN_DAYS, only],
  );
  const p = rows[0];
  return p ? { id: String(p.id), other: p.other === true, amount: String(p.amount), paidOn: p.paid_on, sameNumber: p.same_number === true && foldReference(r.reference) !== "" } : null;
}

/** A payment staff recorded by hand closes the store's waiting transfer when it is clearly its money: the same number,
    or no number typed, by CliQ, the same amount and paid no earlier than TWIN_DAYS before it was sent. Any other stays
    waiting. Gives back the transfer's id, null when none was closed. */
export async function closeRecorded(c: PoolClient, p: { shop: string; payment: string; amount: string; method: string; reference: string; paidOn: string; staff: string }): Promise<string | null> {
  const { rows } = await c.query(
    `UPDATE plan_requests SET status = 'received', decided_at = now(), decided_by = $2, payment_id = $3
      WHERE account_id = $1 AND status = 'waiting'
        AND (($4 <> '' AND ${foldReferenceSql("reference")} = $4)
          OR ($4 = '' AND $5 = 'cliq' AND amount = $6::numeric AND $7::date >= ${jordanDate("created_at")} - $8::int))
      RETURNING id`,
    [p.shop, p.staff, p.payment, foldReference(p.reference), p.method, p.amount, p.paidOn, TWIN_DAYS],
  );
  return rows[0] ? String(rows[0].id) : null;
}
