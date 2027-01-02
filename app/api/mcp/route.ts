import { NextResponse, type NextRequest } from "next/server";
import { AI_APP_IDS, AI_APPS } from "@/components/aiApps";
import { planPhrase } from "@/components/plans";
import { baseOf, readerOf, SCOPE } from "@/server/connect/access";
import { knownVersion, reply } from "@/server/connect/rpc";
import { guarded, readJsonOr, startRunning, tooMany, tooManyFor } from "@/server/auth";
import { planHas, planOf, planRefusal } from "@/server/plans";

export const dynamic = "force-dynamic";

/* «بسطة في Claude», ChatGPT and Perplexity: where a merchant's own AI app reads their store (server/connect). It carries a token he allowed, never his sign-in
   cookie: a page open in his browser can't ask here for him. Every answer is made for the one store the token is for. */
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const refuse = (req: NextRequest, had: boolean) =>
  json({ error: had ? "invalid_token" : "unauthorized" }, 401, {
    "WWW-Authenticate": `Bearer ${had ? 'error="invalid_token", ' : ""}resource_metadata="${baseOf(req)}/.well-known/oauth-protected-resource/api/mcp", scope="${SCOPE}"`,
  });

/* the web pages that may ask from a browser: the apps' own */
const PAGES = new Set(AI_APP_IDS.flatMap((id) => AI_APPS[id].callbacks.map((c) => new URL(c).origin)));

export const POST = guarded(async (req) => {
  /* a web page of another site has nothing to ask here */
  const origin = req.headers.get("origin");
  if (origin && !PAGES.has(origin) && origin !== baseOf(req)) return json({ error: "forbidden" }, 403);
  /* every merchant's AI app comes from the same few addresses: a ceiling against floods only */
  if (tooMany(req, "mcp", 6000, 10)) return json({ error: "slow-down" }, 429, { "Retry-After": "60" });
  const token = /^Bearer ([\w-]+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  const who = token ? await readerOf(token) : null;
  if (!who) return refuse(req, !!token);
  if (!knownVersion(req.headers.get("mcp-protocol-version"))) return json({ error: "Unsupported MCP-Protocol-Version" }, 400);
  const got = await readJsonOr(req, 64_000);
  if ("why" in got) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, got.why === "too-big" ? 413 : 400);
  const said = await reply(got.body, async (run) => {
    const plan = await planOf(who.accountId);
    if (!planHas(plan, "claudeConnect")) {
      const from = planRefusal(plan, "claudeConnect").plan;
      return { why: `This store's plan does not include connecting an app${from ? ` (${planPhrase(from, "en")} does)` : ""}. The merchant can change his plan from the Bastah dashboard.` };
    }
    if (tooManyFor(`mcp:${who.accountId}`, 120, 10)) return { why: "Too many questions in a short time. Try again in a few minutes." };
    /* a big store's figures are worked out from all its orders: two questions at a time for one store */
    const done = startRunning(`mcp:${who.accountId}`, 2);
    if (!done) return { why: "Two questions are being answered already. Ask again in a moment." };
    try {
      return { said: await run(who.accountId) };
    } finally {
      done();
    }
  });
  return said ? json(said) : new NextResponse(null, { status: 202 });
});

/* no stream and nothing kept between requests */
const notHere = () => json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
export { notHere as DELETE, notHere as GET };
