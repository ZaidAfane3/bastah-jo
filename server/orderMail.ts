import { BOARD_STAGES } from "@/components/ordersContent";
import { db } from "./db";
import { isDev, masked } from "./devMail";
import { emailOn, sendEmail, type Email } from "./email";
import { emailWentAfterAll, noteEmailFailure, statusOf } from "./emailFailures";
import { WAITED_TOO_LONG } from "@/components/diwan/emailKinds";
import { orderHeard, orderTurn } from "./orderPace";

/* The emails an order's customer gets once each: its steps' (server/orderNotices.ts), its invoice
   (server/invoiceEmails.ts) and the steps of a return of it (server/returns.ts). A merchant can move many orders at once, and Resend takes only a few requests a second for
   the whole of Bastah, refusing the rest. So each email is first claimed on its own row, which is also its place in
   line, and the merchant's request waits for none of them:
   - email_at: when it is to be sent (again); NULL: it went. Kept in the database, so a restart loses none;
   - they go one at a time, each on its turn: of the clock all bulk email shares (server/resendPace.ts), or sooner while
     Resend says there is room (server/orderPace.ts). Stores take turns (owner, 1 Jan 2027): the next one is of the
     waiting store served longest ago, its oldest first, so one store's 200 don't hold up the others';
   - refused for now (429), or Bastah's key refused (401, 403): nothing went; it stays in line and the line stops until
     the next sweep;
   - no answer, or Resend's own trouble: it may have gone; it is sent again under the same key, which Resend answers
     without sending twice. The wait between tries doubles, and after KEEP_HOURS it is left;
   - any other refusal (an address Resend won't take), or an order that is no longer at that stage: the claim is dropped.
   One refused or left is kept for Diwan > Emails (server/emailFailures.ts).
   Sweeps go every minute (instrumentation.ts). */

/* under the 24 hours Resend keeps a key */
const KEEP_HOURS = 12;
/* how long one send may take before a sweep takes the email again (its server stopped in the middle) */
const TAKEN = "interval '5 minutes'";

type Claimed = { order_id: string; what: string; at: string; account_id: string; status?: string; old?: boolean };
type Outcome = "sent" | "later" | "busy" | "dropped";

type Line = {
  /** the claims' table, and its column that says what the email is for: its step, or the status it goes at */
  table: "store_order_notices_sent" | "store_invoice_emails_sent" | "order_return_emails_sent";
  what: "step" | "status";
  log: string;
  /** the status an order must have reached for this email to be true; null: it is true at any */
  stage: (what: string) => string | null;
  /** the email as the order is now, or null when it is not to go any more */
  email: (accountId: string, orderId: string, what: string) => Promise<Email | null>;
};

/* whether an order at `status` is at `stage` or past it (off the board, as refunded: at it) */
const reached = (status: string, stage: string) => {
  const stages = BOARD_STAGES as readonly string[];
  return status === stage || (stages.includes(stage) && stages.indexOf(status) >= stages.indexOf(stage));
};

const KIND = { store_order_notices_sent: "notice", store_invoice_emails_sent: "invoice", order_return_emails_sent: "return" } as const;

