import { MCP_PATH } from "@/components/claudeConnect";
import { answer, guarded } from "@/server/auth";
import { baseOf, SCOPE } from "@/server/connect/access";
import { readSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

/* Where an app learns who gives the keys to app/api/mcp (RFC 9728): asked at this address alone, and with the server's own
   path after it */
export const GET = guarded(async (req) => {
  const rest = req.nextUrl.pathname.replace(/^.*oauth-protected-resource/, "").replace(/\/$/, "");
  if ((rest && rest !== MCP_PATH) || !(await readSetting("claude_connect")).on) return answer({ error: "not_found" }, 404);
  const base = baseOf(req);
  return answer({ resource: `${base}${MCP_PATH}`, authorization_servers: [base], scopes_supported: [SCOPE], bearer_methods_supported: ["header"], resource_name: "Bastah" });
});
