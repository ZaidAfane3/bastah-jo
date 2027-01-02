import { isObj } from "@/components/isObj";
import { answer, guarded, readJson, tooMany } from "@/server/auth";
import { AI_APPS, aiAppAt } from "@/components/aiApps";

export const dynamic = "force-dynamic";

/* An app that registers before it asks (RFC 7591). Only Claude, ChatGPT and Perplexity can: every address it gives must be
   one of the same app's own, so each app is given its one id and nothing is kept (server/connect/clients.ts). */
export const POST = guarded(async (req) => {
  if (tooMany(req, "connect-register", 600, 10)) return answer({ error: "slow_down" }, 429);
  const b = await readJson(req, 16_000);
  const uris: unknown[] = isObj(b) && Array.isArray(b.redirect_uris) ? b.redirect_uris : [];
  const of = typeof uris[0] === "string" ? aiAppAt(uris[0]) : null;
  if (!of || uris.some((u) => typeof u !== "string" || aiAppAt(u) !== of)) return answer({ error: "invalid_redirect_uri" }, 400);
  return answer({ client_id: of, client_name: AI_APPS[of].name, redirect_uris: [...new Set(uris)], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }, 201);
});
