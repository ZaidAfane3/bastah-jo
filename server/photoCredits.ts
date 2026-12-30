import type { CreditKind, CreditLine } from "@/components/photoCredits";
import { seal } from "./crypto";
import type { Reader } from "./settings";

/* The record of a store's photo credits (photo_credits): one line for every credit added, used, returned or changed by
   staff, with the balance after it. The balance is these lines added up and is kept nowhere else. Lines are only ever added, here: the
   database refuses to change or delete one, a balance under zero, and a second line for the same payment or for the same
   photo (schema.ts). */

/** The credits a store has now */
export const creditsOf = async (accountId: string, q: Reader): Promise<number> => Number((await q.query(`SELECT COALESCE(sum(amount), 0)::int AS n FROM photo_credits WHERE account_id = $1`, [accountId])).rows[0].n);

type NewLine = { account: string; amount: number } & (
  | { kind: Extract<CreditKind, "added">; request: string; staff: string }
  | { kind: Extract<CreditKind, "used" | "returned">; edit: string }
  | { kind: Extract<CreditKind, "adjusted">; staff: string; reason: string }
);

/* one change of a store's credits at a time, until the caller's transaction ends (taking it again in the same one is free) */
const lock = (c: Reader, account: string) => c.query(`SELECT pg_advisory_xact_lock(hashtextextended('photo-credits:' || $1::text, 0))`, [account]);

/** Writes a line inside the caller's transaction (`c`: its connection). One of a store at a time: the next waits until this
    one is kept, so two can't spend the same credit. False: he hasn't that many, and nothing is written. */
export async function creditLine(c: Reader, line: NewLine): Promise<boolean> {
  await lock(c, line.account);
  const { rows } = await c.query(
    `INSERT INTO photo_credits (account_id, kind, amount, balance, edit_id, request_id, staff_id, reason)
     SELECT $1::bigint, $2::text, $3::int, had.n + $3::int, $4::bigint, $5::bigint, $6::bigint, $7::text
       FROM (SELECT COALESCE(sum(amount), 0)::int AS n FROM photo_credits WHERE account_id = $1::bigint) had WHERE had.n + $3::int >= 0 RETURNING id`,
    [line.account, line.kind, line.amount, "edit" in line ? line.edit : null, "request" in line ? line.request : null, "staff" in line ? line.staff : null, "reason" in line ? seal(line.reason) : null],
  );
  return rows.length > 0;
}

/** Credits staff add or remove by hand, inside the caller's transaction. `was`: the balance they were shown; another one now
    ("changed"), or more to remove than he has ("too-few"): nothing is written, and `balance` is what he has. */
export async function adjustCredits(c: Reader, o: { account: string; change: number; was: number; staff: string; reason: string }): Promise<{ result: "ok" | "changed" | "too-few"; balance: number }> {
  await lock(c, o.account);
  const balance = await creditsOf(o.account, c);
  if (balance + o.change < 0) return { result: "too-few", balance };
  if (balance !== o.was) return { result: "changed", balance };
  if (!(await creditLine(c, { account: o.account, kind: "adjusted", amount: o.change, staff: o.staff, reason: o.reason }))) return { result: "too-few", balance };
  return { result: "ok", balance: balance + o.change };
}

export const LINES = 30;
/** His own lines, without the staff member or the reason, newest first (`before`: older than this one), and where the next ones start */
export async function creditLines(accountId: string, q: Reader, before: string | null = null): Promise<{ history: CreditLine[]; next: string | null }> {
  const { rows } = await q.query(`SELECT id, kind, amount, balance, created_at FROM photo_credits WHERE account_id = $1 AND ($2::bigint IS NULL OR id < $2::bigint) ORDER BY id DESC LIMIT ${LINES + 1}`, [accountId, before]);
  const history = rows.slice(0, LINES).map((r): CreditLine => ({ id: String(r.id), kind: r.kind as CreditKind, amount: Number(r.amount), balance: Number(r.balance), at: new Date(r.created_at as string).toISOString() }));
  return { history, next: rows.length > LINES ? history[history.length - 1].id : null };
}
