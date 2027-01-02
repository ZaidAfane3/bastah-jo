/* «Diwan في Claude» the whole way through on a real Postgres: a staff member's Claude asks, they allow it with their own
   password, it reads Diwan, and everything that must stop it does; a merchant's tokens and Diwan's never open each other's
   doors. It writes rows and turns the switch on and off, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment of a database on this computer whose name ends in _test, with no other test in it at the same time:
     LOCAL_PG=1 DATABASE_URL=postgres://.../diwan_connect_test npx vitest run server/staffConnect/connect.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffConnection } from "@/components/diwan/staffClaude";
import { storeToday } from "@/components/jordanTime";
import { PLANS_DEFAULT } from "@/components/plans";
import { challengeOf } from "../connect/access";
import { CLAUDE_CALLBACK, REGISTERED_ID } from "../connect/clients";
import { emailKey, seal } from "../crypto";

/* the emailed code of a sign-in, without an email */
vi.mock("../emailVerify", async (real) => ({ ...(await real<object>()), checkCodeFor: async () => ({ result: "ok", emailHash: signing.hash }) }));
const signing = vi.hoisted(() => ({ hash: "" }));
const may = vi.hoisted(() => ({ not: [] as string[] }));
vi.mock("@/components/diwan/perms", async (real) => ({ ...(await real<object>()), can: (_s: unknown, p: string) => !may.not.includes(p) }));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const HOST = "localhost:3999";
const BASE = `http://${HOST}`;
const VERIFIER = "v".repeat(50);
const PASSWORD = "A long staff password 7";
type Json = Record<string, unknown>;

