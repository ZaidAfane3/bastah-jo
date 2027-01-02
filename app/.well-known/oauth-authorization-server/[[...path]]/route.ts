import { MCP_PATH } from "@/components/claudeConnect";
import { STAFF_MCP_PATH } from "@/components/diwan/staffClaude";
import { answer, guarded } from "@/server/auth";
import { baseOf, SCOPES } from "@/server/connect/access";
import { STAFF_SCOPE, staffClaudeOn } from "@/server/staffConnect/access";

export const dynamic = "force-dynamic";

/* Where an app learns how to ask a merchant for his store (RFC 8414), and with Diwan's own address after it, a staff member
   for Diwan, while that is on */
export const GET = guarded(async (req) => {
  const rest = req.nextUrl.pathname.replace(/^.*oauth-authorization-server/, "").replace(/\/$/, "");
  const staff = rest === STAFF_MCP_PATH && (await staffClaudeOn());
  if (rest && rest !== MCP_PATH && !staff) return answer({ error: "not_found" }, 404);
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
    /* every answer names this server (fromHere): ChatGPT then uses its one fixed address */
    authorization_response_iss_parameter_supported: true,
    scopes_supported: staff ? [STAFF_SCOPE] : SCOPES,
  });
});
