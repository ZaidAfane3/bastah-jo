import type { QueryResultRow } from "pg";
import type { EmailKind } from "@/components/diwan/emailKinds";
import { db } from "./db";
import { waitingNotices } from "./notify";
import { CODE_EMAIL_AFTER_MINUTES, liveOrderSql } from "./nextOrderCodes";
import { storeToday } from "@/components/jordanTime";

/* What Diwan > Emails shows (app/api/diwan/emails): each store's emails that wait to go, and those that never went.
   - waiting: read from where each kind waits already: the orders' emails (email_at, server/orderMail.ts), the next-order
     codes (server/nextCodeEmails.ts), "back in stock" (server/storeSignups.ts), campaigns still sending
     (server/campaigns.ts), and the notices to merchants a sweep queued (in memory, server/notify.ts);
   - failed: email_failures (server/emailFailures.ts), and the campaigns' own counts.
   Counts, kinds and order numbers only: never an address or an email's words. Sign-in codes, and the notices of a sign-in
   detail changed, are not here. */

type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> };

export const FAILED_DAYS = 30;
export const STORES_PAGE = 50;
/* how many lines one store's own list shows of each */
export const LINES_MAX = 100;

/* when an order's email is due: with its request, when it is in one (server/orderMail.ts) */
const DUE = "CASE WHEN t.email_batch IS NULL THEN t.email_at ELSE t.batch_at END";

/* every waiting email: its store, kind, order, how many, since when, and when it is due (NULL: not known).
   $1: today in Jordan, $2 and $3: the queue in memory (stores, times) */
const WAITING = `
  SELECT o.account_id, 'notice' AS kind, o.number AS order_number, 1 AS n, t.sent_at AS since, ${DUE} AS next FROM store_order_notices_sent t JOIN store_orders o ON o.id = t.order_id WHERE t.email_at IS NOT NULL
  UNION ALL SELECT o.account_id, 'invoice', o.number, 1, t.sent_at, ${DUE} FROM store_invoice_emails_sent t JOIN store_orders o ON o.id = t.order_id WHERE t.email_at IS NOT NULL
  UNION ALL SELECT o.account_id, 'return', o.number, 1, t.sent_at, ${DUE} FROM order_return_emails_sent t JOIN store_orders o ON o.id = t.order_id WHERE t.email_at IS NOT NULL
  UNION ALL SELECT n.account_id, 'next-code', n.order_number, 1, d.at, GREATEST(d.at + interval '${CODE_EMAIL_AFTER_MINUTES} minutes', n.email_at)
       FROM store_next_codes n JOIN store_orders o ON o.account_id = n.account_id AND o.number = n.order_number JOIN shops sh ON sh.account_id = n.account_id
       CROSS JOIN LATERAL (SELECT GREATEST(n.created_at, COALESCE(o.delivered_at, n.created_at)) AS at) d
      WHERE n.used_order IS NULL AND n.ends >= $1::date AND (n.email_state IS NULL OR n.email_state = 'sending') AND ${liveOrderSql("o")} AND COALESCE(sh.status, 'active') <> 'suspended'
  UNION ALL SELECT account_id, 'back-in-stock', NULL, count(*)::int, min(claimed_at), NULL FROM store_signups WHERE claim_key IS NOT NULL AND notified_at IS NULL GROUP BY account_id
  UNION ALL SELECT account_id, 'campaign', NULL, recipients - sent - failed - skipped, COALESCE(started_at, updated_at), NULL FROM store_campaigns WHERE status = 'sending' AND channel = 'email' AND recipients > sent + failed + skipped
  UNION ALL SELECT q.account_id, 'owner', NULL, 1, q.at, NULL FROM unnest($2::bigint[], $3::timestamptz[]) AS q (account_id, at) JOIN accounts a ON a.id = q.account_id`;

/* every email that never went, of the last FAILED_DAYS */
const FAILED = `
  SELECT account_id, kind, order_number, CASE WHEN kind = 'owner' THEN tries ELSE 1 END AS n, tries, status, at FROM email_failures WHERE at > now() - interval '${FAILED_DAYS} days'
  UNION ALL SELECT account_id, 'campaign', NULL, failed, 1, NULL, COALESCE(finished_at, updated_at) FROM store_campaigns
      WHERE channel = 'email' AND failed > 0 AND status <> 'draft' AND COALESCE(finished_at, updated_at) > now() - interval '${FAILED_DAYS} days'`;

