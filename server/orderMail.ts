import { randomUUID } from "node:crypto";
import { BOARD_STAGES } from "@/components/ordersContent";
import { blind } from "./crypto";
import { db } from "./db";
import { isDev, masked } from "./devMail";
import { emailOn, sendEmail, sendEmailBatch, type Email } from "./email";
import { emailsWentAfterAll, emailWentAfterAll, noteEmailFailure, statusOf } from "./emailFailures";
import { WAITED_TOO_LONG } from "@/components/diwan/emailKinds";
import { resendTurn } from "./resendPace";

/* The emails an order's customer gets once each: its steps' (server/orderNotices.ts), its invoice
   (server/invoiceEmails.ts) and the steps of a return of it (server/returns.ts). A merchant can move many orders at once, and Resend takes only a few requests a second for
   the whole of Bastah, refusing the rest. So each email is first claimed on its own row, which is also its place in
   line, and the merchant's request waits for none of them:
   - email_at: when it is to be sent (again); NULL: it went. Kept in the database, so a restart loses none;
   - each request to Resend waits for its turn of the clock all bulk email shares (server/resendPace.ts). One email due
     goes alone; several go together, up to BATCH in one request (below), so no store waits long behind another's bulk
     change;
   - refused for now (429), or Bastah's key refused (401, 403): nothing went; it stays in line and the line stops until
     the next sweep;
   - no answer, or Resend's own trouble: it may have gone; it is sent again under the same key, which Resend answers
     without sending twice. The wait between tries doubles, and after KEEP_HOURS it is left;
   - any other refusal (an address Resend won't take), or an order that is no longer at that stage: the claim is dropped.
   One refused or left is kept for Diwan > Emails (server/emailFailures.ts).
   Sweeps go every minute (instrumentation.ts).

   Several in one request (Resend's batch sending: all of them go, or none; it takes no attachments, and these emails
   have none). Such a request has a key of its own, so two rules keep an email from going twice, once under each key:
   - only emails that surely never went join one: never tried (email_at is still the moment of the claim), or put back
     after an answer that nothing went (email_at is still what batch_at says). Any other try, by an older version of
     Bastah too, moves email_at, and that email then goes alone under its own key for good;
   - the key and its emails are saved on their rows (email_batch) before the request leaves. From then until a clear
     answer they are sent again only under that key, never with an email that wasn't in it (one that is no longer true
     may be missing: Resend then either answers 409, so all went the first time, or sends the rest). batch_at is their place in
     line, and email_at is 'infinity', so an older version running beside this one, or put back, leaves them alone.
   A refused request (one address Resend won't take refuses all) puts its emails back to go one by one. That needs to
   be sure nothing went before. A request sent again whose emails all say the same as the first time in what Resend checks
   is refused only if the first one was. One where an email changed meanwhile (a new address) says nothing of the first:
   Resend's documents don't tell whether it looks at the key or at the addresses first. So the changed ones are held
   back (the third part of email_batch) while the others are asked under the same key:
   - taken: the first never was (Resend answers 409 to a key it took with other content), so those held never went, and
     go one by one; refused: the same for all;
   - 409: the first one went, so all did. Only when the others were asked before without an answer can it be that request
     which went: then it can't be known whether those held went, so they are left and Diwan is told.
   (Taken as given: Resend keeps no key of a request it refused: "a failed request isn't stored", say its documents, of another of
   its requests.) */

/* under the 24 hours Resend keeps a key */
const KEEP_HOURS = 12;
/* how long one send may take before a sweep takes the email again (its server stopped in the middle) */
const TAKEN = "interval '5 minutes'";
/* emails in one request (Resend takes up to 100) */
const BATCH = 50;

/* `taken`: its time in line as it was set for this try (changed: another sweep has it now), only for one never tried
   before; `key`, `checked` and `held`: the parts of email_batch, when it was in a request already. held "aside": kept out
   of the request while the others are asked; "asked": they were asked, maybe without an answer */
type Claimed = { order_id: string; what: string; at: string; account_id: string; status?: string; old?: boolean; taken?: string };
type Taken = Claimed & { taken: string; key?: string; checked?: string; held?: string };
type Q = Awaited<ReturnType<typeof db>>;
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
  /** whether an email that isn't about the order's own status is still true, asked again right before a request of several */
  still?: (accountId: string, what: string) => Promise<boolean>;
};

