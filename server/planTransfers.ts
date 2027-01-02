import type { PoolClient } from "pg";
import type { FoundPayment } from "@/components/diwan/foundPayment";
import { foldText } from "@/components/foldText";
import type { PlanId } from "@/components/plans";
import { latin } from "@/components/digits";
import { plainText } from "./crypto";
import { foldSql } from "./foldSql";
import { jordanDate } from "./jordanSql";

/* Bastah's own money is recorded once. Every way a payment is saved or changed goes through here, with one question and one
   lock, whatever page it comes from: "Mark as paid" (app/api/diwan/shops/[id]/payments), staff's answer to a merchant's
   transfer (app/api/diwan/plan-requests/[id], theme-requests/[id] for a theme, photo-credit-requests/[id] for photo credits) and a correction (app/api/diwan/payments/[id]):
   1. the store's row FOR UPDATE, then lockReference: one payment of a store, and one of a number, at a time;
   2. sameMoney: is it recorded already? Staff are asked, and pass over only the payments they were shown (`others`);
   3. recordPayment (or renumber, for a correction): the only places that write a payment's number. The database refuses a
      number twice (schema.ts payments_number) unless staff said it is other money (`repeats`);
   4. closeTransfer: the merchant's transfer and its payment are one from then on, and the payment has the number.
   How long the plan is then paid for is worked out in one place too: components/planPay.ts payMonths. */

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

/** Whether the last transfer a store sent for a plan was refused, with no plan paid since, as SQL (`shop`: the shops row) */
export const transferRefusedSql = (shop: string): string => `COALESCE((SELECT r.status = 'refused' AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.account_id = r.account_id AND p.created_at > r.decided_at AND NOT ${spentSql("p")}) FROM plan_requests r WHERE r.account_id = ${shop}.account_id ORDER BY r.id DESC LIMIT 1), false)`;

/** Whether a payment bought a theme or photo credits, as SQL (`pay`: the payments row): that money is spent, it gives no plan
    and nothing else */
export const spentSql = (pay: string): string => `(EXISTS (SELECT 1 FROM theme_purchases bought WHERE bought.payment_id = ${pay}.id) OR EXISTS (SELECT 1 FROM photo_credit_requests pack WHERE pack.payment_id = ${pay}.id))`;

/** A payment marked by hand is often dated a day or two before the merchant sends its number */
export const TWIN_DAYS = 3;

const NUMBER = foldReferenceSql("p.reference");
/** Whether another payment holds this number (`v`: a column), as SQL: then this one is saved as one that `repeats` it */
const takenSql = (v: string, not = "") => `(${foldReferenceSql(v)} <> '' AND EXISTS (SELECT 1 FROM payments p WHERE NOT p.repeats AND ${NUMBER} = ${foldReferenceSql(v)}${not}))`;
/* at most this many are asked about at a time; passed over, the others are asked about next */
const ASK_MAX = 5;

/** Money about to be recorded. `from`, `to`: the days it can have moved on (the same day when one is known) */
export type Money = { shop: string; amount: string; reference: string; from: string; to: string };

/** The payments that may be this money: every one with its number, of any store; and every one of this store with the same
    amount in the same days (TWIN_DAYS either side), whatever its way or number, as numbers are mistyped or left out. A
    payment that closed a merchant's transfer has that transfer's number and days too. `others`: payments staff were shown
    and said are other money. `only`: just that payment. `not`: the payment being corrected. The number's come first. */
export async function sameMoney(c: PoolClient, m: Money, { others = [], only = null, not = null }: { others?: string[]; only?: string | null; not?: string | null } = {}): Promise<FoundPayment[]> {
  const { rows } = await c.query(
    `SELECT * FROM (
       SELECT p.id, p.account_id <> $1 AS other, p.amount::text AS amount, p.paid_on::text AS paid_on, p.method, p.months, p.plan, ${spentSql("p")} AS spent,
              COALESCE(NULLIF(p.reference, ''), sent.reference, '') AS reference,
              CASE WHEN $3 <> '' AND ($3 = ${NUMBER} OR $3 = ANY(sent.numbers)) THEN 'number'
                   WHEN p.account_id = $1 AND p.amount = $2::numeric
                    AND LEAST(p.paid_on, sent.first) <= $5::date + $6::int AND GREATEST(p.paid_on, sent.last) >= $4::date - $6::int THEN 'amount' END AS why
         FROM payments p
         LEFT JOIN LATERAL (SELECT array_agg(${foldReferenceSql("q.reference")}) AS numbers, min(q.reference) AS reference, min(${jordanDate("q.created_at")}) AS first,
                                   max(${jordanDate("COALESCE(q.decided_at, q.created_at)")}) AS last
                              FROM (SELECT payment_id, reference, created_at, decided_at FROM plan_requests UNION ALL SELECT payment_id, reference, created_at, decided_at FROM theme_requests
                                    UNION ALL SELECT payment_id, reference, created_at, decided_at FROM photo_credit_requests) q
                             WHERE q.payment_id = p.id) sent ON true
        WHERE NOT p.id = ANY($7::bigint[]) AND ($8::bigint IS NULL OR p.id = $8::bigint) AND ($9::bigint IS NULL OR p.id <> $9::bigint)) x
      WHERE why IS NOT NULL
      ORDER BY (why = 'number') DESC, other, paid_on DESC, id DESC LIMIT ${ASK_MAX}`,
    [m.shop, m.amount, foldReference(m.reference), m.from, m.to, TWIN_DAYS, others, only, not],
  );
  return rows.map((p): FoundPayment => ({
    id: String(p.id), other: p.other === true, amount: String(p.amount), paidOn: String(p.paid_on), method: String(p.method), reference: String(p.reference),
    why: p.why as FoundPayment["why"], months: p.months == null ? null : Number(p.months), plan: (p.plan as string | null) ?? null, ...(p.spent === true ? { spent: true } : {}),
  }));
}

