import { isObj } from "@/components/isObj";
import { answer, guarded, readJson, tooMany } from "@/server/auth";
import { CLAUDE_CALLBACK, REGISTERED_ID } from "@/server/connect/clients";
import { readSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

/* An app that registers before it asks (RFC 7591). Only Claude can: its answers go to Claude's own address, so every one is
   given the same id and nothing is kept (server/connect/clients.ts). */
export const POST = guarded(async (req) => {
  if (!(await readSetting("claude_connect")).on) return answer({ error: "off" }, 403);
  if (tooMany(req, "connect-register", 600, 10)) return answer({ error: "slow_down" }, 429);
  const b = await readJson(req, 16_000);
  const uris = isObj(b) && Array.isArray(b.redirect_uris) ? b.redirect_uris : [];
  if (!uris.length || uris.some((u) => u !== CLAUDE_CALLBACK)) return answer({ error: "invalid_redirect_uri" }, 400);
  return answer({ client_id: REGISTERED_ID, client_name: "Claude", redirect_uris: [CLAUDE_CALLBACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }, 201);
});
