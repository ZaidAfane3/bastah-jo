import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { MCP_PATH, type AppConnection } from "@/components/claudeConnect";
import { SITE_HOST } from "@/components/siteAddress";
import { open } from "../crypto";
import { db } from "../db";
import { sameHex, tokenHash } from "../tokenHash";
import { appOfClient, GONE_IDS } from "./clients";

/* «بسطة في Claude», ChatGPT: how an app gets to read one store, and nothing else (OAuth 2.1 with PKCE, as the MCP rules ask).
     1. the app opens /api/oauth/authorize: what it asked is kept (askToConnect) and the merchant's browser goes to /connect;
     2. signed in, he presses Allow (answerRequest): the app gets a one-time code at its own address;
     3. the app changes the code for two tokens (takeCode): one it reads with for an hour, one that renews it (renew).
   The tokens have nothing to do with his own sign-in: they open app/api/mcp only, and reading with them never signs him
   out. A new password, a suspended store or «قطع الاتصال» ends them; Diwan's switch and his plan are asked on every read.
   Diwan's own server (server/staffConnect) goes the same way for Bastah's team, with tables of its own: every function
   here takes the `Side` it works for, the merchants' when none is given. A token or a code is only ever looked for in its
   own side's tables, so one side's can't open the other. */

export const SCOPE = "store:read";
/** What an app may name when it asks. Every one is given a token that renews; ChatGPT looks for the second word before it
    counts on that. */
export const SCOPES = [SCOPE, "offline_access"];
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
export const rightResource = (base: string, resource: string | null): boolean => !resource || namesPath(base, resource, MCP_PATH);
/** Whether the address an app named is the one at `path` here */
export const namesPath = (base: string, resource: string | null, path: string): boolean => !!resource && resource.replace(/\/$/, "") === `${base}${path}`;

const secret = () => randomBytes(32).toString("base64url");
/** PKCE: the code goes only to the app that began (S256) */
export const challengeOf = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
export const markOf = (passwordHash: unknown) => tokenHash(`connect:${String(passwordHash ?? "")}`);

type Q = Pick<PoolClient, "query">;
/** Why a connection ended by itself: its renewing token came back late (`stolen`) or its code twice, there were too many
    (`many`), whoever allowed it no longer stands or has a new password (`gone`), or its time was over (`time`) */
type EndedWhy = "stolen" | "many" | "gone" | "time";
/** Whose connections: the tables they are kept in (names from the code, never from a request), the column of whoever
    allowed them, and what each side has of its own */
export type Side = {
  tables: { requests: string; connections: string; tokens: string };
  owner: string;
  /* the password's hash of someone who may connect now, in `password_hash`; $1: who */
  passwordSql: string;
  /* whoever allowed it still stands, with the password they had then (`mark`): where a notice goes, else null */
  stands: (c: Q, id: string, mark: string) => Promise<{ email: string; lang: string | null } | null>;
  /* the most connections one of them keeps: the one not used for longest goes */
  most: number;
  /* the days a connection lasts however often it is renewed (the table then has `ends_at`); none: as long as it is renewed */
  days?: number;
  /* locks whoever it belongs to before anything of theirs is locked, where a change to them locks them first too: two
     changes at once then wait for each other in one order */
  lockOwner?: (c: Q, owner: string) => Promise<void>;
  /* one living chain of renewals: a renewing token used again within these seconds (its answer was lost) gives new ones
     beside the first, and the first of them to be renewed ends the rest. None: AGAIN_SECONDS, and each goes on. */
  againSeconds?: number;
  /* told in the same transaction of each connection that ended by itself */
  ended?: (c: Q, was: { id: string; owner: string; app: string; why: EndedWhy }) => Promise<void>;
};