/** The payments staff were shown and said are other money, as a form sends them */
export const othersOf = (v: unknown): string[] => (Array.isArray(v) ? v.slice(0, 100).map(String).filter((id) => /^\d{1,18}$/.test(id)) : []);

/** Saves a payment, after sameMoney; its id. `note`: sealed */
export async function recordPayment(
  c: PoolClient,
  p: { shop: string; amount: string; method: string; reference: string; paidOn: string; staff: string; note: string; key?: string | null; months: number; plan: PlanId | null },
): Promise<string> {
  const { rows } = await c.query(
    `INSERT INTO payments (account_id, amount, method, reference, paid_on, marked_by, note, request_key, months, plan, repeats)
     SELECT $1::bigint, $2::numeric, $3::text, n.v, $5::date, $6::bigint, $7::text, $8::text, $9::int, $10::text, ${takenSql("n.v")} FROM (SELECT $4::text AS v) n RETURNING id`,
    [p.shop, p.amount, p.method, plainText(latin(p.reference)), p.paidOn, p.staff, p.note, p.key ?? null, p.months, p.plan],
  );
  return String(rows[0].id);
}

/** A payment's number, corrected or filled in after sameMoney */
export async function renumber(c: PoolClient, payment: string, reference: string): Promise<void> {
  await c.query(
    `UPDATE payments pay SET reference = n.v, repeats = CASE WHEN ${foldReferenceSql("pay.reference")} = ${foldReferenceSql("n.v")} THEN pay.repeats ELSE ${takenSql("n.v", " AND p.id <> pay.id")} END
       FROM (SELECT $2::text AS v) n WHERE pay.id = $1`,
    [payment, plainText(latin(reference))],
  );
}

/** The store's waiting transfer a payment recorded by hand is clearly the money of: the same number, or no number typed,
    by CliQ, the same amount and paid no earlier than TWIN_DAYS before it was sent. Null: none. The plan it asks for may
    be another than the payment gives: the caller closes it (closeTransfer) only when they are the same. One that is not
    clearly its money keeps waiting, and confirming it asks (sameMoney). */
export async function transferOf(c: PoolClient, p: { shop: string; amount: string; method: string; reference: string; paidOn: string }): Promise<{ id: string; plan: PlanId; reference: string } | null> {
  const { rows } = await c.query(
    `SELECT id, plan, reference FROM plan_requests
      WHERE account_id = $1 AND status = 'waiting'
        AND (($2 <> '' AND ${foldReferenceSql("reference")} = $2)
          OR ($2 = '' AND $3 = 'cliq' AND amount = $4::numeric AND $5::date >= ${jordanDate("created_at")} - $6::int))
        FOR UPDATE`,
    [p.shop, foldReference(p.reference), p.method, p.amount, p.paidOn, TWIN_DAYS],
  );
  return rows[0] ? { id: String(rows[0].id), plan: rows[0].plan as PlanId, reference: String(rows[0].reference) } : null;
}

/** Closes a transfer as received, with the payment that is its money; a payment kept with no number gets the transfer's
    (`version`: a correction open on it is told that it changed) */
export async function closeTransfer(c: PoolClient, transfer: { id: string; reference: string }, payment: string, staff: string, table: "plan_requests" | "theme_requests" | "photo_credit_requests" = "plan_requests"): Promise<void> {
  await c.query(`UPDATE ${table} SET status = 'received', decided_at = now(), decided_by = $2, payment_id = $3 WHERE id = $1`, [transfer.id, staff, payment]);
  const { rowCount } = await c.query(`UPDATE payments p SET version = p.version + 1 WHERE p.id = $1 AND ${NUMBER} = ''`, [payment]);
  if (rowCount) await renumber(c, payment, transfer.reference);
}
