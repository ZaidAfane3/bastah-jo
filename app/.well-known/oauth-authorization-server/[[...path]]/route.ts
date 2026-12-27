import { MCP_PATH } from "@/components/claudeConnect";
import { answer, guarded } from "@/server/auth";
import { baseOf, SCOPE } from "@/server/connect/access";
import { readSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

/* Where an app learns how to ask a merchant for his store (RFC 8414) */
export const GET = guarded(async (req) => {
  const rest = req.nextUrl.pathname.replace(/^.*oauth-authorization-server/, "").replace(/\/$/, "");
  if ((rest && rest !== MCP_PATH) || !(await readSetting("claude_connect")).on) return answer({ error: "not_found" }, 404);
  const base = baseOf(req);
  return answer({
    issuer: base,
    authorization_endpoint: `${base}/api/oauth/authorize`,
    token_endpoint: `${base}/api/oauth/token`,
    registration_endpoint: `${base}/api/oauth/register`,
    revocation_endpoint: `${base}/api/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
    scopes_supported: [SCOPE],
  });
});
