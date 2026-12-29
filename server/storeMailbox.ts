import { mailboxOf } from "@/components/safe";

/* A store's marketing emails (its campaigns and cart reminders) come from its own address: its link before the @, on
   Bastah's domain (server/email.ts fromOf). Nothing is made for it anywhere: one domain verified in Resend covers them all.

   A link can go to another store 2 days after its store gave it up (server/slugHolds.ts). Its customers know the address
   and trust it, so the address does not go with the link: it stays with the store that last sent from it for a month
   after that (owner, 29 Dec 2026; store_mailboxes, server/schema.ts). Meanwhile the link's new store sends under its own
   name from Bastah's normal address. */

const KEPT = "interval '1 month'";

type Query = { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };

/** The mailbox this store may send from now, noted as used by it; "" when its emails go from Bastah's normal address (no
    link, a name Bastah keeps, or another store sent from it less than a month ago). In one statement, so two stores never
    both get one. */
export async function takeMailbox(q: Query, accountId: string, slug: unknown): Promise<string> {
  const mailbox = mailboxOf(slug);
  if (!mailbox) return "";
  const { rows } = await q.query(
    `INSERT INTO store_mailboxes AS m (mailbox, account_id) VALUES ($1, $2)
     ON CONFLICT (mailbox) DO UPDATE SET account_id = EXCLUDED.account_id, used_at = now()
       WHERE m.account_id = EXCLUDED.account_id OR m.used_at < now() - ${KEPT}
     RETURNING 1`,
    [mailbox, accountId],
  );
  return rows.length ? mailbox : "";
}

/** The same without noting it: a test email goes to the merchant himself, so it holds no address */
export async function freeMailbox(q: Query, accountId: string, slug: unknown): Promise<string> {
  const mailbox = mailboxOf(slug);
  if (!mailbox) return "";
  const { rows } = await q.query(`SELECT 1 FROM store_mailboxes WHERE mailbox = $1 AND account_id <> $2 AND used_at >= now() - ${KEPT}`, [mailbox, accountId]);
  return rows.length ? "" : mailbox;
}
