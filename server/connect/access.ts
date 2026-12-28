import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { MCP_PATH, type AppConnection } from "@/components/claudeConnect";
import { SITE_HOST } from "@/components/siteAddress";
import { open } from "../crypto";
import { db } from "../db";
import { sameHex, tokenHash } from "../tokenHash";

/* «بسطة في Claude»: how an app gets to read one store, and nothing else (OAuth 2.1 with PKCE, as the MCP rules ask).
     1. the app opens /api/oauth/authorize: what it asked is kept (askToConnect) and the merchant's browser goes to /connect;
     2. signed in, he presses Allow (answerRequest): the app gets a one-time code at its own address;
     3. the app changes the code for two tokens (takeCode): one it reads with for an hour, one that renews it (renew).
   The tokens have nothing to do with his own sign-in: they open app/api/mcp only, and reading with them never signs him
   out. A new password, a suspended store or «قطع الاتصال» ends them; Diwan's switch and his plan are asked on every read. */

export const SCOPE = "store:read";
const REQUEST_MIN = 10;
const CODE_MIN = 5;
export const ACCESS_SECONDS = 3600;
const REFRESH_DAYS = 60;
/* an app whose answer was lost asks again with the same token: within this it is given new ones, later it is a stolen one */
const AGAIN_SECONDS = 60;
/* the most connections one store keeps: the one not used for longest goes */
const MOST = 10;

/** The address this server is reached at, as its tokens and answers name it: the site's own, or a copy on this computer */
export function baseOf(req: { headers: Pick<Headers, "get"> }): string {
  const host = req.headers.get("host") ?? "";
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? `http://${host}` : `https://${SITE_HOST}`;
}
/** Whether the address an app wants to read is this one (none named: the app can read nothing else here) */
export const rightResource = (base: string, resource: string | null): boolean => !resource || resource.replace(/\/$/, "") === `${base}${MCP_PATH}`;

const secret = () => randomBytes(32).toString("base64url");
/** PKCE: the code goes only to the app that began (S256) */
export const challengeOf = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
const markOf = (passwordHash: unknown) => tokenHash(`connect:${String(passwordHash ?? "")}`);