export function orderMailLine(line: Line) {
  const { table, what, log } = line;
  /* a claim taken back and made again (an order corrected by its customer) is another email: `at` tells them apart, for
     Resend's key too */
  const AT = `extract(epoch from t.sent_at)::text`;
  const mine = (r: Claimed) => [r.order_id, r.what, r.at];
  const MINE = `t.order_id = $1 AND t.${what} = $2 AND ${AT} = $3`;

  /** The once-per-order claim: null when that email was claimed before. `now`: the caller sends it himself (sendNow). */
  async function claim(accountId: string, orderId: string, for_: string, now = false): Promise<Claimed | null> {
    const { rows } = await (await db()).query(
      `INSERT INTO ${table} AS t (order_id, ${what}, email_at) VALUES ($1, $2, now() + ${now ? TAKEN : "interval '0'"}) ON CONFLICT DO NOTHING RETURNING ${AT} AS at`,
      [orderId, for_],
    );
    return rows.length ? { order_id: orderId, what: for_, at: String(rows[0].at), account_id: accountId } : null;
  }

  /* the stores served since the line was last empty, the longest ago first. Only this server's memory: after a restart
     it starts with the email that waited longest, and the stores take turns again from there */
  const served = new Set<string>();

  /* the next store's email that waited longest (a store not served yet goes first), taken so no other sweep sends it
     meanwhile */
  async function take(): Promise<Claimed | undefined> {
    const { rows } = await (await db()).query(
      `UPDATE ${table} t SET email_at = now() + ${TAKEN} FROM store_orders o
        WHERE o.id = t.order_id AND (t.order_id, t.${what}) = (
          SELECT w.order_id, w.${what} FROM ${table} w JOIN store_orders s ON s.id = w.order_id
            LEFT JOIN unnest($1::bigint[]) WITH ORDINALITY AS d(account_id, n) ON d.account_id = s.account_id
           WHERE w.email_at <= now() ORDER BY d.n NULLS FIRST, w.email_at, w.order_id LIMIT 1 FOR UPDATE OF w SKIP LOCKED)
       RETURNING t.order_id, t.${what} AS what, ${AT} AS at, o.account_id, o.status, t.sent_at < now() - interval '${KEEP_HOURS} hours' AS old`,
      [[...served]],
    );
    const r = rows[0] as Claimed | undefined;
    if (!r) return void served.clear();
    const store = String(r.account_id);
    served.delete(store);
    served.add(store);
    return r;
  }

  async function send(r: Claimed, turn?: () => Promise<void>): Promise<Outcome> {
    const pool = await db();
    const done = () => pool.query(`UPDATE ${table} t SET email_at = NULL WHERE ${MINE}`, mine(r));
    const drop = async (): Promise<Outcome> => (await pool.query(`DELETE FROM ${table} t WHERE ${MINE}`, mine(r)), "dropped");
    const kind = KIND[table];
    const ref = `${r.order_id}:${r.what}`;
    const failed = (status: number) => noteEmailFailure({ accountId: String(r.account_id), kind, ref, orderId: String(r.order_id), status }, pool);
    if (r.old) {
      console.error(`[${log}] ${r.what} of order ${r.order_id} could not be sent for ${KEEP_HOURS} hours: left`);
      await failed(WAITED_TOO_LONG);
      return (await done(), "dropped");
    }
    const stage = line.stage(r.what);
    if (r.status && stage !== null && !reached(r.status, stage)) return drop();
    try {
      const email = await line.email(String(r.account_id), String(r.order_id), r.what);
      if (!email) return drop();
      if (!emailOn()) {
        /* development without email: the claim stays (as if it went), so the once-per-order rule can be tried */
        console.info(`[dev] ${log}: "${r.what}" for order ${r.order_id} to ${masked(String(email.to))} in ${email.lang} (email is off, nothing was sent): ${email.subject} ${email.button?.url ?? ""}`);
        return (await done(), "sent");
      }
      await turn?.();
      await sendEmail(email, { key: `${table === "order_return_emails_sent" ? "return-mail" : "order-mail"}:${what}:${r.order_id}:${r.what}:${r.at}`, heard: orderHeard, paced: !!turn });
      await emailWentAfterAll(String(r.account_id), kind, ref, pool);
      return (await done(), "sent");
    } catch (e) {
      orderHeard(null);
      const why = String((e as Error)?.message ?? e);
      /* 0: no answer, or the database's */
      const status = statusOf(e);
      /* the key was taken by an earlier try whose answer was lost: that email went */
      if (status === 409) return (await done(), "sent");
      console.error(`[${log}] ${r.what} of order ${r.order_id} could not be sent:`, why);
      const busy = status === 429 || status === 401 || status === 403;
      if (!busy && status >= 400 && status < 500 && status !== 408) return (await failed(status), drop());
      await pool.query(`UPDATE ${table} t SET email_at = now() + GREATEST(interval '1 minute', now() - t.sent_at) WHERE ${MINE}`, mine(r));
      return busy ? "busy" : "later";
    }
  }

  let running = false;
  let more = false;
  /* Resend refused the last one for now: the next sweep goes on, not each email that joins the line meanwhile */
  let restUntil = 0;
  /** Sends the emails that are due, one after the other. Never throws; the caller doesn't wait for it. */
  async function go(): Promise<void> {
    /* (email turned off on the live server: they wait, none is lost) */
    if (Date.now() < restUntil || (!emailOn() && !isDev())) return;
    more = true;
    if (running) return;
    running = true;
    try {
      while (more) {
        more = false;
        for (let r = await take(); r; r = await take()) if ((await send(r, orderTurn)) === "busy") return void (restUntil = Date.now() + 60_000);
      }
    } catch (e) {
      console.error(`[${log}] the line stopped, going on in a minute:`, (e as Error)?.message ?? e);
    } finally {
      running = false;
    }
  }

  return {
    claim,
    go,
    /** go(), every minute: also after a refusal */
    sweep: () => ((restUntil = 0), go()),
    /** A claimed email sent at once, before the line: whether it went, or stays in line for later */
    sendNow: async (r: Claimed): Promise<boolean> => (await send(r)) !== "dropped",
  };
}