const base = () => {
  const queue = waitingNotices();
  return [storeToday(), queue.map((x) => x.accountId), queue.map((x) => new Date(x.at))];
};

export type StoreEmails = { id: string; shopName: string; ownerName: string; waiting: number; oldest: Date | null; failed: number; lastFailed: Date | null };
export type EmailsShown = "all" | "failed" | "waiting";

/** The stores with an email waiting or failed, the one with the newest trouble first, a page at a time */
export async function storesWithEmails(show: EmailsShown, page: number, q?: Q): Promise<{ rows: StoreEmails[]; stores: number; waiting: number; failed: number }> {
  const pool = q ?? (await db());
  const { rows } = await pool.query(
    `WITH w AS (SELECT account_id, sum(n)::int AS n, min(since) AS oldest FROM (${WAITING}) x GROUP BY account_id),
          f AS (SELECT account_id, sum(n)::int AS n, max(at) AS last FROM (${FAILED}) x GROUP BY account_id),
          s AS (SELECT account_id, COALESCE(w.n, 0) AS waiting, w.oldest, COALESCE(f.n, 0) AS failed, f.last FROM w FULL JOIN f USING (account_id)),
          t AS (SELECT COALESCE(sum(waiting), 0)::int AS all_waiting, COALESCE(sum(failed), 0)::int AS all_failed FROM s),
          c AS (SELECT * FROM s WHERE ${show === "failed" ? "failed > 0" : show === "waiting" ? "waiting > 0" : "true"})
     SELECT t.*, (SELECT count(*)::int FROM c) AS stores, p.* FROM t
       LEFT JOIN (SELECT c.*, COALESCE(sh.name, '') AS shop_name, a.name AS owner_name FROM c JOIN accounts a ON a.id = c.account_id LEFT JOIN shops sh ON sh.account_id = c.account_id
                   ORDER BY GREATEST(c.last, c.oldest) DESC, c.account_id LIMIT ${STORES_PAGE} OFFSET $4) p ON true
      ORDER BY GREATEST(p.last, p.oldest) DESC, p.account_id`,
    [...base(), (page - 1) * STORES_PAGE],
  );
  return {
    waiting: Number(rows[0]?.all_waiting ?? 0),
    failed: Number(rows[0]?.all_failed ?? 0),
    stores: Number(rows[0]?.stores ?? 0),
    rows: rows.filter((r) => r.account_id != null).map((r) => ({ id: String(r.account_id), shopName: r.shop_name, ownerName: r.owner_name, waiting: Number(r.waiting), oldest: r.oldest, failed: Number(r.failed), lastFailed: r.last })),
  };
}

export type WaitingLine = { kind: EmailKind; order: number | null; count: number; since: Date; next: Date | null };
export type FailedLine = { kind: EmailKind; order: number | null; count: number; tries: number; status: number | null; at: Date };

/** One store's own list: what waits (the oldest first) and what never went (the newest first). Null: no such store. */
export async function emailsOfStore(id: string, q?: Q): Promise<{ shopName: string; ownerName: string; waiting: WaitingLine[]; failed: FailedLine[] } | null> {
  const pool = q ?? (await db());
  const s = await pool.query(`SELECT a.name AS owner_name, COALESCE(sh.name, '') AS shop_name FROM accounts a LEFT JOIN shops sh ON sh.account_id = a.id WHERE a.id = $1`, [id]);
  if (!s.rows[0]) return null;
  const [w, f] = await Promise.all([
    pool.query(`SELECT * FROM (${WAITING}) x WHERE account_id = $4 ORDER BY since, order_number LIMIT ${LINES_MAX}`, [...base(), id]),
    pool.query(`SELECT * FROM (${FAILED}) x WHERE account_id = $1 ORDER BY at DESC LIMIT ${LINES_MAX}`, [id]),
  ]);
  const order = (r: QueryResultRow) => (r.order_number == null ? null : Number(r.order_number));
  return {
    shopName: s.rows[0].shop_name,
    ownerName: s.rows[0].owner_name,
    waiting: w.rows.map((r) => ({ kind: r.kind, order: order(r), count: Number(r.n), since: r.since, next: r.next })),
    failed: f.rows.map((r) => ({ kind: r.kind, order: order(r), count: Number(r.n), tries: Number(r.tries), status: r.status == null ? null : Number(r.status), at: r.at })),
  };
}