async function inOne<T>(work: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    const out = await work(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Keeps what an app asked for 10 minutes: the id of the page where he allows it */
export async function askToConnect(r: { clientId: string; app: string; redirect: string; challenge: string; state: string | null }): Promise<string> {
  const id = secret();
  await (await db()).query(
    `INSERT INTO connect_requests (id_hash, client_id, app, redirect_uri, challenge, state, expires_at) VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(mins => $7))`,
    [tokenHash(id), r.clientId, r.app, r.redirect, r.challenge, r.state, REQUEST_MIN],
  );
  return id;
}

const WAITING = `id_hash = $1 AND code_hash IS NULL AND expires_at > now()`;

/** A request still waiting for his answer, or null: the app's name, and the host its answer goes to */
export async function requestApp(id: string): Promise<{ app: string; host: string } | null> {
  const { rows } = await (await db()).query(`SELECT app, redirect_uri FROM connect_requests WHERE ${WAITING}`, [tokenHash(id)]);
  return rows[0] ? { app: String(rows[0].app), host: new URL(rows[0].redirect_uri).host } : null;
}

const goTo = (redirect: string, state: string | null, add: Record<string, string>): string => {
  const u = new URL(redirect);
  for (const [k, v] of Object.entries(add)) u.searchParams.set(k, v);
  if (state !== null) u.searchParams.set("state", state);
  return u.href;
};
export { goTo as backToApp };

/** He pressed Allow or Cancel: the app's address to go on to, or null when nothing waits any more */
export async function answerRequest(id: string, accountId: string, allow: boolean): Promise<string | null> {
  const q = await db();
  if (!allow) {
    const { rows } = await q.query(`DELETE FROM connect_requests WHERE ${WAITING} RETURNING redirect_uri, state`, [tokenHash(id)]);
    return rows[0] ? goTo(rows[0].redirect_uri, rows[0].state, { error: "access_denied" }) : null;
  }
  const { rows: a } = await q.query(`SELECT password_hash FROM accounts WHERE id = $1`, [accountId]);
  if (!a[0]) return null;
  const code = secret();
  const { rows } = await q.query(
    `UPDATE connect_requests SET account_id = $2, password_mark = $3, code_hash = $4, expires_at = now() + make_interval(mins => $5) WHERE ${WAITING} RETURNING redirect_uri, state`,
    [tokenHash(id), accountId, markOf(a[0].password_hash), tokenHash(code), CODE_MIN],
  );
  return rows[0] ? goTo(rows[0].redirect_uri, rows[0].state, { code }) : null;
}

export type Tokens = { access: string; refresh: string };
async function newTokens(c: PoolClient, connection: string): Promise<Tokens> {
  const [access, refresh] = [secret(), secret()];
  await c.query(
    `INSERT INTO connect_tokens (token_hash, connection_id, kind, expires_at)
     VALUES ($1, $3, 'access', now() + make_interval(secs => $4)), ($2, $3, 'refresh', now() + make_interval(days => $5))`,
    [tokenHash(access), tokenHash(refresh), connection, ACCESS_SECONDS, REFRESH_DAYS],
  );
  return { access, refresh };
}

/* whether the account behind a connection still stands: the password he had then, and a store not suspended */
const STILL = `SELECT a.password_hash, a.email, a.lang, COALESCE(s.status = 'suspended', false) AS suspended FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = $1`;
async function stands(c: Pick<PoolClient, "query">, accountId: string, mark: string) {
  const { rows } = await c.query(STILL, [accountId]);
  const a = rows[0];
  return a && !a.suspended && sameHex(markOf(a.password_hash), mark) ? { email: open(a.email) ?? "", lang: a.lang as string | null } : null;
}

export type Connected = { tokens: Tokens; accountId: string; app: string; to: string; lang: string | null };

/** The one-time code changed for tokens, or null (not one of ours, ended, used, or not the app that began). A code used
    twice ends the connection it made: one of the two was not the app. */
export function takeCode(r: { code: string; clientId: string; redirect: string; verifier: string }): Promise<Connected | null> {
  return inOne(async (c) => {
    const { rows } = await c.query(`SELECT * FROM connect_requests WHERE code_hash = $1 FOR UPDATE`, [tokenHash(r.code)]);
    const q = rows[0];
    if (!q) return null;
    if (q.connection_id !== null) {
      await c.query(`DELETE FROM app_connections WHERE id = $1`, [q.connection_id]);
      return null;
    }
    const right = q.expires_at > new Date() && q.client_id === r.clientId && q.redirect_uri === r.redirect && challengeOf(r.verifier) === q.challenge;
    const who = right ? await stands(c, q.account_id, q.password_mark) : null;
    if (!who) {
      await c.query(`DELETE FROM connect_requests WHERE id_hash = $1`, [q.id_hash]);
      return null;
    }
    const made = await c.query(`INSERT INTO app_connections (account_id, client_id, app, password_mark) VALUES ($1, $2, $3, $4) RETURNING id`, [q.account_id, q.client_id, q.app, q.password_mark]);
    const id = String(made.rows[0].id);
    await c.query(`UPDATE connect_requests SET connection_id = $2 WHERE id_hash = $1`, [q.id_hash, id]);
    await c.query(
      `DELETE FROM app_connections WHERE account_id = $1 AND id NOT IN
         (SELECT id FROM app_connections WHERE account_id = $1 ORDER BY id = $2 DESC, COALESCE(used_at, made_at) DESC, id DESC LIMIT ${MOST})`,
      [q.account_id, id],
    );
    return { tokens: await newTokens(c, id), accountId: String(q.account_id), app: String(q.app), to: who.email, lang: who.lang };
  });
}

/** New tokens for a renewing one (used once), or null. One used again later than AGAIN_SECONDS ends the connection, and so
    does a refusal: the app drops its tokens then, and the settings would go on listing a connection nobody holds.
    Diwan's switch and his plan refuse no renewal: they are asked on every read (app/api/mcp). */
export function renew(token: string, clientId: string): Promise<Tokens | null> {
  return inOne(async (c) => {
    const { rows } = await c.query(
      `SELECT t.token_hash, t.expires_at <= now() AS old, k.id, k.account_id, k.client_id, k.password_mark
         FROM connect_tokens t JOIN app_connections k ON k.id = t.connection_id
        WHERE t.token_hash = $1 AND t.kind = 'refresh' FOR UPDATE OF k`,
      [tokenHash(token)],
    );
    const t = rows[0];
    if (!t || t.client_id !== clientId) return null;
    if (t.old) {
      /* a newer token of the same connection may still work */
      await c.query(`DELETE FROM app_connections WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM connect_tokens WHERE connection_id = $1 AND kind = 'refresh' AND expires_at > now())`, [t.id]);
      return null;
    }
    /* read again under the connection's lock: another request may have used it while this one waited */
    const { rows: now } = await c.query(`SELECT used_at < now() - make_interval(secs => $2) AS late FROM connect_tokens WHERE token_hash = $1`, [t.token_hash, AGAIN_SECONDS]);
    if (now[0]?.late || !(await stands(c, t.account_id, t.password_mark))) {
      await c.query(`DELETE FROM app_connections WHERE id = $1`, [t.id]);
      return null;
    }
    await c.query(`UPDATE connect_tokens SET used_at = COALESCE(used_at, now()) WHERE token_hash = $1`, [t.token_hash]);
    return newTokens(c, String(t.id));
  });
}

/** An app ends a token of its own (RFC 7009). Its renewing token, also one already changed for a new one, ends the whole
    connection: whose it was. The token it reads with ends alone, as the app can still renew: null, as for a token that is
    not ours. "other-app": it names another app than the token's. */
export async function revoke(token: string, clientId: string | null): Promise<{ accountId: string; app: string } | "other-app" | null> {
  const q = await db();
  const hash = tokenHash(token);
  const { rows } = await q.query(`SELECT t.kind, k.id, k.client_id FROM connect_tokens t JOIN app_connections k ON k.id = t.connection_id WHERE t.token_hash = $1`, [hash]);
  const t = rows[0];
  if (!t) return null;
  if (clientId && clientId !== t.client_id) return "other-app";
  if (t.kind === "access") {
    await q.query(`DELETE FROM connect_tokens WHERE token_hash = $1`, [hash]);
    return null;
  }
  const { rows: gone } = await q.query(`DELETE FROM app_connections WHERE id = $1 RETURNING account_id, app`, [t.id]);
  return gone[0] ? { accountId: String(gone[0].account_id), app: String(gone[0].app) } : null;
}

/** The store an app's token reads, or null: no such token, ended, a new password since, or the store is suspended */
export async function readerOf(token: string): Promise<{ accountId: string; connection: string } | null> {
  if (!token || token.length > 100) return null;
  const q = await db();
  const { rows } = await q.query(
    `SELECT k.id, k.account_id, k.password_mark, k.used_at IS NULL OR k.used_at < now() - interval '1 minute' AS stale
       FROM connect_tokens t JOIN app_connections k ON k.id = t.connection_id
      WHERE t.token_hash = $1 AND t.kind = 'access' AND t.expires_at > now()`,
    [tokenHash(token)],
  );
  const k = rows[0];
  if (!k || !(await stands(q, k.account_id, k.password_mark))) return null;
  if (k.stale) q.query(`UPDATE app_connections SET used_at = now() WHERE id = $1`, [k.id]).catch(() => {});
  return { accountId: String(k.account_id), connection: String(k.id) };
}

/** The apps connected to a store, newest first (the ones an older password allowed are gone) */
export async function connectionsOf(accountId: string): Promise<AppConnection[]> {
  const q = await db();
  const { rows: a } = await q.query(`SELECT password_hash FROM accounts WHERE id = $1`, [accountId]);
  const { rows } = await q.query(`SELECT id, app, made_at, used_at FROM app_connections WHERE account_id = $1 AND password_mark = $2 ORDER BY id DESC`, [accountId, markOf(a[0]?.password_hash)]);
  return rows.map((r) => ({ id: String(r.id), app: String(r.app), madeAt: new Date(r.made_at).toISOString(), usedAt: r.used_at ? new Date(r.used_at).toISOString() : null }));
}

/** Ends one connection of this store: its tokens go with it. The app's name, or null when it was gone already */
export async function disconnect(accountId: string, id: string): Promise<string | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const { rows } = await (await db()).query(`DELETE FROM app_connections WHERE id = $1 AND account_id = $2 RETURNING app`, [id, accountId]);
  return rows[0] ? String(rows[0].app) : null;
}
