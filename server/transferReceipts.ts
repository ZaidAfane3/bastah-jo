import type { Receipt, SentReceipt } from "@/components/planPay";
import { seal, sealBytes } from "./crypto";
import { db } from "./db";
import type { CheckedFile } from "./documents";
import { storageFull } from "./media";
import type { Reader } from "./settings";
import { inTransaction } from "./tickets";

/* The receipt of a CliQ transfer a merchant sent Bastah for a plan, a theme or photo credits (owner, 30 Dec 2026): he uploads it on the
   payment page, then sends his request with it (server/planPay.ts askPlan, server/themePay.ts askTheme,
   server/photoCreditPay.ts askCredits). Kept encrypted in
   its own row, under a random public code, and only ever served to staff (app/api/diwan/receipts) and to the merchant who
   uploaded it (app/api/plan/receipt/[id]).
   One no request names is let go after KEEP_HOURS: he closed the page, or sent another in its place. */

/** How long a receipt waits for its request */
export const KEEP_HOURS = 24;
/** Receipts one account keeps that no request names; the oldest goes for a new one */
export const LOOSE = 5;

/** A receipt's address: its random code, never its counting number */
export const receiptId = (v: unknown): string | null => (typeof v === "string" && /^[0-9a-f]{64}$/.test(v) ? v : null);

const LOOSE_SQL = `NOT EXISTS (SELECT 1 FROM plan_requests p WHERE p.receipt_id = t.id) AND NOT EXISTS (SELECT 1 FROM theme_requests h WHERE h.receipt_id = t.id)
  AND NOT EXISTS (SELECT 1 FROM photo_credit_requests c WHERE c.receipt_id = t.id)`;

/** Keeps one receipt. "storage-full": the platform has no room (server/media.ts) */
export const keepReceipt = (accountId: string, name: string, file: CheckedFile): Promise<Receipt | "storage-full"> =>
  inTransaction(async (c) => {
    /* one upload at a time per account, and never beside a request being sent (it holds the same row): a receipt is not let
       go while a request takes it */
    await c.query(`SELECT 1 FROM shops WHERE account_id = $1 FOR UPDATE`, [accountId]);
    await c.query(
      `DELETE FROM transfer_receipts t WHERE t.account_id = $1 AND ${LOOSE_SQL}
          AND t.id NOT IN (SELECT t.id FROM transfer_receipts t WHERE t.account_id = $1 AND ${LOOSE_SQL} ORDER BY t.id DESC LIMIT ${LOOSE - 1})`,
      [accountId],
    );
    if (await storageFull(c, file.size)) return "storage-full" as const;
    const { rows } = await c.query(`INSERT INTO transfer_receipts (account_id, name, mime, bytes, data) VALUES ($1, $2, $3, $4, $5) RETURNING public_id`, [accountId, seal(name), file.mime, file.size, sealBytes(file.bytes)]);
    return { id: String(rows[0].public_id), name };
  });

/** The row of a receipt of his own, for his request; null: another store's, or let go */
export async function ownReceipt(accountId: string, id: string, q: Reader): Promise<string | null> {
  const { rows } = await q.query(`SELECT id FROM transfer_receipts WHERE account_id = $1 AND public_id = $2`, [accountId, id]);
  return rows.length ? String(rows[0].id) : null;
}

/** The receipt of a row that joined transfer_receipts as `receipt_public` and `receipt_name`; null: sent before receipts */
export const receiptOf = (r: Record<string, unknown>): Receipt | null => (r.receipt_public ? { id: String(r.receipt_public), name: String(r.receipt_name ?? "") } : null);

/** The same with `receipt_mime`, for a page that opens the file (components/ReceiptLink.tsx) */
export function sentReceiptOf(r: Record<string, unknown>): SentReceipt | null {
  const one = receiptOf(r);
  return one && { ...one, picture: String(r.receipt_mime).startsWith("image/") };
}

/** The file of a receipt of his own (server/documents.ts fileResponse); undefined: another store's, or let go */
export async function ownReceiptFile(accountId: string, id: string): Promise<{ data: Buffer; mime: string; name: string } | undefined> {
  const { rows } = await (await db()).query(`SELECT data, mime, name FROM transfer_receipts WHERE account_id = $1 AND public_id = $2`, [accountId, id]);
  return rows[0];
}

/** Lets go of every account's receipts no request took in KEEP_HOURS: a step of the minute's sweep (server/freeStart.ts), so
    they go though nobody uploads another. A failure waits for the next one (a request taking the receipt this moment refuses
    the delete: schema.ts). */
export async function purgeReceipts(): Promise<void> {
  await (await db()).query(`DELETE FROM transfer_receipts t WHERE t.created_at < now() - make_interval(hours => $1) AND ${LOOSE_SQL}`, [KEEP_HOURS]);
}
