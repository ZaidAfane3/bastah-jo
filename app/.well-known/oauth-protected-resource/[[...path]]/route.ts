import { MCP_PATH } from "@/components/claudeConnect";
import { STAFF_MCP_PATH } from "@/components/diwan/staffClaude";
import { answer, guarded } from "@/server/auth";
import { baseOf, SCOPES } from "@/server/connect/access";
import { STAFF_SCOPE, staffClaudeOn } from "@/server/staffConnect/access";

export const dynamic = "force-dynamic";

/* Where an app learns who gives the keys to app/api/mcp (RFC 9728): asked at this address alone, and with the server's own
   path after it. With Diwan's own path (app/api/diwan/mcp): the same for Bastah's team, while that is on. */
export const GET = guarded(async (req) => {
  const rest = req.nextUrl.pathname.replace(/^.*oauth-protected-resource/, "").replace(/\/$/, "");
  const staff = rest === STAFF_MCP_PATH && (await staffClaudeOn());
  if (rest && rest !== MCP_PATH && !staff) return answer({ error: "not_found" }, 404);
  const base = baseOf(req);
  return answer({ resource: `${base}${staff ? STAFF_MCP_PATH : MCP_PATH}`, authorization_servers: [base], scopes_supported: staff ? [STAFF_SCOPE] : SCOPES, bearer_methods_supported: ["header"], resource_name: staff ? "Bastah Diwan" : "Bastah" });
});
