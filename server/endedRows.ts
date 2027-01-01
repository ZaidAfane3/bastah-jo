import type { Pool } from "pg";
import { db } from "./db";
import { clearOldPhotos } from "./photoAi";
import { endOldStaffConnections } from "./staffConnect/access";

/* The sign-ins, emailed codes and unfinished sign-ups that have ended are deleted once a day (and a minute after the
   server starts: instrumentation.ts), so a sign-up nobody finished keeps nobody's details on a quiet site. None of these
   rows works any more: each is checked against its own end when it is used. What a page still reads after the end stays
   a day longer: a replaced session (server/auth.ts signedOut says why he was signed out), a code (its email change is
   shown for a day) and a sign-up. */

const DAY_AGO = `now() - interval '1 day'`;
const ENDED: { table: string; where: string }[] = [
  { table: "sessions", where: `expires_at < now() OR replaced_at < ${DAY_AGO}` },
  { table: "shopper_sessions", where: `expires_at < now()` },
  { table: "staff_sessions", where: `expires_at < now()` },
  { table: "staff_signins", where: `expires_at < now()` },
  { table: "staff_devices", where: `expires_at < now()` },
  { table: "connect_requests", where: `expires_at < now()` },
  { table: "connect_tokens", where: `expires_at < now()` },
  /* an app that stopped renewing: it can't read any more */
  { table: "app_connections", where: `NOT EXISTS (SELECT 1 FROM connect_tokens t WHERE t.connection_id = app_connections.id)` },
  /* the same of Bastah's team; the connections themselves end below, each with its line in Diwan's log */
  { table: "staff_connect_requests", where: `expires_at < now()` },
  { table: "staff_connect_tokens", where: `expires_at < now()` },
  { table: "signup_pending", where: `expires_at < ${DAY_AGO}` },
  { table: "email_codes", where: `expires_at < ${DAY_AGO}` },
  /* the emails that never went, for Diwan > Emails: a month of them (server/emailTrouble.ts FAILED_DAYS) */
  { table: "email_failures", where: `at < now() - interval '30 days'` },
  { table: "password_resets", where: `expires_at < ${DAY_AGO} AND (token_expires_at IS NULL OR token_expires_at < ${DAY_AGO})` },
];

/** Deletes the ended rows of every table above. One table's failure doesn't keep the others: false when any failed. */
export async function deleteEndedRows(q: Pick<Pool, "query">): Promise<boolean> {
  let ok = true;
  for (const t of ENDED) {
    try {
      await q.query(`DELETE FROM ${t.table} WHERE ${t.where}`);
    } catch (e) {
      ok = false;
      console.error(`[clean-up] ended rows of ${t.table} not deleted:`, (e as Error)?.message ?? e);
    }
  }
  await endOldStaffConnections(q).catch((e) => {
    ok = false;
    console.error("[clean-up] ended staff connections not deleted:", (e as Error)?.message ?? e);
  });
  /* a new photo nobody used: its picture, not its row (Diwan sets the days) */
  await clearOldPhotos(q).catch((e) => {
    ok = false;
    console.error("[clean-up] old photos not cleared:", (e as Error)?.message ?? e);
  });
  return ok;
}

const EVERY_MS = 24 * 3_600_000;
const AGAIN_MS = 3_600_000;
/* one timer per server process, kept across Next's reloads of this file in development */
const g = globalThis as typeof globalThis & { bastahEndedRows?: { timer: ReturnType<typeof setTimeout> | null } };
const loop = (g.bastahEndedRows ??= { timer: null });

/** Cleans now, then every day (an hour later when it failed: the database couldn't be reached). Never waits. */
export function kickEndedRows(): void {
  if (loop.timer) clearTimeout(loop.timer);
  loop.timer = null;
  void db()
    .then(deleteEndedRows)
    .catch((e) => (console.error("[clean-up] ended rows not deleted:", (e as Error)?.message ?? e), false))
    .then((ok) => {
      loop.timer ??= setTimeout(kickEndedRows, ok ? EVERY_MS : AGAIN_MS);
    });
}
