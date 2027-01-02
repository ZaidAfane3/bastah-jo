import { NextResponse, type NextRequest } from "next/server";
import { STAFF_MCP_PATH } from "@/components/diwan/staffClaude";
import { guarded, readJsonOr, startRunning, tooMany, tooManyFor } from "@/server/auth";
import { baseOf } from "@/server/connect/access";
import { knownVersion, reply } from "@/server/connect/rpc";
import { shopNameOf } from "@/server/shopActions";
import { audit } from "@/server/staff";
import { STAFF_SCOPE, staffClaudeOn, staffReaderOf } from "@/server/staffConnect/access";
import { diwanServer } from "@/server/staffConnect/tools";

export const dynamic = "force-dynamic";

/* «Diwan في Claude»: where a staff member's Claude reads Diwan (server/staffConnect). It carries a token they allowed on
   Diwan's own page, never their sign-in cookie, and a merchant's token is not known here. Not a staffRoute for that reason:
   the switch in Diwan > Settings, the token, the member behind it and each question's own permission are checked here. */
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const refuse = (req: NextRequest, had: boolean) =>
  json({ error: had ? "invalid_token" : "unauthorized" }, 401, {
    "WWW-Authenticate": `Bearer ${had ? 'error="invalid_token", ' : ""}resource_metadata="${baseOf(req)}/.well-known/oauth-protected-resource${STAFF_MCP_PATH}", scope="${STAFF_SCOPE}"`,
  });

/* questions in 10 minutes and at the same moment: of one member, and of the whole team */
const ONE = { asked: 60, running: 2 };
const ALL = { asked: 600, running: 4 };
const BUSY = { why: "Other questions are being answered already. Ask again in a moment." };
const MANY = { why: "Too many questions in a short time. Try again in a few minutes." };

export const POST = guarded(async (req) => {
  /* a web page of another site has nothing to ask here */
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://claude.ai" && origin !== baseOf(req)) return json({ error: "forbidden" }, 403);
  if (tooMany(req, "diwan-mcp", 3000, 10)) return json({ error: "slow-down" }, 429, { "Retry-After": "60" });
  /* off: nothing is looked up, and no app is told how to connect */
  if (!(await staffClaudeOn())) return json({ error: "off" }, 403);
  const token = /^Bearer ([\w-]+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  const who = token ? await staffReaderOf(token) : null;
  if (!who) return refuse(req, !!token);
  if (!knownVersion(req.headers.get("mcp-protocol-version"))) return json({ error: "Unsupported MCP-Protocol-Version" }, 400);
  const got = await readJsonOr(req, 64_000);
  if ("why" in got) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, got.why === "too-big" ? 413 : 400);
  const said = await reply(
    got.body,
    async (run, tool) => {
      /* one member over their own limit doesn't use up the team's */
      if (tooManyFor(`diwan-mcp:${who.staff.id}`, ONE.asked, 10) || tooManyFor("diwan-mcp-all:team", ALL.asked, 10)) return MANY;
      const mine = startRunning(`diwan-mcp:${who.staff.id}`, ONE.running);
      const all = mine && startRunning("diwan-mcp-all:team", ALL.running);
      try {
        if (!all) return BUSY;
        /* which question, and the one store it is about: never what was typed to find it, or the answer. Saved before the
           answer goes, so nothing is read without its line; a question asked wrongly has one too. */
        const log = (shop: string | null) => audit(req, who.staff.id, "claude.asked", shop ? { type: "shop", id: shop } : undefined, null, { tool, app: who.app });
        const r = await run(who.staff).catch(async (e) => {
          await log(null);
          throw e;
        });
        await log(r.shop ?? null);
        /* as the button that shows them: the store's own history has this line */
        if (r.contacts && r.shop) await audit(req, who.staff.id, "shop.contacts", { type: "shop", id: r.shop }, null, { store: await shopNameOf(r.shop), app: who.app });
        return { said: r.said };
      } finally {
        all?.();
        mine?.();
      }
    },
    diwanServer(who.staff),
  );
  return said ? json(said) : new NextResponse(null, { status: 202 });
});

/* no stream and nothing kept between requests */
const notHere = () => json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
export { notHere as DELETE, notHere as GET };
