import type { NextRequest } from "next/server";
import type { PoolClient } from "pg";
import { type AllowedOn, STAFF_CLAUDE_DAYS, type StaffConnection } from "@/components/diwan/staffClaude";
import { can, type Perm } from "@/components/diwan/perms";
import { answerRequest, askToConnect, type Connected, inOne, markNow, markOf, readerOf, renew, requestApp, revoke, type Side, takeCode, type Tokens } from "../connect/access";
import { db } from "../db";
import { readSetting } from "../settings";
import { audit, type Staff } from "../staff";
import { sealDeep } from "../crypto";
import { sameHex, tokenHash } from "../tokenHash";

/* «Diwan في Claude»: how a staff member's Claude gets to read Diwan. The way is the merchants' own (server/connect/access.ts:
   PKCE, a one-time code, tokens that renew once), on tables of its own. What is different here:
     - Diwan > Settings has a switch for it, off until staff turn it on, asked at every step but ending a connection;
     - whoever allowed it must still be an active staff member, with the same password and the permission, at every question;
     - a connection ends after STAFF_CLAUDE_DAYS, however often it is renewed;
     - its renewing leaves one living chain (Side.againSeconds);
     - every one made or ended is in Diwan's activity log, saved together with it. One that only stopped working (its time
       is over, or the password was changed some other way) gets its line when it is next renewed or at the daily clean-up
       (endOldStaffConnections). */

export const STAFF_SCOPE = "diwan:read";
/** What a staff member must be allowed to open to connect at all: the page with Diwan's first numbers. Each question asks
    for its own page's permission besides (server/staffConnect/tools.ts). */
export const CONNECT_PERM: Perm = "shops.read";

export const staffClaudeOn = async (): Promise<boolean> => (await readSetting("staff_claude")).on;

/** The staff member behind a connection, as `can` and the tools know them */
export type Reader = Pick<Staff, "id" | "role">;

/* the staff rows before their connections, in one order, as taking a member's access away locks them
   (app/api/diwan/staff/[id]): a line in the log points at a staff row too, so it would wait for it with a connection held */
const lockStaff = async (c: Q, ids: string[]) => void (await c.query(`SELECT 1 FROM staff WHERE id = ANY($1::bigint[]) ORDER BY id FOR SHARE`, [ids]));

const SIDE: Side = {
  tables: { requests: "staff_connect_requests", connections: "staff_connections", tokens: "staff_connect_tokens" },
  owner: "staff_id",
  passwordSql: `SELECT password_hash FROM staff WHERE id = $1 AND active`,
  most: 5,
  days: STAFF_CLAUDE_DAYS,
  againSeconds: 10,
  lockOwner: (c, id) => lockStaff(c, [id]),
  stands: async (c, id, mark) => {
    const { rows } = await c.query(`SELECT password_hash FROM staff WHERE id = $1 AND active`, [id]);
    const reader: Reader = { id, role: "owner" };
    return rows[0] && sameHex(markOf(rows[0].password_hash), mark) && can(reader, CONNECT_PERM) ? { email: "", lang: null } : null;
  },
};

/* why one ended, as its line in the log says it (components/diwan/ActivityLine.tsx) */
export type DisconnectWhy = "stolen" | "many" | "gone" | "time" | "app" | "access" | "password";
type Q = Pick<PoolClient, "query">;
const line = (req: NextRequest, by: string, action: "claude.connected" | "claude.disconnected", owner: string, app: string, why: DisconnectWhy | null, c?: Q) =>
  audit(req, by, action, { type: "staff", id: owner }, null, { app, ...(why ? { why } : {}) }, c);
/* the side with its log: one that ends by itself is logged as its owner's */
const side = (req: NextRequest): Side => ({ ...SIDE, ended: (c, was) => line(req, was.owner, "claude.disconnected", was.owner, was.app, was.why, c) });

export const askStaff = (r: Parameters<typeof askToConnect>[0]) => askToConnect(r, SIDE);
export const staffRequestApp = (id: string) => requestApp(id, SIDE);
export const staffMark = (id: string) => markNow(id, SIDE);

/* the browsers and systems by what they write in their name; the first that fits (Edge and Opera say "Chrome" too, and
   Chrome says "Safari") */
