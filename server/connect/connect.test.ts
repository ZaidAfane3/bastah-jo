/* «بسطة في Claude» without a database: which apps may ask, what an answer may hold, and the protocol's words. The whole
   way through, on a real Postgres: connect.pg.test.ts. */
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Order, Product } from "@/components/records";
import { serverRows } from "@/components/storeOrderRows";
import { baseOf, challengeOf, rightResource } from "./access";
import { AI_APP_IDS, AI_APPS, aiAppAt, aiAppAtHost } from "@/components/aiApps";
import { appOfClient, CHATGPT_FILE, CLAUDE_CALLBACK, clientFile, clientFrom, clientOf, nameAt, REGISTERED_ID, sameRedirect } from "./clients";
import { knownVersion, reply } from "./rpc";
import { AskAgain, orderOut, periodArg, productOut, TOOLS } from "./tools";

const CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const doc = (o: object = {}) => ({ client_id: CODE, client_name: "Claude Code", redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"], token_endpoint_auth_method: "none", ...o });

afterEach(() => vi.unstubAllGlobals());

describe("the apps that may ask", () => {
  it("one that registered: its answer goes to Claude's own address only", async () => {
    const c = await clientOf(REGISTERED_ID);
    expect(c?.of).toBe("claude");
    expect(c?.takes(CLAUDE_CALLBACK)).toBe(true);
    for (const to of [`${CLAUDE_CALLBACK}/`, `${CLAUDE_CALLBACK}?x=1`, "https://claude.ai.evil.test/api/mcp/auth_callback", "http://localhost/callback", "javascript:alert(1)", ""]) expect(c?.takes(to), to).toBe(false);
  });

  it("a file about an app is read from claude.ai alone", async () => {
    const asked = vi.fn();
    vi.stubGlobal("fetch", asked);
    for (const id of ["http://claude.ai/x", "https://claude.ai", "https://claude.ai/", "https://claude.ai:8443/x", "https://evil.test/x", "https://claude.ai@evil.test/x", "https://claude.ai.evil.test/x", "https://127.0.0.1/x", "https://claude.ai/a/../x", "https://claude.ai/x#y", "file:///etc/passwd", "other", ""]) {
      expect(clientFile(id), id).toBe(null);
      expect(await clientOf(id), id).toBe(null);
    }
    expect(asked).not.toHaveBeenCalled();
    expect(clientFile(CODE)?.href).toBe(CODE);
  });

  it("the file must be its own, for a public app, and its addresses Claude's or this computer's", () => {
    expect(clientFrom(CODE, doc())?.of).toBe("claude");
    /* what it calls itself is never used: its name comes from where the answer goes */
    expect(nameAt("http://localhost:51234/callback")).toBe("Claude Code");
    expect(clientFrom(CODE, doc({ client_id: "https://claude.ai/other" }))).toBe(null);
    expect(clientFrom(CODE, doc({ token_endpoint_auth_method: "client_secret_post" }))).toBe(null);
    expect(clientFrom(CODE, doc({ redirect_uris: ["https://evil.test/cb", "http://192.168.1.5/callback"] }))).toBe(null);
    for (const bad of [null, [], "x", doc({ redirect_uris: "http://localhost/callback" })]) expect(clientFrom(CODE, bad)).toBe(null);
    const c = clientFrom(CODE, doc({ redirect_uris: ["http://localhost/callback", "https://evil.test/cb"] }));
    expect(c?.takes("http://localhost:51234/callback")).toBe(true);
    for (const to of ["https://evil.test/cb", "http://localhost:51234/other", "http://127.0.0.1:51234/callback", "https://localhost/callback", "http://localhost@evil.test/callback", CLAUDE_CALLBACK]) expect(c?.takes(to), to).toBe(false);
  });

  it("each app's answer goes to its own exact addresses, and to no other app's", async () => {
    for (const id of AI_APP_IDS) {
      const c = await clientOf(id);
      for (const of of AI_APP_IDS) for (const a of AI_APPS[of].callbacks) expect(c?.takes(a), `${id} ${a}`).toBe(of === id);
      expect([c?.of, appOfClient(id)]).toEqual([id, id]);
      for (const a of AI_APPS[id].callbacks) {
        expect([aiAppAt(a), nameAt(a), aiAppAtHost(new URL(a).host)]).toEqual([id, AI_APPS[id].name, id]);
        const u = new URL(a);
        /* one letter, port, query or host away is a stranger */
        const near = [`${a}/`, `${a}?x=1`, `${a}#x`, a.replace("https:", "http:"), a.toUpperCase(), a.slice(0, -1), `https://${u.host}:8443${u.pathname}`, `https://${u.host}.evil.test${u.pathname}`, `https://evil.test/${u.host}${u.pathname}`, `https://x.${u.host}${u.pathname}`, `https://${u.host}@evil.test${u.pathname}`, `https://${u.host}/other`, ` ${a}`];
        for (const x of near) expect([c?.takes(x), aiAppAt(x)], x).toEqual([false, null]);
      }
    }
    for (const x of ["https://chatgpt.com/connector/oauth/abc123", "https://chat.openai.com/connector_platform_oauth_redirect", "https://perplexity.ai/rest/connections/oauth_callback", "http://localhost/callback"]) expect((await clientOf("chatgpt"))?.takes(x), x).toBe(false);
    /* taken out by the owner on 2 Jan 2027: no app can ask in its name any more */
    expect([await clientOf("perplexity"), aiAppAt("https://www.perplexity.ai/rest/connections/oauth_callback")]).toEqual([null, null]);
    expect(aiAppAtHost("evil.test")).toBe(null);
  });

  it("ChatGPT's file is known without being read, and no other file of it or of Perplexity is taken", async () => {
    const asked = vi.fn();
    vi.stubGlobal("fetch", asked);
    const c = await clientOf(CHATGPT_FILE);
    expect([c?.of, c?.takes(AI_APPS.chatgpt.callbacks[0]), c?.takes(CLAUDE_CALLBACK), appOfClient(CHATGPT_FILE)]).toEqual(["chatgpt", true, false, "chatgpt"]);
    for (const id of ["https://chatgpt.com/oauth/other.json", `${CHATGPT_FILE}?x`, "https://chatgpt.com/oauth/client.json/", "https://www.perplexity.ai/client.json", "ChatGPT", "toString", "__proto__"]) expect(await clientOf(id), id).toBe(null);
    expect(asked).not.toHaveBeenCalled();
    /* connections made before the other two apps were there are Claude's */
    expect([appOfClient("claude"), appOfClient(CODE)]).toEqual(["claude", "claude"]);
  });

  it("any port on this computer, nothing else different", () => {
    expect(sameRedirect("http://localhost/callback", "http://localhost:1/callback")).toBe(true);
    expect(sameRedirect("http://localhost/callback", "http://localhost:1/callback?x")).toBe(false);
    expect(sameRedirect("https://a.test/x", "https://a.test:1/x")).toBe(false);
  });

  it("a file that is too big, broken or not there: no app, and asked again next time", async () => {
    const answers = [new Response("x".repeat(40_000)), new Response("{"), new Response("no", { status: 500 }), new Response(JSON.stringify(doc()))];
    const asked = vi.fn(async () => answers.shift() as Response);
    vi.stubGlobal("fetch", asked);
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (let i = 0; i < 3; i++) expect(await clientOf(CODE)).toBe(null);
    expect((await clientOf(CODE))?.of).toBe("claude");
    /* kept now: not asked a fifth time */
    expect((await clientOf(CODE))?.of).toBe("claude");
    expect(asked).toHaveBeenCalledTimes(4);
  });
});

describe("addresses", () => {
  const at = (host: string) => baseOf({ headers: new Headers({ host }) });
  it("the site's own, whatever host was asked for, but a copy on this computer", () => {
    expect(at("bastah.co")).toBe("https://bastah.co");
    expect(at("evil.test")).toBe("https://bastah.co");
    expect(at("localhost.evil.test")).toBe("https://bastah.co");
    expect(at("localhost:3000")).toBe("http://localhost:3000");
  });
  it("a token is for this server's address only", () => {
    expect(rightResource("https://bastah.co", null)).toBe(true);
    expect(rightResource("https://bastah.co", "https://bastah.co/api/mcp")).toBe(true);
    expect(rightResource("https://bastah.co", "https://bastah.co/api/mcp/")).toBe(true);
    expect(rightResource("https://bastah.co", "https://bastah.co")).toBe(false);
    expect(rightResource("https://bastah.co", "https://other.test/api/mcp")).toBe(false);
  });
  /* the example of RFC 7636, appendix B */
  it("PKCE S256", () => expect(challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"));
});

describe("what an answer holds", () => {
  const secrets = ["Secret Name", "0791112223", "sa***@test.example", "KEY123", "Street 9", "leave it at the door", "call first", "7.777", "SECRETCODE"];
  const order = {
    id: 12, customer: secrets[0], phone: secrets[1], email: secrets[2], emailKey: secrets[3], address: secrets[4], note: secrets[5], deliveryNote: secrets[6],
    coupon: { code: secrets[8], discount: 1 }, discount: 1, total: 11, delivery: 2, status: "delivered", channel: 1, payment: "test", pay: "cash", fulfil: "delivery", city: "Irbid", created: Date.UTC(2026, 11, 1, 22),
    items: [{ id: 1, name: "Cup", qty: 2, price: 5, size: "M", colour: { id: "a", ar: "أحمر", en: "Red", hex: "#f00" }, cost: 7.777, image: "x" }],
  } as unknown as Order;

  it("an order: never who bought it, nor what it cost him", () => {
    const out = orderOut(order);
    /* and as storeInputs reads it, with a return */
    const read = serverRows([{ ...order, serverId: "5", payment: "paid", facts: { parts: [{ at: Date.UTC(2026, 11, 3), amount: 4.5, lines: [{ i: 0, q: 1, b: 1, n: 4500 }] }] } }]).map((o) => orderOut(o));
    expect(read).toMatchObject([{ paid: true, total: 11, refunded_amount: 4.5, products: [{ quantity: 2, returned: 1 }] }]);
    for (const s of secrets) expect(JSON.stringify([out, read]), s).not.toContain(s);
    expect(out).toEqual({
      number: 12, day: "2026-12-02", status: "delivered", from: "online store", products: [{ name: "Cup", quantity: 2, price: 5, size: "M", colour: "Red" }],
      discount: 1, delivery_fee: 2, total: 11, payment_method: "Cash on delivery", paid: true, receiving: "delivery", city: "Irbid",
    });
  });

  it("a product: never its cost", () => {
    const p = { id: 1, name: "Cup", price: 5, sale: 4, cost: 7.777, quantity: 2, lowAt: 3, categories: ["Cups"], hidden: true, images: ["data:x"] } as unknown as Product;
    expect(productOut(p)).toEqual({ id: 1, name: "Cup", price: 5, sale_price: 4, stock: 2, stock_level: "low", categories: ["Cups"], shown_in_store: false });
    expect(productOut({ ...p, quantity: 0, sale: null })).toMatchObject({ stock: 0, stock_level: "out" });
    expect(productOut({ ...p, quantity: 0, unlimited: true })).toMatchObject({ stock: "unlimited", stock_level: "in" });
  });

  it("a colour: how many of it are left, in each size too", () => {
    const colours = [{ id: "red1", ar: "أحمر", en: "Red", hex: "#ff0000", quantity: 0, sizes: { M: 0, L: 0 } }, { id: "blue1", ar: "أزرق", en: "", hex: "#0000ff", quantity: 6, sizes: { M: 2, L: 4 } }];
    const p = { id: 1, kind: "clothing", name: "Shirt", price: 5, sale: null, quantity: 6, lowAt: 3, categories: [], hidden: false, images: [], colours } as unknown as Product;
    expect(productOut(p).colours).toEqual([{ name: "Red", stock: 0 }, { name: "أزرق", stock: 6 }]);
    expect(productOut({ ...p, sizes: [{ name: "M", quantity: 2 }, { name: "L", quantity: 4 }] }).colours).toEqual([{ name: "Red", stock: 0, stock_by_size: { M: 0, L: 0 } }, { name: "أزرق", stock: 6, stock_by_size: { M: 2, L: 4 } }]);
    expect(productOut({ ...p, unlimited: true }).colours).toEqual([{ name: "Red" }, { name: "أزرق" }]);
  });

  it("an order he deleted is told apart from a cancelled one, without his reason", () => {
    const gone = orderOut({ ...order, channel: 0, status: "cancelled", deletedWhy: "Private reason" } as unknown as Order);
    expect(gone).toMatchObject({ status: "cancelled", deleted: true });
    expect(JSON.stringify(gone)).not.toContain("Private reason");
    expect(orderOut({ ...order, status: "cancelled" })).not.toHaveProperty("deleted");
  });

  it("a period: a month, a quarter or a year that began", () => {
    const now = Date.UTC(2026, 11, 27);
    expect(periodArg("", now)).toEqual({ kind: "month", year: 2026, month: 12 });
    expect(periodArg("2026-Q4", now)).toEqual({ kind: "quarter", year: 2026, quarter: 4 });
    expect(periodArg("2025", now)).toEqual({ kind: "year", year: 2025 });
    for (const bad of ["2027-01", "2026-13", "2026-Q5", "december", "2026-1", "2026-12-01"]) expect(() => periodArg(bad, now), bad).toThrow(AskAgain);
  });
});

describe("the protocol", () => {
  const no = async () => ({ why: "not now" });
  const say = (method: string, params?: object, id: unknown = 1) => reply({ jsonrpc: "2.0", id, method, params }, no);

  it("gives Bastah's own icon, from files that are there", async () => {
    const { icons } = ((await say("initialize", { protocolVersion: "2025-11-25" }))?.result as { serverInfo: { icons: { src: string }[] } }).serverInfo;
    expect(icons.map((x) => x.src)).toEqual(["https://bastah.co/icon-512.png", "https://bastah.co/icon.svg"]);
    expect([existsSync("public/icon-512.png"), existsSync("app/icon.svg")]).toEqual([true, true]);
  });

  it("says hello in the version asked for, or its newest", async () => {
    expect((await say("initialize", { protocolVersion: "2025-06-18" }))?.result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "bastah" }, capabilities: { tools: {} } });
    expect((await say("initialize", { protocolVersion: "1999-01-01" }))?.result).toMatchObject({ protocolVersion: "2025-11-25" });
    expect([knownVersion(null), knownVersion("2025-11-25"), knownVersion("x")]).toEqual([true, true, false]);
  });

  it("lists five questions, each marked as only reading", async () => {
    const { tools } = (await say("tools/list"))?.result as { tools: { name: string; annotations: object; run?: unknown }[] };
    expect(tools.map((t) => t.name)).toEqual(["store_summary", "find_orders", "get_order", "find_products", "sales_report"]);
    for (const t of tools) expect(t).toMatchObject({ inputSchema: { type: "object" }, annotations: { readOnlyHint: true, destructiveHint: false } });
    for (const t of tools) expect(t).toMatchObject({ securitySchemes: [{ type: "oauth2", scopes: ["store:read"] }] });
    expect(tools.some((t) => "run" in t)).toBe(false);
  });

  it("a notice gets no answer; what it can't read, an error", async () => {
    expect(await reply({ jsonrpc: "2.0", method: "notifications/initialized" }, no)).toBe(null);
    expect((await say("ping", undefined, "a"))).toEqual({ jsonrpc: "2.0", id: "a", result: {} });
    expect((await say("resources/list"))?.error?.code).toBe(-32601);
    expect((await say("tools/call", { name: "delete_store" }))?.error?.code).toBe(-32602);
    expect((await say("tools/call", { name: "find_orders", arguments: [] }))?.error?.code).toBe(-32602);
    for (const bad of [null, [], "x", { id: 1, method: "ping" }]) expect((await reply(bad, no))?.error?.code).toBe(-32600);
  });

  it("a question refused or asked wrongly is told in words; a fault never shows its cause", async () => {
    expect((await say("tools/call", { name: "store_summary" }))?.result).toEqual({ content: [{ type: "text", text: "not now" }], isError: true });
    const run = async (r: (id: string) => Promise<unknown>) => ({ said: await r("1") });
    const wrong = await reply({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "find_orders", arguments: { from: "2026-02-30" } } }, run);
    expect(wrong?.result).toMatchObject({ isError: true, content: [{ text: '"from" must be a day like 2026-12-31.' }] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fault = await reply({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "store_summary" } }, async () => Promise.reject(new Error("password=1")));
    expect(JSON.stringify(fault)).not.toContain("password");
    expect(fault?.result).toMatchObject({ isError: true });
  });

  it("each question says what it takes", () => {
    for (const t of TOOLS) expect(t.inputSchema.additionalProperties, t.name).toBe(false);
  });
});
