import type { EmailKind } from "@/components/diwan/emailKinds";
import { db } from "./db";

/* Keeps that an email of a store never went, for Diwan > Emails (server/emailTrouble.ts reads it): which kind, the order
   and why, never the address or the words. `ref` tells the emails of one kind apart: the same one failing again is one
   line, counted. Neither function ever throws or breaks what it is called from. */

export type EmailFailure = { accountId: string; kind: EmailKind; ref: string; orderId?: string | null; order?: number | null; /** Resend's answer; 0: none came; WAITED_TOO_LONG */ status: number };
type Q = { query: (sql: string, params?: unknown[]) => Promise<unknown> };

/** Resend's status in one of server/email.ts sendEmail's errors ("(422)"); 0: no answer */
export const statusOf = (e: unknown): number => Number(/\((\d{3})\)/.exec(String((e as Error)?.message ?? e))?.[1] ?? 0);

export async function noteEmailFailure(f: EmailFailure, q?: Q): Promise<void> {
  try {
    await (q ?? (await db())).query(
      `INSERT INTO email_failures (account_id, kind, ref, order_number, status)
       VALUES ($1, $2, $3, COALESCE($4::int, (SELECT number FROM store_orders WHERE id = $5::bigint AND account_id = $1)), $6)
       ON CONFLICT (account_id, kind, ref) DO UPDATE SET status = EXCLUDED.status, at = now(),
         tries = CASE WHEN email_failures.at < now() - interval '30 days' THEN 1 ELSE email_failures.tries + 1 END`,
      [f.accountId, f.kind, f.ref.slice(0, 120), f.order ?? null, f.orderId ?? null, f.status],
    );
  } catch (e) {
    console.error("[email] a failed email could not be noted for Diwan:", (e as Error)?.message ?? e);
  }
}

/** The same email went after all (tried again): its line goes */
export const emailWentAfterAll = (accountId: string, kind: EmailKind, ref: string, q?: Q): Promise<void> => emailsWentAfterAll(kind, [{ accountId, ref }], q);
/** The same for several of one kind */
export async function emailsWentAfterAll(kind: EmailKind, list: { accountId: string; ref: string }[], q?: Q): Promise<void> {
  try {
    await (q ?? (await db())).query(`DELETE FROM email_failures WHERE kind = $1 AND (account_id, ref) IN (SELECT * FROM unnest($2::bigint[], $3::text[]))`, [kind, list.map((x) => x.accountId), list.map((x) => x.ref.slice(0, 120))]);
  } catch (e) {
    console.error("[email] a sent email's old failure could not be cleared:", (e as Error)?.message ?? e);
  }
}