const BROWSERS: [RegExp, string][] = [[/Edg(e|A|iOS)?\//, "Edge"], [/OPR\/|OPiOS\//, "Opera"], [/SamsungBrowser\//, "Samsung Internet"], [/Firefox\/|FxiOS\//, "Firefox"], [/Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"]];
const SYSTEMS: [RegExp, string][] = [[/iPhone|iPod/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/CrOS/, "ChromeOS"], [/Mac OS X|Macintosh/, "Mac"], [/Linux/, "Linux"]];
/** Where a request came from, in three words the team knows itself by: never the internet address */
export function allowedOn(h: Pick<Headers, "get">): AllowedOn {
  const ua = (h.get("user-agent") ?? "").slice(0, 500);
  const of = (list: [RegExp, string][]) => list.find(([r]) => r.test(ua))?.[1] ?? null;
  const country = (h.get("cf-ipcountry") ?? "").toUpperCase();
  /* XX: Cloudflare doesn't know; T1: Tor */
  return { browser: of(BROWSERS), system: of(SYSTEMS), country: /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null };
}
/** A staff member's answer. Where they pressed Allow waits on the request for its connection (takeStaffCode). */
export async function answerStaffRequest(req: NextRequest, id: string, staffId: string, allow: boolean, mark?: string): Promise<string | null> {
  const to = await answerRequest(id, staffId, allow, SIDE, mark);
  if (to && allow) await (await db()).query(`UPDATE staff_connect_requests SET allowed_on = $2 WHERE id_hash = $1`, [tokenHash(id), JSON.stringify(allowedOn(req.headers))]);
  return to;
}

export const takeStaffCode = (req: NextRequest, r: Parameters<typeof takeCode>[0]): Promise<Connected | null> =>
  takeCode(r, side(req), async (c, k) => {
    await c.query(`UPDATE staff_connections SET allowed_on = (SELECT allowed_on FROM staff_connect_requests WHERE code_hash = $2) WHERE id = $1`, [k.id, tokenHash(r.code)]);
    await line(req, k.owner, "claude.connected", k.owner, k.app, null, c);
  });
export const renewStaff = (req: NextRequest, token: string, clientId: string): Promise<Tokens | null> => renew(token, clientId, side(req));
/** An app ends its own token: "other-app" when it names another app than the token's */
export const revokeStaff = (req: NextRequest, token: string, clientId: string | null) =>
  revoke(token, clientId, SIDE, (c, was) => line(req, was.accountId, "claude.disconnected", was.accountId, was.app, "app", c));

/** Who an app's token reads for, or null */
export async function staffReaderOf(token: string): Promise<{ staff: Reader; app: string; connection: string } | null> {
  const k = await readerOf(token, SIDE);
  return k && { staff: { id: k.accountId, role: "owner" }, app: k.app, connection: k.connection };
}

/** The connections that still work, newest first: one member's, or everyone's */
export async function staffConnections(staffId: string | null): Promise<StaffConnection[]> {
  const { rows } = await (await db()).query(
    `SELECT k.id, k.app, k.made_at, k.used_at, k.ends_at, k.password_mark, k.allowed_on, s.id AS staff_id, s.name, s.email, s.password_hash
       FROM staff_connections k JOIN staff s ON s.id = k.staff_id
      WHERE s.active AND k.ends_at > now() AND ($1::bigint IS NULL OR k.staff_id = $1) ORDER BY k.id DESC LIMIT 200`,
    [staffId],
  );
  return rows
    .filter((r) => sameHex(markOf(r.password_hash), r.password_mark))
    .map((r) => ({
      id: String(r.id),
      app: String(r.app),
      madeAt: new Date(r.made_at).toISOString(),
      usedAt: r.used_at ? new Date(r.used_at).toISOString() : null,
      endsAt: new Date(r.ends_at).toISOString(),
      who: { id: String(r.staff_id), name: String(r.name), email: String(r.email ?? "") },
      on: (r.allowed_on as AllowedOn | null) ?? null,
    }));
}

/** Ends one connection: the staff member's own, or anyone's for whoever may manage staff. False when it was gone already
    or is not theirs to end. */
export async function disconnectStaff(req: NextRequest, me: Staff, id: string): Promise<boolean> {
  if (!/^\d{1,18}$/.test(id)) return false;
  return inOne(async (c) => {
    const { rows: o } = await c.query(`SELECT staff_id FROM staff_connections WHERE id = $1`, [id]);
    if (!o[0]) return false;
    await lockStaff(c, [me.id, String(o[0].staff_id)]);
    const { rows } = await c.query(`DELETE FROM staff_connections WHERE id = $1 AND ($3 OR staff_id = $2) RETURNING staff_id, app`, [id, me.id, can(me, "staff")]);
    if (rows[0]) await line(req, me.id, "claude.disconnected", String(rows[0].staff_id), String(rows[0].app), null, c);
    return !!rows[0];
  });
}

/** Ends the connections that can't work any more and nobody ended: their time is over, or the member's access or password
    changed. Each gets its line in the log, as its owner's, in the same statement (the daily clean-up, server/endedRows.ts). */
export async function endOldStaffConnections(q: Q): Promise<void> {
  const { rows } = await q.query(
    `SELECT k.id, k.app, k.password_mark, s.active, s.password_hash,
            k.ends_at <= now() OR NOT EXISTS (SELECT 1 FROM staff_connect_tokens t WHERE t.connection_id = k.id) AS over
       FROM staff_connections k JOIN staff s ON s.id = k.staff_id`,
  );
  const whyOf = (r: (typeof rows)[number]): DisconnectWhy | null => (r.over ? "time" : !r.active ? "access" : sameHex(markOf(r.password_hash), r.password_mark) ? null : "gone");
  const ended = rows.map((r) => ({ id: String(r.id), app: String(r.app), why: whyOf(r) })).filter((r) => r.why);
  if (!ended.length) return;
  await q.query(
    `WITH o AS (SELECT id FROM staff WHERE id IN (SELECT staff_id FROM staff_connections WHERE id = ANY($1::bigint[])) ORDER BY id FOR SHARE),
          gone AS (DELETE FROM staff_connections k USING o WHERE k.staff_id = o.id AND k.id = ANY($1::bigint[]) RETURNING k.id, k.staff_id)
     INSERT INTO audit_log (staff_id, action, target_type, target_id, meta)
     SELECT g.staff_id, 'claude.disconnected', 'staff', g.staff_id::text, m.meta::jsonb FROM gone g JOIN unnest($1::bigint[], $2::text[]) AS m (id, meta) USING (id)`,
    [ended.map((r) => r.id), ended.map((r) => JSON.stringify(sealDeep({ app: r.app, why: r.why })))],
  );
}

/** Ends everything a member connected, in the change that takes their access away or changes their password (`c`) */
export async function endStaffConnections(req: NextRequest, by: string, staffId: string, why: "access" | "password", c: Q): Promise<void> {
  await c.query(`DELETE FROM staff_connect_requests WHERE staff_id = $1`, [staffId]);
  const { rows } = await c.query(`DELETE FROM staff_connections WHERE staff_id = $1 RETURNING app`, [staffId]);
  for (const r of rows) await line(req, by, "claude.disconnected", staffId, String(r.app), why, c);
}
