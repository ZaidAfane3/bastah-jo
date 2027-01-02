/* «بسطة في Claude» the whole way through on a real Postgres: an app asks, the merchant allows it, it reads his store and no
   other, and everything that must end it does. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in
   the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_connect_test npx vitest run server/connect/connect.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PLANS_DEFAULT } from "@/components/plans";
import { jordanDayKey } from "@/components/jordanTime";
import { seal } from "../crypto";
import { challengeOf, takeCode } from "./access";
import { AI_APPS, type AiAppId } from "@/components/aiApps";
import { CHATGPT_FILE, CLAUDE_CALLBACK, REGISTERED_ID } from "./clients";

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
type Json = Record<string, unknown>;

describe.skipIf(!ok)("an app reads a store, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;

  const setting = async (key: string, value: unknown) => {
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  };

  type Store = { id: string; slug: string; cookie: string };
  async function store(plan = "growth"): Promise<Store> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash, created_at) VALUES ('T', $1, $2, 'none', now() - interval '200 days') RETURNING id`, [seal(`c${k}@example.test`), `07${String(k).padStart(8, "0").slice(-8)}`]);
    const id = String(rows[0].id);
    const slug = `con-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, $3) ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, setup_done = 9, published = true, plan = $3`, [id, slug, plan]);
    const products = [
      { id: 1, name: `Cup ${slug}`, price: 9, cost: 3.217, quantity: 2, lowAt: 5, kind: "physical", categories: ["Cups"] },
      { id: 2, name: "Plate", price: 4, quantity: 0, kind: "physical", categories: [] },
      { id: 3, name: "Gone", price: 4, quantity: 3, kind: "physical", categories: [], deletedAt: Date.now() },
    ];
    const orders = [
      { id: 1, customer: "Secret Person", phone: "0790000001", total: 18, status: "delivered", channel: 0, pay: "cash", created: Date.now() - 60_000, city: "Irbid", address: "Street 9", note: "ring twice", items: [{ id: 1, name: `Cup ${slug}`, qty: 2, price: 9 }] },
      { id: 2, customer: "Hidden Buyer", phone: "0790000002", total: 4, status: "pending", channel: 0, pay: "cash", created: Date.now() - 30_000, items: [{ id: 2, name: "Plate", qty: 1, price: 4 }] },
    ];
    for (const [key, value] of [["seen-setup", { name: slug, slug }], ["seen-products", products], ["seen-orders", orders]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`${BASE}/`, { headers: { host: HOST } }), id);
    return { id, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }

  const req = (path: string, o: { cookie?: string; body?: unknown; form?: Record<string, string>; headers?: Record<string, string> } = {}) =>
    new NextRequest(`${BASE}${path}`, {
      method: o.body !== undefined || o.form ? "POST" : "GET",
      headers: { host: HOST, ...(o.cookie ? { cookie: o.cookie, origin: BASE } : {}), "content-type": o.form ? "application/x-www-form-urlencoded" : "application/json", ...o.headers },
      ...(o.form ? { body: new URLSearchParams(o.form).toString() } : o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
    });

  /* the app asks: where the merchant's browser is sent */
  let asks = 0; // each from an address of its own: one address asks 60 times in 10 minutes
  const ask = async (over: Record<string, string> = {}) => {
    const { GET } = await import("@/app/api/oauth/authorize/route");
    const sp = new URLSearchParams({ response_type: "code", client_id: REGISTERED_ID, redirect_uri: CLAUDE_CALLBACK, code_challenge: challengeOf(VERIFIER), code_challenge_method: "S256", state: "s t&1", resource: `${BASE}/api/mcp`, ...over });
    return new URL((await GET(req(`/api/oauth/authorize?${sp}`, { headers: { "x-forwarded-for": `10.7.${++asks >> 8}.${asks & 255}` } }))).headers.get("location") ?? "");
  };
  const page = async (s: Store, id: string) => {
    const r = await (await import("@/app/api/connections/request/route")).GET(req(`/api/connections/request?id=${id}`, { cookie: s.cookie }));
    return { status: r.status, body: (await r.json()) as Json };
  };
  const press = async (s: Store, id: string, allow = true) => {
    const r = await (await import("@/app/api/connections/request/route")).POST(req("/api/connections/request", { cookie: s.cookie, body: { id, allow } }));
    return { status: r.status, body: (await r.json()) as Json };
  };
  const token = async (form: Record<string, string>) => {
    const r = await (await import("@/app/api/oauth/token/route")).POST(req("/api/oauth/token", { form: { client_id: REGISTERED_ID, ...form } }));
    return { status: r.status, body: (await r.json()) as { access_token: string; refresh_token: string; error?: string } };
  };
  const codeOf = async (s: Store) => {
    const id = (await ask()).searchParams.get("request") ?? "";
    return new URL(String((await press(s, id)).body.to)).searchParams.get("code") ?? "";
  };
  const change = (code: string, over: Record<string, string> = {}) => token({ grant_type: "authorization_code", code, redirect_uri: CLAUDE_CALLBACK, code_verifier: VERIFIER, resource: `${BASE}/api/mcp`, ...over });
  const connect = async (s: Store) => (await change(await codeOf(s))).body;
  const renew = (t: string) => token({ grant_type: "refresh_token", refresh_token: t });
  const revoke = async (form: Record<string, string>) => {
    const r = await (await import("@/app/api/oauth/revoke/route")).POST(req("/api/oauth/revoke", { form }));
    return { status: r.status, error: ((await r.json().catch(() => ({}))) as { error?: string }).error };
  };
  const mcp = async (access: string, method: string, params: Json = {}, headers: Record<string, string> = {}) => {
    const r = await (await import("@/app/api/mcp/route")).POST(req("/api/mcp", { body: { jsonrpc: "2.0", id: 1, method, params }, headers: { ...(access ? { authorization: `Bearer ${access}` } : {}), ...headers } }));
    return { status: r.status, headers: r.headers, body: (r.status === 202 ? {} : await r.json()) as { result?: { content?: { text: string }[]; isError?: boolean }; error?: unknown } };
  };
  const tool = async (access: string, name: string, args: Json = {}) => {
    const r = await mcp(access, "tools/call", { name, arguments: args });
    const text = r.body.result?.content?.[0].text ?? "";
    return { status: r.status, bad: !!r.body.result?.isError, text, said: (r.body.result?.isError || !text ? {} : JSON.parse(text)) as Json & { list: Json[] } };
  };
  const list = async (s: Store) => ((await (await (await import("@/app/api/connections/route")).GET(req("/api/connections", { cookie: s.cookie }))).json()) as { apps: { id: string; of: string; app: string; usedAt: string | null }[] }).apps;

  beforeAll(async () => {
    pool = await (await import("../db")).db();
    await setting("plans", PLANS_DEFAULT);
  }, 60_000);

  it("from the first ask to an answer, about his own store only, with nobody's name in it", async () => {
    const [mine, other] = [await store(), await store()];
    const to = await ask();
    expect(to.origin + to.pathname).toBe(`${BASE}/connect`);
    const id = to.searchParams.get("request") ?? "";
    expect(await page(mine, id)).toEqual({ status: 200, body: { result: "ok", app: "Claude", host: "claude.ai", store: mine.slug, allowed: true, from: "growth" } });
    const back = new URL(String((await press(mine, id)).body.to));
    expect(back.origin + back.pathname).toBe(CLAUDE_CALLBACK);
    expect([back.searchParams.get("state"), back.searchParams.get("iss")]).toEqual(["s t&1", BASE]);
    /* answered once */
    expect((await press(mine, id)).status).toBe(404);
    expect((await press(other, id)).status).toBe(404);
    const t = (await change(back.searchParams.get("code") ?? "")).body;
    await connect(other);

    const all: string[] = [];
    const sum = await tool(t.access_token, "store_summary");
    expect(sum.said).toMatchObject({ store: mine.slug, open: true, products: { all: 2, low_stock: 1, out_of_stock: 1 }, orders_by_status: { delivered: 1, pending: 1 }, this_month: { sold_orders: 1, net_sales: 18, placed_orders: 2 } });
    const orders = await tool(t.access_token, "find_orders");
    expect(orders.said.list.map((o) => o.number)).toEqual([2, 1]);
    expect((await tool(t.access_token, "find_orders", { status: "delivered", product: "cup", city: "irb", from: jordanDayKey(Date.now() - 86_400_000) })).said.list.map((o) => o.number)).toEqual([1]);
    expect((await tool(t.access_token, "find_orders", { to: "2020-01-01" })).said.total).toBe(0);
    const one = await tool(t.access_token, "get_order", { number: 1 });
    expect(one.said).toMatchObject({ number: 1, total: 18, city: "Irbid" });
    expect((await tool(t.access_token, "get_order", { number: 77 })).text).toBe("This store has no order 77.");
    expect((await tool(t.access_token, "get_order")).bad).toBe(true);
    const products = await tool(t.access_token, "find_products", { stock: "low" });
    expect(products.said.list.map((p) => p.name)).toEqual([`Cup ${mine.slug}`]);
    const report = await tool(t.access_token, "sales_report");
    expect(report.said).toMatchObject({ figures: { sold_orders: 1, net_sales: 18, customers_who_bought: 1 }, best_sellers: [{ product: `Cup ${mine.slug}`, pieces: 2 }] });
    expect((await tool(t.access_token, "sales_report", { period: "2099-01" })).bad).toBe(true);
    all.push(sum.text, orders.text, one.text, products.text, report.text);
    for (const secret of ["Secret Person", "Hidden Buyer", "0790000001", "Street 9", "ring twice", "3.217", other.slug, "@example.test"]) for (const x of all) expect(x, secret).not.toContain(secret);
    expect((await list(mine)).map((a) => a.app)).toEqual(["Claude"]);
  }, 60_000);

  it("the store numbers agree with the Reports page's own route", async () => {
    const s = await store("pro");
    const t = await connect(s);
    const m = jordanDayKey(Date.now()).slice(0, 7);
    const { GET } = await import("@/app/api/closed-months/route");
    const r = (await (await GET(req(`/api/closed-months?part=figures&period=${encodeURIComponent(JSON.stringify({ kind: "month", year: Number(m.slice(0, 4)), month: Number(m.slice(5)) }))}`, { cookie: s.cookie }))).json()) as { figures: { sum: { figures: { net: number; orders: number } } } };
    const said = (await tool(t.access_token, "sales_report", { period: m })).said.figures as Json;
    expect([said.net_sales, said.sold_orders]).toEqual([r.figures.sum.figures.net, r.figures.sum.figures.orders]);
  }, 60_000);

  it("orders not paid yet, a fee still open, nothing to deliver, and a store closed by its plan are all said", async () => {
    const s = await store();
    const put = (number: number, over: Json) => {
      const o = { subtotal: 20, total: 20, delivery_fee: 0, fulfil: "delivery", customer_name: "x", payment_method: "cliq", payment_status: "test", status: "pending", ship_by: "own", fee_open: false, ...over };
      const keys = Object.keys(o);
      return pool.query(
        `INSERT INTO store_orders (account_id, number, items, ${keys.join(", ")}) VALUES ($1, $2, $3, ${keys.map((_, i) => `$${i + 4}`).join(", ")})`,
        [s.id, number, JSON.stringify([{ id: 1, name: "Cup", qty: 1, price: 20 }]), ...Object.values(o)],
      );
    };
    await put(11, { fee_open: true });
    await put(12, {});
    await put(13, { payment_method: "cash", ship_by: "none" });
    const t = await connect(s);
    const get = async (number: number) => (await tool(t.access_token, "get_order", { number })).said;
    expect(String((await get(11)).delivery_fee)).toMatch(/^not set yet/);
    expect(await get(12)).toMatchObject({ delivery_fee: 0, receiving: "delivery" });
    const codes = await get(13);
    expect(codes).toMatchObject({ payment_method: "Cash", receiving: "nothing to deliver" });
    expect(codes).not.toHaveProperty("delivery_fee");
    const sum = (await tool(t.access_token, "store_summary")).said;
    expect(sum).toMatchObject({ open: true, this_month: { card_or_cliq_orders_not_paid_yet: 2 } });
    expect(sum).not.toHaveProperty("new_orders");
    await pool.query(`UPDATE shops SET plan_paid_until = (now() - interval '60 days')::date WHERE account_id = $1`, [s.id]);
    expect((await tool(t.access_token, "store_summary")).said).toMatchObject({ open: false, closed: expect.stringMatching(/plan ended on/) });
  });

  it("an app, address or question that isn't right is never sent an answer", async () => {
    for (const over of [{ client_id: "other" }, { redirect_uri: "https://evil.test/cb" }, { redirect_uri: "http://localhost:1/callback" }] as Record<string, string>[]) expect((await ask(over)).href).toBe(`${BASE}/connect?error=1`);
    for (const [over, error] of [[{ code_challenge_method: "plain" }, "invalid_request"], [{ code_challenge: "" }, "invalid_request"], [{ response_type: "token" }, "unsupported_response_type"], [{ resource: "https://other.test/api/mcp" }, "invalid_target"]] as const) {
      const to = await ask(over as Record<string, string>);
      expect([to.origin + to.pathname, to.searchParams.get("error"), to.searchParams.get("iss")]).toEqual([CLAUDE_CALLBACK, error, BASE]);
    }
  });

  it("Cancel, a wait too long, and a page of another site", async () => {
    const s = await store();
    const id = (await ask()).searchParams.get("request") ?? "";
    const POST = (await import("@/app/api/connections/request/route")).POST;
    expect((await POST(req("/api/connections/request", { body: { id, allow: true }, headers: { cookie: s.cookie, origin: "https://evil.test" } }))).status).toBe(403);
    expect((await POST(req("/api/connections/request", { body: { id, allow: true }, headers: { origin: BASE } }))).status).toBe(401);
    const to = new URL(String((await press(s, id, false)).body.to));
    expect([to.searchParams.get("error"), to.searchParams.get("code"), to.searchParams.get("iss")]).toEqual(["access_denied", null, BASE]);
    expect((await press(s, id)).status).toBe(404);
    const late = (await ask()).searchParams.get("request") ?? "";
    await pool.query(`UPDATE connect_requests SET expires_at = now() - interval '1 second' WHERE account_id IS NULL`);
    expect((await page(s, late)).status).toBe(404);
    expect((await press(s, late)).status).toBe(404);
  });

  it("a code works once, for the app that began, in time; used twice it ends the connection", async () => {
    const s = await store();
    for (const over of [{ code_verifier: "w".repeat(50) }, { client_id: "https://claude.ai/x" }, { redirect_uri: "http://localhost:1/callback" }] as Record<string, string>[]) {
      const code = await codeOf(s);
      expect((await change(code, over)).body.error).toBe("invalid_grant");
      /* a wrong try spends it */
      expect((await change(code)).body.error).toBe("invalid_grant");
    }
    const old = await codeOf(s);
    await pool.query(`UPDATE connect_requests SET expires_at = now() - interval '1 second' WHERE account_id = $1`, [s.id]);
    expect((await change(old)).body.error).toBe("invalid_grant");
    expect(await list(s)).toEqual([]);
    const code = await codeOf(s);
    const t = (await change(code)).body;
    expect((await mcp(t.access_token, "ping")).status).toBe(200);
    expect((await change(code)).body.error).toBe("invalid_grant");
    expect((await mcp(t.access_token, "ping")).status).toBe(401);
    expect(await list(s)).toEqual([]);
  }, 60_000);

  it("whoever connected is told at his own address (kept locked), in his language", async () => {
    const s = await store();
    await pool.query(`UPDATE accounts SET lang = 'en' WHERE id = $1`, [s.id]);
    const c = await takeCode({ code: await codeOf(s), clientId: REGISTERED_ID, redirect: CLAUDE_CALLBACK, verifier: VERIFIER });
    expect(c).toMatchObject({ app: "Claude", accountId: s.id, lang: "en", to: `c${n}@example.test` });
  });

  it("two tries with one code at once: never two connections", async () => {
    const s = await store();
    const code = await codeOf(s);
    const both = await Promise.all([change(code), change(code)]);
    expect(both.filter((r) => r.status === 200).length).toBe(1);
    expect((await list(s)).length).toBe(0);
  });

  it("renewing: new tokens each time, again within a minute, later a stolen one ends it", async () => {
    const s = await store();
    const first = await connect(s);
    const [a, b] = await Promise.all([renew(first.refresh_token), renew(first.refresh_token)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(new Set([first.access_token, a.body.access_token, b.body.access_token]).size).toBe(3);
    expect((await token({ grant_type: "refresh_token", refresh_token: a.body.refresh_token, client_id: "https://claude.ai/x" })).body.error).toBe("invalid_grant");
    expect((await renew(a.body.access_token)).body.error).toBe("invalid_grant");
    /* a renewing token opens nothing itself */
    expect((await mcp(a.body.refresh_token, "ping")).status).toBe(401);
    await pool.query(`UPDATE connect_tokens SET used_at = now() - interval '2 minutes' WHERE used_at IS NOT NULL AND connection_id IN (SELECT id FROM app_connections WHERE account_id = $1)`, [s.id]);
    expect((await renew(first.refresh_token)).body.error).toBe("invalid_grant");
    expect((await mcp(a.body.access_token, "ping")).status).toBe(401);
    expect((await renew(a.body.refresh_token)).body.error).toBe("invalid_grant");
  });

  it("ends with an hour, a new password, a suspended store and Disconnect", async () => {
    const s = await store();
    const other = await store();
    const t = await connect(s);
    const refused = await mcp("", "ping");
    expect([refused.status, refused.headers.get("www-authenticate")]).toEqual([401, `Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource/api/mcp", scope="store:read"`]);
    await pool.query(`UPDATE connect_tokens SET expires_at = now() - interval '1 second' WHERE kind = 'access' AND connection_id IN (SELECT id FROM app_connections WHERE account_id = $1)`, [s.id]);
    expect((await mcp(t.access_token, "ping")).status).toBe(401);
    const t2 = (await renew(t.refresh_token)).body;
    expect((await mcp(t2.access_token, "ping")).status).toBe(200);

    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [s.id]);
    expect((await mcp(t2.access_token, "ping")).status).toBe(401);
    await pool.query(`UPDATE shops SET status = 'active' WHERE account_id = $1`, [s.id]);
    expect((await mcp(t2.access_token, "ping")).status).toBe(200);

    /* another merchant can't end it */
    const { POST } = await import("@/app/api/connections/route");
    const [{ id }] = await list(s);
    await POST(req("/api/connections", { cookie: other.cookie, body: { disconnect: id } }));
    expect((await mcp(t2.access_token, "ping")).status).toBe(200);
    await POST(req("/api/connections", { cookie: s.cookie, body: { disconnect: id } }));
    expect((await mcp(t2.access_token, "ping")).status).toBe(401);
    expect((await renew(t2.refresh_token)).body.error).toBe("invalid_grant");

    const t3 = await connect(s);
    const waiting = await codeOf(s);
    await pool.query(`UPDATE accounts SET password_hash = 'new' WHERE id = $1`, [s.id]);
    expect((await mcp(t3.access_token, "ping")).status).toBe(401);
    expect((await renew(t3.refresh_token)).body.error).toBe("invalid_grant");
    expect((await change(waiting)).body.error).toBe("invalid_grant");
    expect(await list(s)).toEqual([]);
  }, 60_000);

  it("his plan is asked every time", async () => {
    const [s, small] = [await store(), await store("basic")];
    const t = await connect(s);
    const id = (await ask()).searchParams.get("request") ?? "";
    expect((await page(small, id)).body).toMatchObject({ allowed: false, from: "growth" });
    expect((await press(small, id)).status).toBe(403);
    await pool.query(`UPDATE shops SET plan = 'basic' WHERE account_id = $1`, [s.id]);
    const no = await tool(t.access_token, "store_summary");
    expect([no.status, no.bad]).toEqual([200, true]);
    expect(no.text).toContain("Launch");
    /* his plan ended: Claude still reads his store, and is told that it is closed and why */
    await pool.query(`UPDATE shops SET plan = 'growth', plan_paid_until = (now() - interval '10 days')::date WHERE account_id = $1`, [s.id]);
    const late = await tool(t.access_token, "store_summary");
    expect([late.status, late.bad]).toEqual([200, false]);
    expect(late.text).toMatch(/"open":\s*false/);
    expect(late.text).toMatch(/plan ended on \d{4}-\d\d-\d\d and wasn't renewed/);
    await pool.query(`UPDATE shops SET plan_paid_until = NULL WHERE account_id = $1`, [s.id]);
    await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [s.id]);
    expect((await mcp(t.access_token, "ping")).status).toBe(200);
  }, 60_000);

  it("what Claude reads about the server, registering, and what the address refuses", async () => {
    const pr = (await import("@/app/.well-known/oauth-protected-resource/[[...path]]/route")).GET;
    for (const p of ["", "/api/mcp"]) expect(await (await pr(req(`/.well-known/oauth-protected-resource${p}`))).json()).toMatchObject({ resource: `${BASE}/api/mcp`, authorization_servers: [BASE] });
    expect((await pr(req("/.well-known/oauth-protected-resource/other"))).status).toBe(404);
    const as = (await import("@/app/.well-known/oauth-authorization-server/[[...path]]/route")).GET;
    expect(await (await as(req("/.well-known/oauth-authorization-server"))).json()).toMatchObject({ issuer: BASE, authorization_response_iss_parameter_supported: true, scopes_supported: ["store:read", "offline_access"], token_endpoint: `${BASE}/api/oauth/token`, revocation_endpoint: `${BASE}/api/oauth/revoke`, revocation_endpoint_auth_methods_supported: ["none"], code_challenge_methods_supported: ["S256"], client_id_metadata_document_supported: true, token_endpoint_auth_methods_supported: ["none"] });
    const reg = (await import("@/app/api/oauth/register/route")).POST;
    expect(await (await reg(req("/api/oauth/register", { body: { redirect_uris: [CLAUDE_CALLBACK] } }))).json()).toMatchObject({ client_id: REGISTERED_ID, token_endpoint_auth_method: "none" });
    expect((await reg(req("/api/oauth/register", { body: { redirect_uris: [CLAUDE_CALLBACK, "https://evil.test/cb"] } }))).status).toBe(400);
    const s = await store();
    const t = await connect(s);
    expect((await mcp(t.access_token, "ping", {}, { origin: "https://evil.test" })).status).toBe(403);
    expect((await mcp(t.access_token, "ping", {}, { "mcp-protocol-version": "1999-01-01" })).status).toBe(400);
    /* his own sign-in opens nothing here */
    expect((await mcp("", "ping", {}, { cookie: s.cookie })).status).toBe(401);
    expect((await (await import("@/app/api/mcp/route")).GET()).status).toBe(405);
  });

  it("the page is told where the access goes: the address kept with the request, never the page's own", async () => {
    const s = await store();
    const ID = "https://claude.ai/oauth/test-client";
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (u: string | URL, o?: RequestInit) =>
      String(u) === ID ? Response.json({ client_id: ID, client_name: "Claude Code", redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"], token_endpoint_auth_method: "none" }) : real(u, o));
    try {
      for (const host of ["localhost:51234", "127.0.0.1:51234"]) {
        const id = (await ask({ client_id: ID, redirect_uri: `http://${host}/callback` })).searchParams.get("request") ?? "";
        expect((await page(s, `${id}&redirect_uri=https://claude.ai/x&host=claude.ai`)).body).toMatchObject({ app: "Claude Code", host });
      }
    } finally {
      vi.stubGlobal("fetch", real);
    }
  });

  it("an app that ends its own connection is not listed any more", async () => {
    const s = await store();
    const [a, b, c] = [await connect(s), await connect(s), await connect(s)];
    /* another app's id ends nothing, and a token that isn't ours is answered as an ended one */
    expect(await revoke({ token: a.refresh_token, client_id: "https://claude.ai/x" })).toEqual({ status: 400, error: "invalid_grant" });
    expect(await revoke({ client_id: REGISTERED_ID })).toEqual({ status: 400, error: "invalid_request" });
    expect((await revoke({ token: "made-up", client_id: REGISTERED_ID })).status).toBe(200);
    expect((await list(s)).length).toBe(3);

    expect((await revoke({ token: a.refresh_token, token_type_hint: "refresh_token", client_id: REGISTERED_ID })).status).toBe(200);
    expect((await mcp(a.access_token, "ping")).status).toBe(401);
    expect((await renew(a.refresh_token)).body.error).toBe("invalid_grant");
    expect((await list(s)).length).toBe(2);
    expect((await revoke({ token: a.refresh_token, client_id: REGISTERED_ID })).status).toBe(200);

    /* the token it reads with ends alone: it can still renew */
    expect((await revoke({ token: b.access_token, client_id: REGISTERED_ID })).status).toBe(200);
    expect((await mcp(b.access_token, "ping")).status).toBe(401);
    const b2 = (await renew(b.refresh_token)).body;
    expect((await mcp(b2.access_token, "ping")).status).toBe(200);
    /* a renewing token already changed for a new one is still this connection's */
    expect((await revoke({ token: b.refresh_token })).status).toBe(200);
    expect((await mcp(b2.access_token, "ping")).status).toBe(401);

    expect((await revoke({ token: c.refresh_token, client_id: REGISTERED_ID })).status).toBe(200);
    expect(await list(s)).toEqual([]);
    const logged = async () => (await pool.query(`SELECT 1 FROM merchant_log WHERE account_id = $1 AND action = 'app.disconnected'`, [s.id])).rowCount;
    await vi.waitFor(async () => expect(await logged()).toBe(3));
  }, 60_000);

  it("a renewal refused for good ends the connection, so connecting again lists it once", async () => {
    const rows = async (s: Store) => (await pool.query(`SELECT 1 FROM app_connections WHERE account_id = $1`, [s.id])).rowCount;
    const s = await store();
    /* a suspended store ends it once the app is refused; until then it only stops reading */
    const first = await connect(s);
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [s.id]);
    expect((await mcp(first.access_token, "ping")).status).toBe(401);
    expect(await rows(s)).toBe(1);
    expect((await renew(first.refresh_token)).body.error).toBe("invalid_grant");
    await pool.query(`UPDATE shops SET status = 'active' WHERE account_id = $1`, [s.id]);
    const second = await connect(s);
    expect((await list(s)).length).toBe(1);

    await pool.query(`UPDATE accounts SET password_hash = 'new' WHERE id = $1`, [s.id]);
    expect((await renew(second.refresh_token)).body.error).toBe("invalid_grant");
    expect(await rows(s)).toBe(0);

    /* too old to renew: gone, unless a newer token of the same connection still works */
    const late = `UPDATE connect_tokens SET expires_at = now() - interval '1 second' WHERE kind = 'refresh' AND connection_id IN (SELECT id FROM app_connections WHERE account_id = $1)`;
    const third = await connect(s);
    await pool.query(late, [s.id]);
    expect((await renew(third.refresh_token)).body.error).toBe("invalid_grant");
    expect(await rows(s)).toBe(0);
    const fourth = await connect(s);
    const next = (await renew(fourth.refresh_token)).body;
    await pool.query(`${late} AND used_at IS NOT NULL`, [s.id]);
    expect((await renew(fourth.refresh_token)).body.error).toBe("invalid_grant");
    expect((await mcp(next.access_token, "ping")).status).toBe(200);
  }, 60_000);

  /* the two ways ChatGPT asks: by its file or registered */
  const register = async (redirect_uris: unknown) => {
    const r = await (await import("@/app/api/oauth/register/route")).POST(req("/api/oauth/register", { body: { redirect_uris, client_name: "Claude" } }));
    return { status: r.status, body: (await r.json()) as { client_id?: string; client_name?: string } };
  };
  const connectAs = async (s: Store, client_id: string, redirect_uri: string) => {
    const id = (await ask({ client_id, redirect_uri })).searchParams.get("request") ?? "";
    const shown = (await page(s, id)).body;
    const back = new URL(String((await press(s, id)).body.to));
    expect([back.origin + back.pathname, back.searchParams.get("iss"), back.searchParams.get("state")]).toEqual([redirect_uri, BASE, "s t&1"]);
    return { shown, t: (await change(back.searchParams.get("code") ?? "", { client_id, redirect_uri })).body };
  };
  const GPT = AI_APPS.chatgpt.callbacks[0];
  /* an app that could connect until 2 Jan 2027 and can't now */
  const GONE = "https://www.perplexity.ai/rest/connections/oauth_callback";

  it.each([["chatgpt", "ChatGPT", CHATGPT_FILE, GPT], ["chatgpt", "ChatGPT", "chatgpt", GPT]] as [AiAppId, string, string, string][])(
    "%s (%s, %s) connects, is named by where its answer goes, reads its own store and ends alone", async (of, name, clientId, redirect) => {
      const [s, other] = [await store(), await store()];
      if (!clientId.startsWith("https:")) expect(await register([redirect])).toMatchObject({ status: 201, body: { client_id: clientId, client_name: name } });
      const claude = await connect(s);
      const { shown, t } = await connectAs(s, clientId, redirect);
      expect(shown).toMatchObject({ app: name, host: new URL(redirect).host, store: s.slug, allowed: true });
      const sum = await tool(t.access_token, "store_summary");
      expect(sum.said.store).toBe(s.slug);
      const orders = await tool(t.access_token, "find_orders");
      for (const secret of ["Secret Person", "0790000001", "Street 9", "ring twice", "3.217", other.slug, "@example.test"]) expect(sum.text + orders.text, secret).not.toContain(secret);
      /* the app's own web page may ask from a browser */
      expect((await mcp(t.access_token, "ping", {}, { origin: new URL(redirect).origin })).status).toBe(200);
      const both = await list(s);
      expect(both.map((a) => [a.of, a.app])).toEqual([[of, name], ["claude", "Claude"]]);
      /* its tokens renew for it alone */
      expect((await renew(t.refresh_token)).body.error).toBe("invalid_grant");
      const { t: again } = await connectAs(s, clientId, redirect);
      const next = await token({ grant_type: "refresh_token", refresh_token: again.refresh_token, client_id: clientId });
      expect(next.status).toBe(200);
      await (await import("@/app/api/connections/route")).POST(req("/api/connections", { cookie: s.cookie, body: { disconnect: (await list(s))[0].id } }));
      expect((await mcp(next.body.access_token, "ping")).status).toBe(401);
      expect((await mcp(claude.access_token, "ping")).status).toBe(200);
      expect((await renew(claude.refresh_token)).status).toBe(200);
    }, 60_000);

  it("no app asks in another's name, and a store on Basic is refused whichever asks", async () => {
    for (const [client_id, redirect_uri] of [["claude", GPT], ["chatgpt", CLAUDE_CALLBACK], ["chatgpt", GONE], ["perplexity", GPT], ["perplexity", GONE], [CHATGPT_FILE, GONE], ["chatgpt", "https://chatgpt.com/connector/oauth/abc123"]]) expect((await ask({ client_id, redirect_uri })).href, `${client_id} ${redirect_uri}`).toBe(`${BASE}/connect?error=1`);
    for (const uris of [[GPT, CLAUDE_CALLBACK], [GONE], [GONE, GPT], [GPT, "https://evil.test/cb"], ["https://chatgpt.com/connector/oauth/abc123"], ["http://localhost/callback"], [], "x", [5]]) expect((await register(uris)).status, JSON.stringify(uris)).toBe(400);
    const small = await store("basic");
    for (const [client_id, redirect_uri] of [["chatgpt", GPT]]) {
      const id = (await ask({ client_id, redirect_uri })).searchParams.get("request") ?? "";
      expect((await page(small, id)).body).toMatchObject({ allowed: false, from: "growth" });
      expect((await press(small, id)).status).toBe(403);
      const no = (await ask({ client_id, redirect_uri, response_type: "token" })).searchParams;
      expect([no.get("error"), no.get("iss")]).toEqual(["unsupported_response_type", BASE]);
    }
    expect(await list(small)).toEqual([]);
  }, 60_000);

  it("a connection of an app that was taken out reads nothing, renews nothing and is not listed as another's", async () => {
    const s = await store();
    const t = await connect(s);
    await pool.query(`UPDATE app_connections SET client_id = 'perplexity', app = 'Perplexity' WHERE account_id = $1`, [s.id]);
    expect((await mcp(t.access_token, "ping")).status).toBe(401);
    expect((await token({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: "perplexity" })).status).toBe(400);
    expect(await list(s)).toEqual([]);
  }, 60_000);

  it("connections made before the other two apps were there go on as they are, without connecting again", async () => {
    const s = await store();
    const t = await connect(s);
    /* as an old row is: Claude Code's id is the address of its file */
    await pool.query(`UPDATE app_connections SET client_id = 'https://claude.ai/oauth/claude-code-client-metadata', app = 'Claude Code' WHERE account_id = $1`, [s.id]);
    expect((await list(s)).map((a) => [a.of, a.app])).toEqual([["claude", "Claude Code"]]);
    expect((await mcp(t.access_token, "ping")).status).toBe(200);
    expect((await token({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: "https://claude.ai/oauth/claude-code-client-metadata" })).status).toBe(200);
  });

  it("a renewal goes on while his plan doesn't have it", async () => {
    const s = await store();
    let t = await connect(s);
    await pool.query(`UPDATE shops SET plan = 'basic' WHERE account_id = $1`, [s.id]);
    const r = await renew(t.refresh_token);
    expect(r.status).toBe(200);
    t = r.body;
    await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [s.id]);
    expect((await tool(t.access_token, "store_summary")).said.store).toBe(s.slug);
  });

  it("over the limit the one not used for longest goes, never one in use or just made", async () => {
    const s = await store();
    const [used, idle] = [await connect(s), await connect(s)];
    for (let i = 0; i < 8; i++) await connect(s);
    /* the first was made long ago and read with a moment ago; the others never were */
    await pool.query(`UPDATE app_connections SET made_at = made_at - interval '30 days' WHERE account_id = $1`, [s.id]);
    expect((await mcp(used.access_token, "ping")).status).toBe(200);
    await vi.waitFor(async () => expect((await list(s)).at(-1)?.usedAt).not.toBeNull());
    const fresh = await connect(s);
    expect((await list(s)).length).toBe(10);
    expect((await mcp(used.access_token, "ping")).status).toBe(200);
    expect((await mcp(fresh.access_token, "ping")).status).toBe(200);
    expect((await mcp(idle.access_token, "ping")).status).toBe(401);
  }, 60_000);

  it("the ended ones are cleaned away, and the oldest of too many", async () => {
    const s = await store();
    const first = await connect(s);
    for (let i = 0; i < 10; i++) await connect(s);
    expect((await list(s)).length).toBe(10);
    expect((await mcp(first.access_token, "ping")).status).toBe(401);
    await pool.query(`UPDATE connect_tokens SET expires_at = now() - interval '1 second' WHERE connection_id IN (SELECT id FROM app_connections WHERE account_id = $1)`, [s.id]);
    expect(await (await import("../endedRows")).deleteEndedRows(pool)).toBe(true);
    expect(await list(s)).toEqual([]);
  }, 60_000);
});