describe.skipIf(!ok)("a staff member's Claude reads Diwan, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let hash = "";
  let n = Date.now() % 1_000_000_000;
  let ip = 0;

  const turn = async (on: boolean) => {
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('staff_claude', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ on })]);
  };

  type Member = { id: string; name: string; cookie: string };
  const signIn = async (id: string, verified = true) => {
    const res = NextResponse.json({});
    await (await import("../staff")).startStaffSession(res, new NextRequest(`${BASE}/`, { headers: { host: HOST } }), id, hash, verified);
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  };
  async function member(verified = true): Promise<Member> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, $2, 'owner', $3) RETURNING id`, [`staff${k}@example.test`, `Staff ${k}`, hash]);
    return { id: String(rows[0].id), name: `Staff ${k}`, cookie: await signIn(String(rows[0].id), verified) };
  }
  type Store = { id: string; no: number; slug: string; cookie: string };
  async function store(name?: string): Promise<Store> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash, created_at) VALUES ('Merchant Hidden', $1, $2, 'none', now() - interval '200 days') RETURNING id`, [seal(`merchant${k}@example.test`), `07${String(k).padStart(8, "0").slice(-8)}`]);
    const id = String(rows[0].id);
    const slug = `dwn-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, phone, pickup_address, setup_done, published, opened_at, plan, plan_paid_until, product_count, last_seen_at) VALUES ($1, $2, $3, '0790000009', 'Hidden street 5', 6, true, now(), 'growth', current_date + 20, 4, now())
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $3, phone = '0790000009', pickup_address = 'Hidden street 5', setup_done = 6, published = true, opened_at = now(), plan = 'growth', plan_paid_until = current_date + 20, product_count = 4, last_seen_at = now()`,
      [id, name ?? slug, slug],
    );
    await (await import("../shops")).prepareShops();
    const no = (await (await import("../storeNumber")).giveStoreNumber(pool, id)) ?? 0;
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`${BASE}/`, { headers: { host: HOST } }), id);
    return { id, no, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }

  const req = (path: string, o: { cookie?: string; body?: unknown; form?: Record<string, string>; method?: string; headers?: Record<string, string> } = {}) =>
    new NextRequest(`${BASE}${path}`, {
      method: o.method ?? (o.body !== undefined || o.form ? "POST" : "GET"),
      headers: { host: HOST, "cf-connecting-ip": `10.9.${ip >> 8}.${ip & 255}`, ...(path.startsWith("/api/diwan/mcp") || o.form ? {} : { origin: BASE }), ...(o.cookie ? { cookie: o.cookie } : {}), "content-type": o.form ? "application/x-www-form-urlencoded" : "application/json", ...o.headers },
      ...(o.form ? { body: new URLSearchParams(o.form).toString() } : o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
    });
  const said = async (r: Response) => ({ status: r.status, headers: r.headers, body: (await r.json().catch(() => ({}))) as Json });

  const DIWAN = `${BASE}/api/diwan/mcp`;
  const SHOP = `${BASE}/api/mcp`;
  const ask = async (resource: string, over: Record<string, string> = {}) => {
    const { GET } = await import("@/app/api/oauth/authorize/route");
    const sp = new URLSearchParams({ response_type: "code", client_id: REGISTERED_ID, redirect_uri: CLAUDE_CALLBACK, code_challenge: challengeOf(VERIFIER), code_challenge_method: "S256", state: "s t&1", resource, ...over });
    if (!resource) sp.delete("resource");
    return new URL((await GET(req(`/api/oauth/authorize?${sp}`))).headers.get("location") ?? "");
  };
  const askId = async (resource = DIWAN) => (await ask(resource)).searchParams.get("request") ?? "";
  const page = async (m: { cookie?: string }, id: string) => said(await (await import("@/app/api/diwan/claude/request/route")).GET(req(`/api/diwan/claude/request?id=${id}`, { cookie: m.cookie }), {} as never));
  const press = async (m: { cookie?: string }, id: string, over: Json = {}, headers?: Record<string, string>) =>
    said(await (await import("@/app/api/diwan/claude/request/route")).POST(req("/api/diwan/claude/request", { cookie: m.cookie, body: { id, allow: true, myPassword: PASSWORD, ...over }, headers }), {} as never));
  const pressShop = async (s: Store, id: string) => said(await (await import("@/app/api/connections/request/route")).POST(req("/api/connections/request", { cookie: s.cookie, body: { id, allow: true } })));
  const codeIn = (r: { body: Json }) => new URL(String(r.body.to)).searchParams.get("code") ?? "";
  const token = async (form: Record<string, string>) => {
    const r = await said(await (await import("@/app/api/oauth/token/route")).POST(req("/api/oauth/token", { form: { client_id: REGISTERED_ID, ...form } })));
    return { status: r.status, body: r.body as { access_token: string; refresh_token: string; scope?: string; error?: string } };
  };
  const change = (code: string, resource: string, over: Record<string, string> = {}) => token({ grant_type: "authorization_code", code, redirect_uri: CLAUDE_CALLBACK, code_verifier: VERIFIER, ...(resource ? { resource } : {}), ...over });
  const renew = (t: string, resource = "") => token({ grant_type: "refresh_token", refresh_token: t, ...(resource ? { resource } : {}) });
  const revoke = async (t: string) => (await (await import("@/app/api/oauth/revoke/route")).POST(req("/api/oauth/revoke", { form: { token: t } }))).status;
  const connect = async (m: Member) => (await change(codeIn(await press(m, await askId())), DIWAN)).body;
  const connectShop = async (s: Store) => (await change(codeIn(await pressShop(s, await askId(SHOP))), SHOP)).body;
  const rpc = async (access: string, method: string, params: Json = {}, headers: Record<string, string> = {}) =>
    said(await (await import("@/app/api/diwan/mcp/route")).POST(req("/api/diwan/mcp", { body: { jsonrpc: "2.0", id: 1, method, params }, headers: { ...(access ? { authorization: `Bearer ${access}` } : {}), ...headers } })));
  const ping = async (access: string) => (await rpc(access, "ping")).status;
  const shopPing = async (access: string) => (await (await import("@/app/api/mcp/route")).POST(req("/api/mcp", { body: { jsonrpc: "2.0", id: 1, method: "ping" }, headers: { authorization: `Bearer ${access}` } }))).status;
  const tool = async (access: string, name: string, args: Json = {}) => {
    const r = await rpc(access, "tools/call", { name, arguments: args });
    const res = r.body.result as { content?: { text: string }[]; isError?: boolean } | undefined;
    const text = res?.content?.[0].text ?? "";
    return { status: r.status, bad: !!res?.isError, text, error: r.body.error as { message: string } | undefined, said: (res?.isError || !text ? {} : JSON.parse(text)) as Json & { list: Json[] } };
  };
  const list = async (m: Member) => (await said(await (await import("@/app/api/diwan/claude/route")).GET(req("/api/diwan/claude", { cookie: m.cookie }), {} as never))).body as { on: boolean; mine: StaffConnection[]; others: { id: string; who: { id: string } }[] | null };
  const disconnect = async (m: Member, id: string) => (await (await import("@/app/api/diwan/claude/route")).POST(req("/api/diwan/claude", { cookie: m.cookie, body: { disconnect: id } }), {} as never)).status;
  const logOf = async (staffId: string) => (await pool.query(`SELECT action, target_type, target_id, meta, staff_id::text FROM audit_log WHERE action LIKE 'claude.%' AND (staff_id = $1 OR (target_type = 'staff' AND target_id = $1::text)) ORDER BY id`, [staffId])).rows;
  const contactsShownBy = async (staffId: string) => (await pool.query(`SELECT target_id, meta FROM audit_log WHERE action = 'shop.contacts' AND staff_id = $1 ORDER BY id`, [staffId])).rows;
  const patchStaff = async (by: Member, id: string, body: Json) =>
    (await (await import("@/app/api/diwan/staff/[id]/route")).PATCH(req(`/api/diwan/staff/${id}`, { method: "PATCH", cookie: by.cookie, body: { ...body, myPassword: PASSWORD } }), { params: Promise.resolve({ id }) } as never)).status;

  beforeAll(async () => {
    pool = await (await import("../db")).db();
    hash = await (await import("../auth")).hashPassword(PASSWORD);
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify(PLANS_DEFAULT)]);
  }, 60_000);
  beforeEach(async () => {
    may.not = [];
    ip++;
    await turn(true);
  });

  it("from Claude's first ask to an answer, and out again", async () => {
    const m = await member();
    const to = await ask(DIWAN);
    expect(to.origin + to.pathname).toBe(`${BASE}/diwan/allow`);
    const id = to.searchParams.get("request") ?? "";
    expect(await page(m, id)).toMatchObject({ status: 200, body: { result: "ok", app: "Claude", host: "claude.ai" } });
    const back = await press(m, id);
    expect(String(back.body.to).startsWith(`${CLAUDE_CALLBACK}?`)).toBe(true);
    expect(new URL(String(back.body.to)).searchParams.get("state")).toBe("s t&1");
    /* answered once */
    expect((await press(m, id, { myPassword: `${PASSWORD} ` })).status).toBe(404);
    const t = await change(codeIn(back), DIWAN);
    expect(t.body.scope).toBe("diwan:read");
    const hello = (await rpc(t.body.access_token, "initialize", { protocolVersion: "2025-06-18" })).body.result as { serverInfo: { name: string } };
    expect(hello.serverInfo.name).toBe("bastah-diwan");
    expect(((await rpc(t.body.access_token, "tools/list")).body.result as { tools: unknown[] }).tools).toHaveLength(7);
    expect((await tool(t.body.access_token, "platform_overview")).bad).toBe(false);
    const mine = await list(m);
    expect(mine.mine.map((c) => c.app)).toEqual(["Claude"]);
    expect(await disconnect(m, mine.mine[0].id)).toBe(200);
    expect(await ping(t.body.access_token)).toBe(401);
    expect((await renew(t.body.refresh_token, DIWAN)).body.error).toBe("invalid_grant");
    expect((await logOf(m.id)).map((r) => [r.action, r.meta.app, r.meta.tool ?? null])).toEqual([["claude.connected", "Claude", null], ["claude.asked", "Claude", "platform_overview"], ["claude.disconnected", "Claude", null]]);
  }, 60_000);

  it("a merchant's tokens and codes open nothing of Diwan's, and Diwan's nothing of a merchant's", async () => {
    const [m, s] = [await member(), await store()];
    const [d, w] = [await connect(m), await connectShop(s)];
    expect([await ping(d.access_token), await shopPing(w.access_token)]).toEqual([200, 200]);
    expect([await ping(w.access_token), await shopPing(d.access_token)]).toEqual([401, 401]);

    /* renewing at the other's address gets nothing, and harms nothing */
    expect((await renew(w.refresh_token, DIWAN)).body).toEqual({ error: "invalid_grant" });
    expect((await renew(d.refresh_token, SHOP)).body).toEqual({ error: "invalid_grant" });
    expect([await ping(d.access_token), await shopPing(w.access_token)]).toEqual([200, 200]);
    const [d2, w2] = [await renew(d.refresh_token, DIWAN), await renew(w.refresh_token, SHOP)];
    expect([d2.body.scope, w2.body.scope]).toEqual(["diwan:read", "store:read"]);
    expect([await ping(w2.body.access_token), await shopPing(d2.body.access_token)]).toEqual([401, 401]);
    /* with no address named, each is still only its own */
    const [d3, w3] = [await renew(d2.body.refresh_token), await renew(w2.body.refresh_token)];
    expect([d3.body.scope, w3.body.scope]).toEqual(["diwan:read", "store:read"]);
    expect([await ping(d3.body.access_token), await shopPing(d3.body.access_token), await ping(w3.body.access_token), await shopPing(w3.body.access_token)]).toEqual([200, 401, 401, 200]);

    /* a code given for one is not exchanged at the other, and still works where it belongs */
    const [dc, wc] = [codeIn(await press(m, await askId())), codeIn(await pressShop(s, await askId(SHOP)))];
    expect((await change(dc, SHOP)).body.error).toBe("invalid_grant");
    expect((await change(wc, DIWAN)).body.error).toBe("invalid_grant");
    expect([(await change(dc, DIWAN)).status, (await change(wc, SHOP)).status]).toEqual([200, 200]);

    /* a request made for one can't be answered on the other's page */
    const [dq, wq] = [await askId(), await askId(SHOP)];
    expect([(await press(m, wq)).status, (await pressShop(s, dq)).status]).toEqual([404, 404]);
    expect((await ask("")).pathname).toBe("/connect");
    expect((await ask(`${BASE}/api/other`)).searchParams.get("error")).toBe("invalid_target");

    /* an app ends its own token, whichever side it is of, and only that */
    expect(await revoke(d3.body.refresh_token)).toBe(200);
    expect([await ping(d3.body.access_token), await shopPing(w3.body.access_token)]).toEqual([401, 200]);
    expect(await revoke(w3.body.refresh_token)).toBe(200);
    expect(await shopPing(w3.body.access_token)).toBe(401);
    const { rows } = await pool.query(`SELECT (SELECT count(*) FROM app_connections WHERE account_id = $1)::int AS shop, (SELECT count(*) FROM staff_connections WHERE staff_id = $2)::int AS staff`, [s.id, m.id]);
    /* the second of each, made above, stays */
    expect(rows[0]).toEqual({ shop: 1, staff: 1 });
  }, 60_000);

  it("is off until it is turned on, and off again for what was connected", async () => {
    const m = await member();
    /* and for no other app, on or off (owner, 1 Jan 2027) */
    for (const [client_id, redirect_uri] of [["chatgpt", "https://chatgpt.com/connector_platform_oauth_redirect"], ["https://chatgpt.com/oauth/client.json", "https://chatgpt.com/connector_platform_oauth_redirect"], ["perplexity", "https://www.perplexity.ai/rest/connections/oauth_callback"]])
      expect((await ask(DIWAN, { client_id, redirect_uri })).href, client_id).toBe(`${BASE}/diwan/allow?error=1`);
    await pool.query(`DELETE FROM platform_settings WHERE key = 'staff_claude'`);
    const pr = (await import("@/app/.well-known/oauth-protected-resource/[[...path]]/route")).GET;
    const as = (await import("@/app/.well-known/oauth-authorization-server/[[...path]]/route")).GET;
    const known = async () => [(await pr(req("/.well-known/oauth-protected-resource/api/diwan/mcp"))).status, (await as(req("/.well-known/oauth-authorization-server/api/diwan/mcp"))).status];
    expect(await known()).toEqual([404, 404]);
    expect((await ask(DIWAN)).href).toContain(`${CLAUDE_CALLBACK}?error=temporarily_unavailable`);
    expect(await rpc("", "ping")).toMatchObject({ status: 403, body: { error: "off" } });
    expect((await rpc("", "ping")).headers.get("www-authenticate")).toBeNull();

    await turn(true);
    expect(await known()).toEqual([200, 200]);
    expect(await (await pr(req("/.well-known/oauth-protected-resource/api/diwan/mcp"))).json()).toMatchObject({ resource: DIWAN, scopes_supported: ["diwan:read"] });
    /* the merchants' own answers are not Diwan's */
    expect(await (await pr(req("/.well-known/oauth-protected-resource"))).json()).toMatchObject({ resource: SHOP, scopes_supported: ["store:read", "offline_access"], resource_name: "Bastah" });
    const t = await connect(m);
    const [waiting, code] = [await askId(), codeIn(await press(m, await askId()))];

    await turn(false);
    expect((await tool(t.access_token, "platform_overview")).status).toBe(403);
    expect(await renew(t.refresh_token, DIWAN)).toEqual({ status: 503, body: { error: "temporarily_unavailable" } });
    expect((await renew(t.refresh_token)).body.error).toBe("invalid_grant");
    expect((await change(code, DIWAN)).status).toBe(503);
    expect((await change(code, "")).body.error).toBe("invalid_grant");
    expect(await page(m, waiting)).toMatchObject({ status: 403, body: { result: "off" } });
    expect(await press(m, waiting)).toMatchObject({ status: 403, body: { result: "off" } });
    /* ending one works all the same */
    const l = await list(m);
    expect([l.on, l.mine.length]).toEqual([false, 1]);

    await turn(true);
    expect(await ping(t.access_token)).toBe(200);
    await turn(false);
    expect(await disconnect(m, l.mine[0].id)).toBe(200);
    await turn(true);
    expect(await ping(t.access_token)).toBe(401);
  }, 60_000);

  it("is allowed only with a full sign-in, from Diwan's own page, with their own password typed again", async () => {
    const m = await member();
    const id = await askId();
    const none = async () => (await pool.query(`SELECT count(*)::int AS n FROM staff_connect_requests WHERE staff_id IS NOT NULL AND staff_id = $1`, [m.id])).rows[0].n;
    expect((await page({}, id)).status).toBe(401);
    expect((await press({}, id)).status).toBe(401);
    /* before the emailed code */
    expect((await press({ cookie: await signIn(m.id, false) }, id)).status).toBe(401);
    /* a merchant's sign-in */
    expect((await press(await store(), id)).status).toBe(401);
    /* another site's page */
    expect((await press(m, id, {}, { origin: "https://evil.test" })).status).toBe(403);
    expect(await press(m, id, { myPassword: "" })).toMatchObject({ body: { result: "password" } });
    expect(await press(m, id, { myPassword: undefined })).toMatchObject({ body: { result: "password" } });
    expect(await press(m, id, { myPassword: "not my password" })).toMatchObject({ body: { result: "password" } });
    expect(await none()).toBe(0);
    may.not = ["shops.read"];
    expect((await press(m, id)).status).toBe(403);
    may.not = [];
    expect((await press(m, id)).status).toBe(200);
    /* Cancel needs no password, and gives the app no code */
    const no = await press(m, await askId(), { allow: false, myPassword: undefined });
    expect(String(no.body.to)).toContain("error=access_denied");
    expect(codeIn(no)).toBe("");
    /* nor does the staff cookie alone ask anything */
    expect((await rpc("", "ping", {}, { cookie: m.cookie })).status).toBe(401);
  }, 60_000);

  it("stops at once when they are removed, get a new password or lose the permission", async () => {
    const [boss, a, b, c, d] = [await member(), await member(), await member(), await member(), await member()];
    const [ta, tb, tc, td] = [await connect(a), await connect(b), await connect(c), await connect(d)];
    const waiting = codeIn(await press(a, await askId()));

    expect(await patchStaff(boss, a.id, { action: "active", active: false })).toBe(200);
    expect([await ping(ta.access_token), await ping(tb.access_token)]).toEqual([401, 200]);
    expect((await renew(ta.refresh_token, DIWAN)).body.error).toBe("invalid_grant");
    expect((await change(waiting, DIWAN)).body.error).toBe("invalid_grant");
    expect((await logOf(a.id)).at(-1)).toMatchObject({ action: "claude.disconnected", staff_id: boss.id, target_id: a.id, meta: { why: "access" } });
    /* let in again: what they had connected doesn't come back */
    expect(await patchStaff(boss, a.id, { action: "active", active: true })).toBe(200);
    expect(await ping(ta.access_token)).toBe(401);

    expect(await patchStaff(boss, b.id, { action: "password", password: "Another long password 8" })).toBe(200);
    expect(await ping(tb.access_token)).toBe(401);
    expect((await logOf(b.id)).at(-1)).toMatchObject({ action: "claude.disconnected", meta: { why: "password" } });

    /* a password changed anywhere else, and an account switched off straight in the table */
    await pool.query(`UPDATE staff SET password_hash = $2 WHERE id = $1`, [c.id, `${hash}x`]);
    expect(await ping(tc.access_token)).toBe(401);
    expect((await renew(tc.refresh_token, DIWAN)).body.error).toBe("invalid_grant");
    expect((await logOf(c.id)).at(-1)).toMatchObject({ action: "claude.disconnected", meta: { why: "gone" } });
    await pool.query(`UPDATE staff SET active = false WHERE id = $1`, [d.id]);
    expect(await ping(td.access_token)).toBe(401);
    await pool.query(`UPDATE staff SET active = true WHERE id = $1`, [d.id]);
    expect(await ping(td.access_token)).toBe(200);

    may.not = ["tickets"];
    expect((await tool(td.access_token, "find_tickets")).error?.message).toMatch(/Unknown tool/);
    expect((await tool(td.access_token, "waiting_for_staff")).said.waiting).not.toHaveProperty("support_tickets");
    may.not = ["shops.read"];
    expect(await ping(td.access_token)).toBe(401);
  }, 60_000);

  it("lasts 30 days however often it is renewed, and a used key that comes back ends it", async () => {
    const m = await member();
    const t = await connect(m);
    const { rows } = await pool.query(`SELECT id, round(extract(epoch FROM ends_at - made_at) / 86400)::int AS days FROM staff_connections WHERE staff_id = $1`, [m.id]);
    expect(rows[0].days).toBe(30);
    await pool.query(`UPDATE staff_connections SET ends_at = now() + interval '5 minutes' WHERE id = $1`, [rows[0].id]);
    const t2 = await renew(t.refresh_token, DIWAN);
    const far = await pool.query(`SELECT bool_and(x.expires_at <= k.ends_at) AS within FROM staff_connect_tokens x JOIN staff_connections k ON k.id = x.connection_id WHERE k.id = $1 AND x.used_at IS NULL AND x.kind = 'refresh'`, [rows[0].id]);
    expect(far.rows[0].within).toBe(true);
    await pool.query(`UPDATE staff_connections SET ends_at = now() - interval '1 second' WHERE id = $1`, [rows[0].id]);
    expect(await ping(t2.body.access_token)).toBe(401);
    expect((await renew(t2.body.refresh_token, DIWAN)).body.error).toBe("invalid_grant");
    expect((await list(m)).mine).toEqual([]);

    const s = await connect(m);
    const s2 = await renew(s.refresh_token, DIWAN);
    /* its answer was lost: for some seconds only */
    await pool.query(`UPDATE staff_connect_tokens SET used_at = now() - interval '12 seconds' WHERE used_at IS NOT NULL AND connection_id IN (SELECT id FROM staff_connections WHERE staff_id = $1)`, [m.id]);
    expect((await renew(s.refresh_token, DIWAN)).body.error).toBe("invalid_grant");
    expect(await ping(s2.body.access_token)).toBe(401);
    expect((await logOf(m.id)).at(-1)).toMatchObject({ action: "claude.disconnected", meta: { why: "stolen" } });
  }, 60_000);

  it("renewed by several at the same moment, one of them goes on and the rest end", async () => {
    const m = await member();
    const t = await connect(m);
    const same = (await Promise.all([1, 2, 3].map(() => renew(t.refresh_token, DIWAN)))).map((r) => r.body);
    /* any of the three answers may be the one that arrived */
    expect(await Promise.all(same.map((s) => ping(s.access_token)))).toEqual([200, 200, 200]);
    const next = (await renew(same[1].refresh_token, DIWAN)).body;
    expect(await ping(next.access_token)).toBe(200);
    expect(await Promise.all([t, ...same].map((s) => ping(s.access_token)))).toEqual([401, 401, 401, 401]);
    const alive = await pool.query(`SELECT count(*)::int AS n FROM staff_connect_tokens x JOIN staff_connections k ON k.id = x.connection_id WHERE k.staff_id = $1 AND x.kind = 'refresh' AND x.used_at IS NULL`, [m.id]);
    expect(alive.rows[0].n).toBe(1);
    /* its own answer lost: asked again at once, it still goes on */
    const again = (await renew(same[1].refresh_token, DIWAN)).body;
    expect(await ping(again.access_token)).toBe(200);
    /* whoever kept one of the others is found out, and everything ends */
    expect((await renew(same[0].refresh_token, DIWAN)).body.error).toBe("invalid_grant");
    expect([await ping(next.access_token), await ping(again.access_token)]).toEqual([401, 401]);
    expect((await logOf(m.id)).at(-1)).toMatchObject({ meta: { why: "stolen" } });
    /* nor does the one before it start another chain, even in the same seconds */
    const u = await connect(m);
    const u2 = (await renew(u.refresh_token, DIWAN)).body;
    await renew(u2.refresh_token, DIWAN);
    expect((await renew(u.refresh_token, DIWAN)).body.error).toBe("invalid_grant");

    /* the merchants' are as they were: each goes on */
    const w = await connectShop(await store());
    const both = (await Promise.all([1, 2].map(() => renew(w.refresh_token, SHOP)))).map((r) => r.body);
    await renew(both[0].refresh_token, SHOP);
    expect((await renew(both[1].refresh_token, SHOP)).status).toBe(200);
    expect([await shopPing(both[0].access_token), await shopPing(both[1].access_token)]).toEqual([200, 200]);
  }, 60_000);

  it("waits its turn behind a change to the member, holding nothing that change needs", async () => {
    const boss = await member();
    /* each of the four that lock a member's rows, against access being taken away at the same moment */
    for (const what of ["code", "renew", "revoke", "disconnect"] as const) {
      const m = await member();
      const t = await connect(m);
      const code = codeIn(await press(m, await askId()));
      const id = (await list(m)).mine[0].id;
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await c.query(`SELECT 1 FROM staff WHERE id = $1 FOR UPDATE`, [m.id]);
        const going: Promise<unknown> = what === "code" ? change(code, DIWAN) : what === "renew" ? renew(t.refresh_token, DIWAN) : what === "revoke" ? revoke(t.refresh_token) : disconnect(boss, id);
        await vi.waitFor(async () => expect((await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`)).rows[0].n).toBe(1), { timeout: 5_000 });
        /* what the staff route does, in its order: it would fail here if the other one held them */
        await c.query(`SET LOCAL lock_timeout = '700ms'`);
        await c.query(`UPDATE staff SET active = false WHERE id = $1`, [m.id]);
        const { endStaffConnections } = await import("./access");
        await endStaffConnections(req("/"), boss.id, m.id, "access", c);
        await c.query("COMMIT");
        const r = (await going) as { body?: { error?: string } };
        if (what === "code" || what === "renew") expect(r.body?.error, what).toBe("invalid_grant");
      } finally {
        await c.query("ROLLBACK").catch(() => {});
        c.release();
      }
      const { rows } = await pool.query(`SELECT (SELECT count(*) FROM staff_connections WHERE staff_id = $1)::int + (SELECT count(*) FROM staff_connect_requests WHERE staff_id = $1)::int AS n`, [m.id]);
      expect(rows[0].n, what).toBe(0);
      expect((await logOf(m.id)).filter((l) => l.action === "claude.disconnected"), what).toHaveLength(1);
    }
  }, 60_000);

  it("a member's own new password ends theirs, in the log as it is saved", async () => {
    const m = await member();
    const t = await connect(m);
    const { rows } = await pool.query(`UPDATE staff SET must_change_password = true WHERE id = $1 RETURNING email`, [m.id]);
    signing.hash = String(emailKey(rows[0].email));
    await pool.query(`UPDATE staff SET email_hash = $2 WHERE id = $1`, [m.id, signing.hash]);
    const res = NextResponse.json({});
    await (await import("../staffSignin")).startSignin(res, req("/"), m.id, hash);
    const cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    const { POST } = await import("@/app/api/diwan/auth/code/route");
    expect(await (await POST(req("/api/diwan/auth/code", { cookie, body: { code: "123456", newPassword: "Another long password 8" } }))).json()).toEqual({ result: "ok" });
    expect(await ping(t.access_token)).toBe(401);
    expect((await logOf(m.id)).filter((l) => l.action === "claude.disconnected")).toMatchObject([{ staff_id: m.id, meta: { app: "Claude", why: "password" } }]);
  }, 60_000);

  it("one that ended by itself gets its line at the daily clean-up, once", async () => {
    const [a, b, c, d] = [await member(), await member(), await member(), await member()];
    const t = await connect(a);
    for (const m of [b, c, d]) await connect(m);
    await pool.query(`UPDATE staff_connections SET ends_at = now() - interval '1 second' WHERE staff_id = $1`, [b.id]);
    await pool.query(`UPDATE staff SET password_hash = $2 WHERE id = $1`, [c.id, `${hash}y`]);
    await pool.query(`UPDATE staff SET active = false WHERE id = $1`, [d.id]);
    const { deleteEndedRows } = await import("../endedRows");
    expect([await deleteEndedRows(pool), await deleteEndedRows(pool)]).toEqual([true, true]);
    for (const [m, why] of [[b, "time"], [c, "gone"], [d, "access"]] as const) {
      const ended = (await logOf(m.id)).filter((l) => l.action === "claude.disconnected");
      expect(ended.map((l) => [l.staff_id, l.target_id, l.meta]), why).toEqual([[m.id, m.id, { app: "Claude", why }]]);
    }
    expect((await logOf(a.id)).map((l) => l.action)).toEqual(["claude.connected"]);
    expect(await ping(t.access_token)).toBe(200);
  }, 60_000);

  it("each sees and ends their own; whoever may manage staff, everyone's", async () => {
    const [a, b] = [await member(), await member()];
    const [ta, tb] = [await connect(a), await connect(b)];
    const [ca, cb] = [(await list(a)).mine[0], (await list(b)).mine[0]];
    may.not = ["staff"];
    expect((await list(a)).others).toBeNull();
    await disconnect(a, cb.id);
    expect(await ping(tb.access_token)).toBe(200);
    may.not = [];
    expect((await list(a)).others?.map((c) => c.id)).toContain(cb.id);
    await disconnect(a, cb.id);
    expect([await ping(tb.access_token), await ping(ta.access_token)]).toEqual([401, 200]);
    expect((await logOf(b.id)).at(-1)).toMatchObject({ action: "claude.disconnected", staff_id: a.id, target_id: b.id });
    expect(ca.who.id).toBe(a.id);
  }, 60_000);

  it("answers what Diwan shows, with the merchant's own details only in the answer about their one store, and one line in the log for each question", async () => {
    const m = await member();
    const s = await store("Lamp shop 0791234567 owner@example.test");
    const secrets = ["Merchant Hidden", "@example.test", "0790000009", "0791234567", "Hidden street", "Secret body", "CLIQ-77441", "Secret Shopper", "reporter-contact", "Secret complaint", "secret-file", "Secret note", "Secret reason", "198.51.100.7", hash];
    const ticket = (await pool.query(`INSERT INTO tickets (account_id, subject, priority) VALUES ($1, $2, 'high') RETURNING id, number`, [s.id, seal("Help, call 0791234567 or me@example.test")])).rows[0];
    await pool.query(`INSERT INTO ticket_messages (ticket_id, author, body) VALUES ($1, 'merchant', $2)`, [ticket.id, seal("Secret body")]);
    await pool.query(`INSERT INTO store_reports (account_id, reporter_kind, reporter_contact, reason, body, ip) VALUES ($1, 'customer', 'reporter-contact', 'scam', 'Secret complaint', '198.51.100.7')`, [s.id]);
    await pool.query(`INSERT INTO documents (account_id, kind, name, note) VALUES ($1, 'other', 'secret-file', 'Secret note')`, [s.id]);
    await pool.query(`INSERT INTO plan_requests (account_id, plan, amount, reference, created_at) VALUES ($1, 'growth', 19.99, 'CLIQ-77441', now() - interval '400 days')`, [s.id]);
    await pool.query(`INSERT INTO email_failures (account_id, kind, ref) VALUES ($1, 'invoice', 'Secret Shopper')`, [s.id]);
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2)`, [s.id, JSON.stringify([{ id: 1, customer: "Secret Shopper", phone: "0790000009", total: 18, status: "delivered", created: Date.now(), items: [] }])]);
    /* a day nobody else's payments are on */
    const day = `19${70 + (n % 29)}-0${1 + (n % 9)}-1${n % 10}`;
    const pay = async (amount: number, method: string) => (await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on, note) VALUES ($1, $2, $3, $5, $4, 'Secret note') RETURNING id`, [s.id, amount, method, day, `CLIQ-77441-${++n}`])).rows[0].id;
    await pool.query(`DELETE FROM payments WHERE paid_on = $1`, [day]);
    await pay(19.99, "cliq");
    await pay(10.01, "cash");
    await pool.query(`INSERT INTO theme_purchases (account_id, theme_id, price, payment_id) VALUES ($1, 'x', 29, $2)`, [s.id, await pay(29, "cliq")]);

    const t = (await connect(m)).access_token;
    const overview = await tool(t, "platform_overview", { period: "30_days" });
    const { GET } = await import("@/app/api/diwan/overview/route");
    const shown = (await (await GET(req("/api/diwan/overview?period=30", { cookie: m.cookie }), {} as never)).json()) as { total: number; waiting: Record<string, number>; sales: { total: string; bars: unknown[] } };
    expect(overview.said).toMatchObject({ stores: { all: shown.total }, sales_of_all_stores: { total: Number(shown.sales.total) } });
    expect((overview.said.sales_of_all_stores as { by_day: unknown[] }).by_day).toHaveLength(30);

    const found = await tool(t, "find_stores", { search: "LAMP shop", status: "open", plan: "launch" });
    expect(found.said.list.find((x) => x.store_number === s.no)).toMatchObject({ store: "Lamp shop [number hidden] [email hidden]", plan: "Launch", status: "open", products: 4 });
    /* asked by the plans' names: "growth" is the top plan, not the one whose id that is */
    expect((await tool(t, "find_stores", { search: "LAMP shop", plan: "growth" })).said.total).toBe(0);
    /* a merchant's own details find nothing */
    for (const q of ["Merchant Hidden", "merchant", "0790000009"]) expect((await tool(t, "find_stores", { search: q })).said.total, q).toBe(0);
    const one = await tool(t, "get_store", { store: `bastah.co/${s.slug}` });
    expect(one.said).toMatchObject({ store_number: s.no, status: "open", plan: "Launch", products: 4, first_opened: storeToday() });
    const own = (await pool.query(`SELECT email, phone FROM accounts WHERE id = $1`, [s.id])).rows[0];
    /* not what was asked: only their last visit, so a question about many stores carries nobody's contacts */
    expect(one.said.merchant).toEqual({ last_visit: storeToday() });
    const whose = await tool(t, "get_store", { store: String(s.no), merchant: true });
    expect(whose.said.merchant).toEqual({ name: "Merchant Hidden", email: own.email, mobile: own.phone, last_visit: storeToday() });
    expect((await tool(t, "get_store", { store: String(s.no), merchant: "yes" })).bad).toBe(true);
    expect(own.email).toMatch(/^merchant\d+@example\.test$/);
    expect(whose.said.link).toBe(one.said.link);
    const nobody = await tool(t, "get_store", { store: "no-such-store-here" });
    expect([nobody.bad, nobody.text]).toEqual([true, expect.stringContaining("No store has this")]);

    const waits = await tool(t, "waiting_for_staff");
    expect((waits.said.longest_waiting as Json[])[0]).toMatchObject({ kind: "plan transfer", age_days: 400 });
    expect(waits.said.waiting).toEqual({ transfers: shown.waiting.transfers, support_tickets: shown.waiting.tickets, bug_reports_and_ideas: shown.waiting.feedback, complaints: shown.waiting.reports, documents: shown.waiting.documents });
    for (const k of ["transfers", "support_tickets", "complaints", "documents"]) expect((waits.said.waiting as Record<string, number>)[k], k).toBeGreaterThan(0);
    const paid = await tool(t, "payments_report", { from: day, to: day });
    expect(paid.said).toMatchObject({ payments: 3, total: 59, for: { plan: { total: 30 }, theme: { payments: 1, total: 29 } }, paid_by: { cliq: { total: 48.99 }, cash: { total: 10.01 } } });
    expect((await tool(t, "payments_report", { from: "2020-01-01", to: "2026-01-01" })).bad).toBe(true);
    const tickets = await tool(t, "find_tickets", { store: String(s.no), priority: "high" });
    expect(tickets.said.list).toMatchObject([{ number: Number(ticket.number), subject: "Help, call [number hidden] or [email hidden]", status: "new", age_days: 0 }]);
    const trouble = await tool(t, "email_and_signin_problems");
    expect((trouble.said.emails as Record<string, number>).never_went_in_30_days).toBeGreaterThan(0);

    for (const x of [overview, found, one, waits, paid, tickets, trouble]) {
      expect([x.status, x.bad]).toEqual([200, false]);
      for (const secret of [...secrets, own.email, own.phone]) {
        expect(x.text, secret).not.toContain(secret);
      }
    }

    /* the log: each question, its store when it is about one, a wrong one too; never what was typed or answered */
    const lines = (await logOf(m.id)).filter((r) => r.action === "claude.asked");
    expect(lines.map((r) => r.meta.tool)).toEqual(["platform_overview", "find_stores", "find_stores", "find_stores", "find_stores", "find_stores", "get_store", "get_store", "get_store", "get_store", "waiting_for_staff", "payments_report", "payments_report", "find_tickets", "email_and_signin_problems"]);
    for (const r of lines) expect([Object.keys(r.meta).sort(), r.target_id]).toEqual([["app", "tool"], ["get_store", "find_tickets"].includes(r.meta.tool) && r.target_id ? s.id : null]);
    expect(lines.filter((r) => r.target_id).length).toBe(3);
    expect(JSON.stringify(lines)).not.toMatch(/lamp|no-such-store|Merchant/i);
    /* whose contacts were given is a line of its own, as the button's, and the store's history shows it */
    expect(await contactsShownBy(m.id)).toEqual([{ target_id: s.id, meta: expect.objectContaining({ app: expect.stringContaining("Claude") }) }]);
  }, 90_000);

  it("gives merchants' contacts within the limit of Diwan's own button, counted together", async () => {
    const [m, s] = [await member(), await store()];
    const t = (await connect(m)).access_token;
    const { contactsPastLimit, CONTACTS_PER_HOUR } = await import("../contactLimit");
    for (let i = 1; i < CONTACTS_PER_HOUR; i++) expect(contactsPastLimit(m.id)).toBe(false);
    const [last, past] = [await tool(t, "get_store", { store: String(s.no), merchant: true }), await tool(t, "get_store", { store: String(s.no), merchant: true })];
    expect(last.said.merchant).toHaveProperty("email");
    expect(past.bad).toBe(false);
    expect(Object.keys(past.said.merchant as Json)).toEqual(["not_given", "last_visit"]);
    expect(await contactsShownBy(m.id)).toHaveLength(1);
  }, 60_000);

  it("Allow is saved in one step: one that could not be kept leaves the request waiting, and a second press works", async () => {
    const m = await member();
    const id = await askId();
    await pool.query(`ALTER TABLE staff_connect_requests ADD CONSTRAINT no_where CHECK (allowed_on IS NULL) NOT VALID`);
    try {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect((await press(m, id)).status).toBeGreaterThanOrEqual(500);
    } finally {
      await pool.query(`ALTER TABLE staff_connect_requests DROP CONSTRAINT no_where`);
    }
    expect((await press(m, id)).status).toBe(200);
  }, 60_000);

  it("says who allowed each connection, when and where; nothing about where for one made before that was kept", async () => {
    const m = await member();
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
    const t = (await change(codeIn(await press(m, await askId(), {}, { "user-agent": ua, "cf-ipcountry": "JO" })), DIWAN)).body;
    expect(await ping(t.access_token)).toBe(200);
    await connect(m);
    await pool.query(`UPDATE staff_connections SET allowed_on = NULL WHERE id = (SELECT max(id) FROM staff_connections WHERE staff_id = $1)`, [m.id]);
    const mine = (await list(m)).mine;
    expect(mine.map((c) => c.on)).toEqual([null, { browser: "Chrome", system: "Windows", country: "JO" }]);
    const { email } = (await pool.query(`SELECT email FROM staff WHERE id = $1`, [m.id])).rows[0];
    for (const c of mine) expect(c.who).toEqual({ id: m.id, name: m.name, email });
  });

  it("writes the line before it answers: a question that can't be logged isn't answered", async () => {
    const m = await member();
    const t = (await connect(m)).access_token;
    await pool.query(`ALTER TABLE audit_log ADD CONSTRAINT no_asked CHECK (action <> 'claude.asked') NOT VALID`);
    try {
      const r = await tool(t, "platform_overview");
      expect([r.bad, r.text]).toEqual([true, expect.stringContaining("could not read Diwan")]);
    } finally {
      await pool.query(`ALTER TABLE audit_log DROP CONSTRAINT no_asked`);
    }
  });

  it("keeps the door: other sites, versions, sizes and too many questions", async () => {
    const m = await member();
    const t = (await connect(m)).access_token;
    const bare = await rpc("", "ping");
    expect([bare.status, bare.headers.get("www-authenticate")]).toEqual([401, `Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource/api/diwan/mcp", scope="diwan:read"`]);
    expect((await rpc(t, "ping", {}, { origin: "https://evil.test" })).status).toBe(403);
    expect((await rpc(t, "ping", {}, { "mcp-protocol-version": "1999-01-01" })).status).toBe(400);
    expect((await rpc(t, "ping", { x: "y".repeat(70_000) })).status).toBe(413);
    const route = await import("@/app/api/diwan/mcp/route");
    expect([route.GET().status, route.DELETE().status]).toEqual([405, 405]);
    /* at the same moment: two of one member's, the third waits its turn */
    const same = await Promise.all([1, 2, 3, 4].map(() => tool(t, "platform_overview")));
    expect(same.filter((r) => r.bad).length).toBe(2);
    expect(same.find((r) => r.bad)?.text).toContain("Ask again in a moment");
    let last = { bad: false, text: "" };
    for (let i = 0; i < 60 && !last.bad; i++) last = await tool(t, "email_and_signin_problems");
    expect(last.text).toContain("Too many questions");
    /* refused ones leave no line, so a flood can't fill the log */
    expect((await logOf(m.id)).filter((r) => r.action === "claude.asked").length).toBeLessThanOrEqual(60);
    /* somebody else still gets an answer */
    expect((await tool((await connect(await member())).access_token, "email_and_signin_problems")).bad).toBe(false);
  }, 90_000);
});