/* whether an order at `status` is at `stage` or past it (off the board, as refunded: at it) */
const reached = (status: string, stage: string) => {
  const stages = BOARD_STAGES as readonly string[];
  return status === stage || (stages.includes(stage) && stages.indexOf(status) >= stages.indexOf(stage));
};

/* what Resend checks of an email before it takes it (its words are never refused), as a fingerprint: a request sent again
   that says the same here is refused only if the first one was too */
const checked = (r: Claimed, e: Email) => blind(`order-mail:${JSON.stringify([r.order_id, r.what, r.at, e.to, e.sender, e.mailbox, e.subject, e.headers])}`).slice(0, 16);

const batchOf = (key: string, checked = "", held = "") => [key, checked, ...(held ? [held] : [])].join(".");

const KIND = { store_order_notices_sent: "notice", store_invoice_emails_sent: "invoice", order_return_emails_sent: "return" } as const;

export function orderMailLine(line: Line) {
  const { table, what, log } = line;
  /* a claim taken back and made again (an order corrected by its customer) is another email: `at` tells them apart, for
     Resend's key too */
  const AT = `extract(epoch from t.sent_at)::text`;
  const BY = `extract(epoch from t.email_at)::text`;
  const mine = (r: Claimed) => [r.order_id, r.what, r.at];
  const MINE = `t.order_id = $1 AND t.${what} = $2 AND ${AT} = $3`;

  /** The once-per-order claim: null when that email was claimed before. `now`: the caller sends it himself (sendNow). */
  async function claim(accountId: string, orderId: string, for_: string, now = false): Promise<Claimed | null> {
    const { rows } = await (await db()).query(
      `INSERT INTO ${table} AS t (order_id, ${what}, email_at) VALUES ($1, $2, now() + ${now ? TAKEN : "interval '0'"}) ON CONFLICT DO NOTHING RETURNING ${AT} AS at, ${BY} AS taken`,
      [orderId, for_],
    );
    return rows.length ? { order_id: orderId, what: for_, at: String(rows[0].at), account_id: accountId, taken: rows[0].taken } : null;
  }

  const ROW = `t.order_id, t.${what} AS what, ${AT} AS at, o.account_id, o.status, t.sent_at < now() - interval '${KEEP_HOURS} hours' AS old`;
  const BATCH_BY = `extract(epoch from t.batch_at)::text`;

  /* the one that waited longest, taken so no other sweep sends it meanwhile */
  async function take(): Promise<Claimed | undefined> {
    const { rows } = await (await db()).query(
      `UPDATE ${table} t SET email_at = now() + ${TAKEN} FROM store_orders o
        WHERE o.id = t.order_id AND (t.order_id, t.${what}) = (SELECT order_id, ${what} FROM ${table} WHERE email_at <= now() AND email_batch IS NULL ORDER BY email_at, order_id LIMIT 1 FOR UPDATE SKIP LOCKED)
       RETURNING ${ROW}`,
    );
    return rows[0] as Claimed | undefined;
  }

  /* up to BATCH that surely never went (the top of this file), the longest wait first. Of one order only its first one
     due: the others go in a later request, so "received" leaves before "delivered". */
  async function takeSeveral(): Promise<Taken[]> {
    const { rows } = await (await db()).query(
      `WITH pick AS MATERIALIZED (
          SELECT d.order_id, d.${what} AS what FROM ${table} d
           WHERE d.email_at <= now() AND d.email_batch IS NULL AND (d.email_at = d.sent_at OR d.email_at = d.batch_at)
             AND NOT EXISTS (SELECT 1 FROM ${table} e WHERE e.order_id = d.order_id AND e.email_at <= now() AND (e.email_at, e.sent_at, e.${what}) < (d.email_at, d.sent_at, d.${what}))
           ORDER BY d.email_at, d.order_id LIMIT ${BATCH} FOR UPDATE SKIP LOCKED)
       UPDATE ${table} t SET email_at = now() + ${TAKEN} FROM pick, store_orders o
        WHERE t.order_id = pick.order_id AND t.${what} = pick.what AND o.id = pick.order_id
       RETURNING ${ROW}, ${BY} AS taken`,
    );
    return rows as Taken[];
  }

  /* the emails of one request whose answer never came, once its wait is over: all of them or none. Two sweeps lock them in
     the same order, and the second, once the first is done, finds none due. */
  async function takeUnanswered(): Promise<Taken[]> {
    const { rows } = await (await db()).query(
      `WITH pick AS MATERIALIZED (
          SELECT order_id, ${what} AS what FROM ${table}
           WHERE batch_at <= now() AND split_part(email_batch, '.', 1) = (SELECT split_part(email_batch, '.', 1) FROM ${table} WHERE email_batch IS NOT NULL AND batch_at <= now() ORDER BY batch_at LIMIT 1)
           ORDER BY order_id, ${what} FOR UPDATE)
       UPDATE ${table} t SET batch_at = now() + ${TAKEN} FROM pick, store_orders o
        WHERE t.order_id = pick.order_id AND t.${what} = pick.what AND o.id = pick.order_id
       RETURNING ${ROW}, ${BATCH_BY} AS taken, split_part(t.email_batch, '.', 1) AS key, split_part(t.email_batch, '.', 2) AS checked, split_part(t.email_batch, '.', 3) AS held`,
    );
    return rows as Taken[];
  }

  /* when one still in line is due again: the wait doubles with its age */
  const AGAIN = `now() + GREATEST(interval '1 minute', now() - t.sent_at)`;
  const refOf = (r: Claimed) => `${r.order_id}:${r.what}`;
  const doneWith = (pool: Q, r: Claimed) => pool.query(`UPDATE ${table} t SET email_at = NULL, email_batch = NULL WHERE ${MINE}`, mine(r));
  const dropIt = (pool: Q, r: Claimed) => pool.query(`DELETE FROM ${table} t WHERE ${MINE}`, mine(r));
  const failedWith = (pool: Q, r: Claimed, status: number) => noteEmailFailure({ accountId: String(r.account_id), kind: KIND[table], ref: refOf(r), orderId: String(r.order_id), status }, pool);
  /* an email that waited too long is left, and Diwan told */
  const leave = async (pool: Q, r: Claimed) => {
    console.error(`[${log}] ${r.what} of order ${r.order_id} could not be sent for ${KEEP_HOURS} hours: left`);
    await failedWith(pool, r, WAITED_TOO_LONG);
    await doneWith(pool, r);
  };
  const passed = (r: Claimed) => {
    const stage = line.stage(r.what);
    return !!r.status && stage !== null && !reached(r.status, stage);
  };

  async function send(r: Claimed, turn?: () => Promise<void>): Promise<Outcome> {
    const pool = await db();
    const done = () => doneWith(pool, r);
    const drop = async (): Promise<Outcome> => (await dropIt(pool, r), "dropped");
    if (r.old) return (await leave(pool, r), "dropped");
    if (passed(r)) return drop();
    try {
      const email = await line.email(String(r.account_id), String(r.order_id), r.what);
      if (!email) return drop();
      if (!emailOn()) {
        /* development without email: the claim stays (as if it went), so the once-per-order rule can be tried */
        console.info(`[dev] ${log}: "${r.what}" for order ${r.order_id} to ${masked(String(email.to))} in ${email.lang} (email is off, nothing was sent): ${email.subject} ${email.button?.url ?? ""}`);
        return (await done(), "sent");
      }
      await turn?.();
      await sendEmail(email, { key: `${table === "order_return_emails_sent" ? "return-mail" : "order-mail"}:${what}:${r.order_id}:${r.what}:${r.at}` });
      await emailWentAfterAll(String(r.account_id), KIND[table], refOf(r), pool);
      return (await done(), "sent");
    } catch (e) {
      const why = String((e as Error)?.message ?? e);
      /* 0: no answer, or the database's */
      const status = statusOf(e);
      /* the key was taken by an earlier try whose answer was lost: that email went */
      if (status === 409) return (await done(), "sent");
      console.error(`[${log}] ${r.what} of order ${r.order_id} could not be sent:`, why);
      const busy = status === 429 || status === 401 || status === 403;
      if (!busy && status >= 400 && status < 500 && status !== 408) return (await failedWith(pool, r, status), drop());
      /* its first try, and surely nothing went: it may join a request of several later */
      await pool.query(`UPDATE ${table} t SET email_at = ${AGAIN}, batch_at = CASE WHEN ${BY} = $4::text THEN ${AGAIN} END WHERE ${MINE}`, [...mine(r), busy ? r.taken ?? null : null]);
      return busy ? "busy" : "later";
    }
  }

  const those = (list: Claimed[]) => [list.map((r) => r.order_id), list.map((r) => r.what), list.map((r) => r.at)];
  const THOSE = `(t.order_id, t.${what}, ${AT}) IN (SELECT * FROM unnest($1::bigint[], $2::text[], $3::text[]))`;

  /** Sends several at once, in one request on one turn (the top of this file) */
  async function sendSeveral(list: Taken[]): Promise<Outcome> {
    const pool = await db();
    /* sent before under this key, and it may have gone */
    const again = list[0].key;
    const key = again ?? randomUUID();
    let ready: { r: Taken; email: Email; checked: string }[] = [];
    let held = list.filter((r) => r.held);
    const wasAsked = held.some((r) => r.held === "asked");
    /* all that is left was held back: one of them asks for the others */
    const asks = held.length === list.length ? held.shift() : undefined;
    for (const r of list) {
      if (held.includes(r)) continue;
      if (r.old) await leave(pool, r);
      else if (passed(r)) await dropIt(pool, r);
      else {
        try {
          const email = await line.email(String(r.account_id), String(r.order_id), r.what);
          if (email) ready.push({ r, email, checked: checked(r, email) });
          else await dropIt(pool, r);
        } catch (e) {
          console.error(`[${log}] ${r.what} of order ${r.order_id} could not be sent:`, (e as Error)?.message ?? e);
          /* a request sent again without it would settle it unsent: the whole request waits (as taken, five minutes) */
          if (again) return "later";
          await pool.query(`UPDATE ${table} t SET email_at = ${AGAIN} WHERE ${MINE}`, mine(r));
        }
      }
    }
    if (!ready.length) {
      if (held.length) await pool.query(`UPDATE ${table} t SET batch_at = now() WHERE ${THOSE} AND ${BATCH_BY} = $4`, [...those(held), held[0].taken]);
      return "dropped";
    }
    await resendTurn();
    /* the key saved on its emails before they leave, only on those no other sweep took meanwhile; each order's status is
       read again with it, so one cancelled while the emails were made or waited for their turn is not sent */
    const { rows } = await pool.query(
      `UPDATE ${table} t SET email_batch = n.batch, email_at = 'infinity', batch_at = now() + ${TAKEN}
         FROM store_orders o, unnest($1::bigint[], $2::text[], $3::text[], $4::text[], $5::text[]) AS n (order_id, what, at, taken, batch)
        WHERE o.id = t.order_id AND t.order_id = n.order_id AND t.${what} = n.what AND ${AT} = n.at AND ${again ? BATCH_BY : BY} = n.taken
       RETURNING t.order_id, t.${what} AS what, o.status, ${BATCH_BY} AS until`,
      [
        ...those([...ready.map((x) => x.r), ...held]), [...ready.map((x) => x.r), ...held].map((r) => r.taken),
        [...ready.map((x) => batchOf(key, x.r.checked ?? x.checked, x.r === asks && wasAsked ? "asked" : "")), ...held.map((r) => batchOf(key, r.checked, "asked"))],
      ],
    );
    const now = new Map(rows.map((r) => [refOf(r as Claimed), String(r.status)]));
    const kept = [];
    for (const x of ready) {
      const status = now.get(refOf(x.r));
      if (status === undefined) continue;
      if (passed({ ...x.r, status }) || (line.still && !(await line.still(String(x.r.account_id), x.r.what)))) await dropIt(pool, x.r);
      else kept.push(x);
    }
    /* always in the same order: one sent again is the very same request when nothing changed */
    ready = kept.sort((a, b) => Number(a.r.order_id) - Number(b.r.order_id) || (a.r.what < b.r.what ? -1 : 1));
    if (!ready.length) {
      if (held.length && rows.length) await pool.query(`UPDATE ${table} t SET email_batch = regexp_replace(email_batch, 'asked$', $5), batch_at = now() WHERE ${THOSE} AND ${BATCH_BY} = $4`, [...those(held), rows[0].until, wasAsked ? "asked" : "aside"]);
      return "dropped";
    }
    const status = await sendEmailBatch(ready.map((x) => x.email), `order-mail-batch:${key}`);
    const sent = ready.map((x) => x.r);
    /* (this server stood still past TAKEN, and another one has them: what becomes of them is its to say) */
    const OURS = `${THOSE} AND ${BATCH_BY} = $4`;
    const until = rows[0].until;
    const ours = [...those([...sent, ...held]), until];
    const alone = (list: Taken[]) => pool.query(`UPDATE ${table} t SET email_batch = NULL, batch_at = NULL, email_at = now() WHERE ${OURS}`, [...those(list), until]);
    const refused = async (r: Claimed) => {
      await failedWith(pool, r, status);
      await dropIt(pool, r);
    };
    /* 409: an earlier try under this key, whose answer was lost, went */
    if ((status >= 200 && status < 300) || status === 409) {
      /* the held ones: never went, went with the first try, or it can't be known (the top of this file) */
      const unknown = status === 409 && wasAsked ? [...held, ...(asks ? [asks] : [])] : [];
      if (status !== 409) await alone(held);
      for (const r of unknown) {
        await failedWith(pool, r, 0);
        await dropIt(pool, r);
      }
      const went = [...sent, ...(status === 409 ? held : [])].filter((r) => !unknown.includes(r));
      await pool.query(`UPDATE ${table} t SET email_at = NULL, email_batch = NULL WHERE ${THOSE}`, those(went));
      await emailsWentAfterAll(KIND[table], went.map((r) => ({ accountId: String(r.account_id), ref: refOf(r) })), pool);
      return "sent";
    }
    console.error(`[${log}] ${ready.length} emails in one request could not be sent (${status})`);
    /* (-1: email was turned off meanwhile) */
    const busy = status === 429 || status === 401 || status === 403 || status === -1;
    if (!busy && status >= 400 && status < 500 && status !== 408) {
      const changed = again ? ready.filter((x) => x.r.checked !== x.checked).map((x) => x.r) : [];
      /* one alone was itself refused */
      if (ready.length === 1) await refused(ready[0].r);
      if (changed.length) {
        /* the first try may have gone all the same: those that changed are held back, and the others asked */
        held = ready.length === 1 ? held : [...held, ...changed];
        await pool.query(`UPDATE ${table} t SET batch_at = now(), email_batch = split_part(email_batch, '.', 1) || '.' || split_part(email_batch, '.', 2)
          || CASE WHEN (t.order_id, t.${what}) IN (SELECT * FROM unnest($5::bigint[], $6::text[])) THEN $7::text ELSE '' END WHERE ${OURS}`, [...ours, held.map((r) => r.order_id), held.map((r) => r.what), wasAsked ? ".asked" : ".aside"]);
      } else await alone([...sent, ...held]);
      return "dropped";
    }
    if (busy && !again) {
      /* nothing went: back in line, free to join another request */
      await pool.query(`UPDATE ${table} t SET email_batch = NULL, email_at = ${AGAIN}, batch_at = ${AGAIN} WHERE ${OURS}`, ours);
      return "busy";
    }
    /* refused before anything was looked at: the held ones are as they were */
    if (busy && held.length && !wasAsked) await pool.query(`UPDATE ${table} t SET email_batch = regexp_replace(email_batch, 'asked$', 'aside') WHERE ${OURS}`, ours);
    /* it may have gone: the same emails under the same key later, all at once (the newest one's wait) */
    await pool.query(`UPDATE ${table} t SET batch_at = (SELECT now() + GREATEST(interval '1 minute', now() - max(t.sent_at)) FROM ${table} t WHERE ${THOSE}) WHERE ${OURS}`, ours);
    return busy ? "busy" : "later";
  }

  /** Sends what is due next: a request whose answer never came, then those that can go together, then one alone.
      Undefined: nothing is due. */
  async function next(): Promise<Outcome | undefined> {
    /* (without email, in development, each is only shown in the console) */
    if (emailOn()) {
      const unanswered = await takeUnanswered();
      if (unanswered.length) return sendSeveral(unanswered);
      const list = await takeSeveral();
      if (list.length > 1) return sendSeveral(list);
      if (list.length) return send(list[0], resendTurn);
    }
    const r = await take();
    return r && send(r, resendTurn);
  }

  let running = false;
  let more = false;
  /* Resend refused the last one for now: the next sweep goes on, not each email that joins the line meanwhile */
  let restUntil = 0;
  /** Sends the emails that are due, one request after the other. Never throws; the caller doesn't wait for it. */
  async function go(): Promise<void> {
    /* (email turned off on the live server: they wait, none is lost) */
    if (Date.now() < restUntil || (!emailOn() && !isDev())) return;
    more = true;
    if (running) return;
    running = true;
    try {
      while (more) {
        more = false;
        for (let was = await next(); was; was = await next()) if (was === "busy") return void (restUntil = Date.now() + 60_000);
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