/** Some work in one transaction of its own */
export async function inOne<T>(work: (c: PoolClient) => Promise<T>): Promise<T> {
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
export async function askToConnect(r: { clientId: string; app: string; redirect: string; challenge: string; state: string | null }, side: Side = STORE): Promise<string> {
  const id = secret();
  await (await db()).query(
    `INSERT INTO ${side.tables.requests} (id_hash, client_id, app, redirect_uri, challenge, state, expires_at) VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(mins => $7))`,
    [tokenHash(id), r.clientId, r.app, r.redirect, r.challenge, r.state, REQUEST_MIN],
  );
  return id;
}

const WAITING = `id_hash = $1 AND code_hash IS NULL AND expires_at > now()`;

/** A request still waiting for his answer, or null: the app's name, and the host its answer goes to */
export async function requestApp(id: string, side: Side = STORE): Promise<{ app: string; host: string } | null> {
  const { rows } = await (await db()).query(`SELECT app, redirect_uri FROM ${side.tables.requests} WHERE ${WAITING}`, [tokenHash(id)]);
  return rows[0] ? { app: String(rows[0].app), host: new URL(rows[0].redirect_uri).host } : null;
}

const goTo = (redirect: string, state: string | null, add: Record<string, string>): string => {
  const u = new URL(redirect);
  for (const [k, v] of Object.entries(add)) u.searchParams.set(k, v);
  if (state !== null) u.searchParams.set("state", state);
  return u.href;
};
export { goTo as backToApp };
/** An answer to an app, an error too, with who gives it (RFC 9207): `issuer` of the file about this server, letter for
    letter. ChatGPT asks for it before it uses its one fixed address; the others pass it by. */
export function fromHere(base: string, to: string): string {
  const u = new URL(to);
  u.searchParams.set("iss", base);
  return u.href;
}

/** The mark of the password someone has now, or null when they can't connect */
export async function markNow(who: string, side: Side = STORE): Promise<string | null> {
  const { rows } = await (await db()).query(side.passwordSql, [who]);
  return rows[0] ? markOf(rows[0].password_hash) : null;
}

/** He pressed Allow or Cancel: the app's address to go on to, or null when nothing waits any more. `mark`: the password's
    mark (markNow) when it was read before his password was checked again, so one changed meanwhile ends the connection.
    `allowedOn`: where Allow was pressed, kept with the answer itself (Diwan's side alone has the column). */
export async function answerRequest(id: string, accountId: string, allow: boolean, side: Side = STORE, mark?: string, allowedOn?: object): Promise<string | null> {
  const q = await db();
  if (!allow) {
    const { rows } = await q.query(`DELETE FROM ${side.tables.requests} WHERE ${WAITING} RETURNING redirect_uri, state`, [tokenHash(id)]);
    return rows[0] ? goTo(rows[0].redirect_uri, rows[0].state, { error: "access_denied" }) : null;
  }
  const his = mark ?? (await markNow(accountId, side));
  if (!his) return null;
  const code = secret();
  const { rows } = await q.query(
    `UPDATE ${side.tables.requests} SET ${side.owner} = $2, password_mark = $3, code_hash = $4, expires_at = now() + make_interval(mins => $5)${allowedOn ? ", allowed_on = $6" : ""} WHERE ${WAITING} RETURNING redirect_uri, state`,
    [tokenHash(id), accountId, his, tokenHash(code), CODE_MIN, ...(allowedOn ? [JSON.stringify(allowedOn)] : [])],
  );
  return rows[0] ? goTo(rows[0].redirect_uri, rows[0].state, { code }) : null;
}

export type Tokens = { access: string; refresh: string };
async function newTokens(c: PoolClient, connection: string, side: Side): Promise<Tokens> {
  const [access, refresh] = [secret(), secret()];
  /* no token outlives its connection */
  const until = (at: string) => (side.days ? `LEAST(${at}, (SELECT ends_at FROM ${side.tables.connections} WHERE id = $3))` : at);
  await c.query(
    `INSERT INTO ${side.tables.tokens} (token_hash, connection_id, kind, expires_at)
     VALUES ($1, $3, 'access', ${until("now() + make_interval(secs => $4)")}), ($2, $3, 'refresh', ${until("now() + make_interval(days => $5)")})`,
    [tokenHash(access), tokenHash(refresh), connection, ACCESS_SECONDS, REFRESH_DAYS],
  );
  return { access, refresh };
}

/* whether the account behind a connection still stands: the password he had then, and a store not suspended */
const STILL = `SELECT a.password_hash, a.email, a.lang, COALESCE(s.status = 'suspended', false) AS suspended FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = $1`;
const STORE: Side = {
  tables: { requests: "connect_requests", connections: "app_connections", tokens: "connect_tokens" },
  owner: "account_id",
  passwordSql: `SELECT password_hash FROM accounts WHERE id = $1`,
  most: MOST,
  stands: async (c, accountId, mark) => {
    const { rows } = await c.query(STILL, [accountId]);
    const a = rows[0];
    return a && !a.suspended && sameHex(markOf(a.password_hash), mark) ? { email: open(a.email) ?? "", lang: a.lang as string | null } : null;
  },
};

/* connections that end by themselves (`where` on the side's connections; its values): whose they were is told */
async function endSome(c: PoolClient, side: Side, where: string, values: unknown[], why: EndedWhy): Promise<void> {
  const { rows } = await c.query(`DELETE FROM ${side.tables.connections} WHERE ${where} RETURNING id, ${side.owner} AS owner, app`, values);
  if (side.ended) for (const r of rows) await side.ended(c, { id: String(r.id), owner: String(r.owner), app: String(r.app), why });
}

export type Connected = { tokens: Tokens; accountId: string; app: string; to: string; lang: string | null };

/** The one-time code changed for tokens, or null (not one of ours, ended, used, or not the app that began). A code used
    twice ends the connection it made: one of the two was not the app. `made`: told of it in the same transaction. */
export function takeCode(r: { code: string; clientId: string; redirect: string; verifier: string }, side: Side = STORE, made?: (c: Q, k: { id: string; owner: string; app: string }) => Promise<void>): Promise<Connected | null> {
  const { requests, connections } = side.tables;
  return inOne(async (c) => {
    if (side.lockOwner) {
      const { rows: o } = await c.query(`SELECT ${side.owner} AS owner FROM ${requests} WHERE code_hash = $1`, [tokenHash(r.code)]);
      if (o[0]) await side.lockOwner(c, String(o[0].owner));
    }
    const { rows } = await c.query(`SELECT *, ${side.owner} AS owner FROM ${requests} WHERE code_hash = $1 FOR UPDATE`, [tokenHash(r.code)]);
    const q = rows[0];
    if (!q) return null;
    if (q.connection_id !== null) {
      await endSome(c, side, `id = $1`, [q.connection_id], "stolen");
      return null;
    }
    const right = q.expires_at > new Date() && q.client_id === r.clientId && q.redirect_uri === r.redirect && challengeOf(r.verifier) === q.challenge;
    const who = right ? await side.stands(c, q.owner, q.password_mark) : null;
    if (!who) {
      await c.query(`DELETE FROM ${requests} WHERE id_hash = $1`, [q.id_hash]);
      return null;
    }
    const row = await c.query(
      `INSERT INTO ${connections} (${side.owner}, client_id, app, password_mark${side.days ? ", ends_at" : ""}) VALUES ($1, $2, $3, $4${side.days ? `, now() + make_interval(days => ${Number(side.days)})` : ""}) RETURNING id`,
      [q.owner, q.client_id, q.app, q.password_mark],
    );
    const id = String(row.rows[0].id);
    await c.query(`UPDATE ${requests} SET connection_id = $2 WHERE id_hash = $1`, [q.id_hash, id]);
    await endSome(
      c,
      side,
      `${side.owner} = $1 AND id NOT IN
         (SELECT id FROM ${connections} WHERE ${side.owner} = $1 ORDER BY id = $2 DESC, COALESCE(used_at, made_at) DESC, id DESC LIMIT ${side.most})`,
      [q.owner, id],
      "many",
    );
    await made?.(c, { id, owner: String(q.owner), app: String(q.app) });
    return { tokens: await newTokens(c, id, side), accountId: String(q.owner), app: String(q.app), to: who.email, lang: who.lang };
  });
}

/* whoever a token's connection belongs to, locked first (Side.lockOwner) */
async function lockOwnerOf(c: PoolClient, hash: string, side: Side): Promise<void> {
  if (!side.lockOwner) return;
  const { rows } = await c.query(`SELECT k.${side.owner} AS owner FROM ${side.tables.tokens} t JOIN ${side.tables.connections} k ON k.id = t.connection_id WHERE t.token_hash = $1`, [hash]);
  if (rows[0]) await side.lockOwner(c, String(rows[0].owner));
}

/** New tokens for a renewing one (used once), or null. One used again later than AGAIN_SECONDS ends the connection, and so
    does a refusal: the app drops its tokens then, and the settings would go on listing a connection nobody holds.
    Diwan's switch and his plan refuse no renewal: they are asked on every read (app/api/mcp). */
export function renew(token: string, clientId: string, side: Side = STORE): Promise<Tokens | null> {
  const { connections, tokens } = side.tables;
  return inOne(async (c) => {
    await lockOwnerOf(c, tokenHash(token), side);
    const { rows } = await c.query(
      `SELECT t.token_hash, t.expires_at <= now()${side.days ? " OR k.ends_at <= now()" : ""} AS old, k.id, k.${side.owner} AS owner, k.client_id, k.password_mark
         FROM ${tokens} t JOIN ${connections} k ON k.id = t.connection_id
        WHERE t.token_hash = $1 AND t.kind = 'refresh' FOR UPDATE OF k`,
      [tokenHash(token)],
    );
    const t = rows[0];
    if (!t || t.client_id !== clientId || GONE_IDS.includes(String(t.client_id))) return null;
    if (t.old) {
      /* a newer token of the same connection may still work */
      await endSome(c, side, `id = $1 AND (${side.days ? "ends_at <= now() OR " : ""}NOT EXISTS (SELECT 1 FROM ${tokens} WHERE connection_id = $1 AND kind = 'refresh' AND expires_at > now()))`, [t.id], "time");
      return null;
    }
    /* read again under the connection's lock: another request may have used it while this one waited */
    const { rows: now } = await c.query(`SELECT used_at IS NULL AS first, used_at < now() - make_interval(secs => $2) AS late FROM ${tokens} WHERE token_hash = $1`, [t.token_hash, side.againSeconds ?? AGAIN_SECONDS]);
    if (now[0]?.late || !(await side.stands(c, t.owner, t.password_mark))) {
      await endSome(c, side, `id = $1`, [t.id], now[0]?.late ? "stolen" : "gone");
      return null;
    }
    await c.query(`UPDATE ${tokens} SET used_at = COALESCE(used_at, now()) WHERE token_hash = $1`, [t.token_hash]);
    if (side.againSeconds !== undefined && now[0]?.first) {
      /* the app holds this one: what was given beside it ends, and the one before it can't be used again. Kept as used
         long ago, so whoever still brings one is the thief the check above looks for. */
      await c.query(`UPDATE ${tokens} SET used_at = '-infinity' WHERE connection_id = $1 AND kind = 'refresh' AND token_hash <> $2`, [t.id, t.token_hash]);
      await c.query(`DELETE FROM ${tokens} WHERE connection_id = $1 AND kind = 'access'`, [t.id]);
    }
    return newTokens(c, String(t.id), side);
  });
}

type Revoked = { accountId: string; app: string };
/** An app ends a token of its own (RFC 7009). Its renewing token, also one already changed for a new one, ends the whole
    connection: whose it was. The token it reads with ends alone, as the app can still renew: null, as for a token that is
    not ours. "other-app": it names another app than the token's. `gone`: told of it in the same transaction. */
export function revoke(token: string, clientId: string | null, side: Side = STORE, gone?: (c: Q, was: Revoked) => Promise<void>): Promise<Revoked | "other-app" | null> {
  const { connections, tokens } = side.tables;
  const hash = tokenHash(token);
  return inOne(async (c) => {
    await lockOwnerOf(c, hash, side);
    const { rows } = await c.query(`SELECT t.kind, k.id, k.client_id FROM ${tokens} t JOIN ${connections} k ON k.id = t.connection_id WHERE t.token_hash = $1`, [hash]);
    const t = rows[0];
    if (!t) return null;
    if (clientId && clientId !== t.client_id) return "other-app";
    if (t.kind === "access") {
      await c.query(`DELETE FROM ${tokens} WHERE token_hash = $1`, [hash]);
      return null;
    }
    const { rows: ended } = await c.query(`DELETE FROM ${connections} WHERE id = $1 RETURNING ${side.owner} AS owner, app`, [t.id]);
    if (!ended[0]) return null;
    const was: Revoked = { accountId: String(ended[0].owner), app: String(ended[0].app) };
    await gone?.(c, was);
    return was;
  });
}

/** The store an app's token reads, or null: no such token, ended, a new password since, or the store is suspended */
export async function readerOf(token: string, side: Side = STORE): Promise<{ accountId: string; connection: string; app: string } | null> {
  if (!token || token.length > 100) return null;
  const q = await db();
  const { rows } = await q.query(
    `SELECT k.id, k.app, k.${side.owner} AS owner, k.password_mark, k.used_at IS NULL OR k.used_at < now() - interval '1 minute' AS stale
       FROM ${side.tables.tokens} t JOIN ${side.tables.connections} k ON k.id = t.connection_id
      WHERE t.token_hash = $1 AND t.kind = 'access' AND t.expires_at > now() AND k.client_id <> ALL($2)${side.days ? " AND k.ends_at > now()" : ""}`,
    [tokenHash(token), GONE_IDS],
  );
  const k = rows[0];
  if (!k || !(await side.stands(q, k.owner, k.password_mark))) return null;
  if (k.stale) q.query(`UPDATE ${side.tables.connections} SET used_at = now() WHERE id = $1`, [k.id]).catch(() => {});
  return { accountId: String(k.owner), connection: String(k.id), app: String(k.app) };
}

/** The apps connected to a store, newest first (the ones an older password allowed are gone) */
export async function connectionsOf(accountId: string): Promise<AppConnection[]> {
  const q = await db();
  const { rows: a } = await q.query(`SELECT password_hash FROM accounts WHERE id = $1`, [accountId]);
  const { rows } = await q.query(`SELECT id, client_id, app, made_at, used_at FROM app_connections WHERE account_id = $1 AND password_mark = $2 AND client_id <> ALL($3) ORDER BY id DESC`, [accountId, markOf(a[0]?.password_hash), GONE_IDS]);
  return rows.map((r) => ({ id: String(r.id), of: appOfClient(String(r.client_id)), app: String(r.app), madeAt: new Date(r.made_at).toISOString(), usedAt: r.used_at ? new Date(r.used_at).toISOString() : null }));
}

/** Ends one connection of this store: its tokens go with it. The app's name, or null when it was gone already */
export async function disconnect(accountId: string, id: string): Promise<string | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const { rows } = await (await db()).query(`DELETE FROM app_connections WHERE id = $1 AND account_id = $2 RETURNING app`, [id, accountId]);
  return rows[0] ? String(rows[0].app) : null;
}
