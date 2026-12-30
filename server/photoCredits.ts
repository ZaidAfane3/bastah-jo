import type { CreditKind, CreditLine } from "@/components/photoCredits";
import type { Reader } from "./settings";

/* The record of a store's photo credits (photo_credits): one line for every credit added, used or returned, with the
   balance after it. The balance is these lines added up and is kept nowhere else. Lines are only ever added, here: the
   database refuses to change or delete one, a balance under zero, and a second line for the same payment or for the same
   photo (schema.ts). */

/** The credits a store has now */
export const creditsOf = async (accountId: string, q: Reader): Promise<number> => Number((await q.query(`SELECT COALESCE(sum(amount), 0)::int AS n FROM photo_credits WHERE account_id = $1`, [accountId])).rows[0].n);

type NewLine = { account: string; amount: number } & ({ kind: Extract<CreditKind, "added">; request: string; staff: string } | { kind: Exclude<CreditKind, "added">; edit: string });

/** Writes a line inside the caller's transaction (`c`: its connection). One of a store at a time: the next waits until this
    one is kept, so two can't spend the same credit. False: he hasn't that many, and nothing is written. */
export async function creditLine(c: Reader, line: NewLine): Promise<boolean> {
  await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('photo-credits:' || $1::text, 0))`, [line.account]);
  const { rows } = await c.query(
    `INSERT INTO photo_credits (account_id, kind, amount, balance, edit_id, request_id, staff_id)
     SELECT $1::bigint, $2::text, $3::int, had.n + $3::int, $4::bigint, $5::bigint, $6::bigint
       FROM (SELECT COALESCE(sum(amount), 0)::int AS n FROM photo_credits WHERE account_id = $1::bigint) had WHERE had.n + $3::int >= 0 RETURNING id`,
    [line.account, line.kind, line.amount, "edit" in line ? line.edit : null, "request" in line ? line.request : null, "staff" in line ? line.staff : null],
  );
  return rows.length > 0;
}

export const LINES = 30;
/** His own lines, newest first (`before`: older than this one), and where the next ones start */
export async function creditLines(accountId: string, q: Reader, before: string | null = null): Promise<{ history: CreditLine[]; next: string | null }> {
  const { rows } = await q.query(`SELECT id, kind, amount, balance, created_at FROM photo_credits WHERE account_id = $1 AND ($2::bigint IS NULL OR id < $2::bigint) ORDER BY id DESC LIMIT ${LINES + 1}`, [accountId, before]);
  const history = rows.slice(0, LINES).map((r): CreditLine => ({ id: String(r.id), kind: r.kind as CreditKind, amount: Number(r.amount), balance: Number(r.balance), at: new Date(r.created_at as string).toISOString() }));
  return { history, next: rows.length > LINES ? history[history.length - 1].id : null };
}
