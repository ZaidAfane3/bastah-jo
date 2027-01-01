import { NextResponse } from "next/server";
import { langOr } from "@/components/langs";
import { STAFF_MCP_PATH } from "@/components/diwan/staffClaude";
import { ACCESS_SECONDS, baseOf, namesPath, renew, rightResource, SCOPE, takeCode, type Tokens } from "@/server/connect/access";
import { guarded, readBytes, tooMany } from "@/server/auth";
import { sendEmailSoon } from "@/server/email";
import { appConnectedEmail } from "@/server/emailWords";
import { logMerchant } from "@/server/merchantLog";
import { renewStaff, STAFF_SCOPE, staffClaudeOn, takeStaffCode } from "@/server/staffConnect/access";

export const dynamic = "force-dynamic";

/* The app changes its one-time code, or its renewing token, for new tokens (server/connect/access.ts). The answers and
   errors are the ones OAuth 2.1 names, as the app reads them. A merchant's code or token is only looked for among the
   merchants', and one of Diwan's own (server/staffConnect) among Diwan's: naming the other's address gets nothing. */
const said = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
const no = (error: string) => said({ error }, 400);
const given = (t: Tokens, scope = SCOPE) => said({ access_token: t.access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: t.refresh, scope });

export const POST = guarded(async (req) => {
  /* every merchant's Claude comes from the same few addresses: a ceiling against floods only (a token can't be guessed) */
  if (tooMany(req, "connect-token", 3000, 10)) return said({ error: "slow_down" }, 429);
  const body = await readBytes(req, 8_000);
  if (!body) return no("invalid_request");
  const f = new URLSearchParams(Buffer.from(body).toString("utf8"));
  const v = (k: string) => f.get(k) ?? "";
  const named = f.get("resource");
  const staff = namesPath(baseOf(req), named, STAFF_MCP_PATH);
  if (!staff && !rightResource(baseOf(req), named)) return no("invalid_target");
  /* Diwan's switch is off: nothing is given, and what was connected is kept for when it is on again (an app that hears
     "invalid_grant" forgets it) */
  if (staff && !(await staffClaudeOn())) return said({ error: "temporarily_unavailable" }, 503);
  if (v("grant_type") === "refresh_token") {
    const t = staff ? null : await renew(v("refresh_token"), v("client_id"));
    if (t) return given(t);
    /* no address named: it may be one of Diwan's */
    const s = staff || (!named && (await staffClaudeOn())) ? await renewStaff(req, v("refresh_token"), v("client_id")) : null;
    return s ? given(s, STAFF_SCOPE) : no("invalid_grant");
  }
  if (v("grant_type") !== "authorization_code") return no("unsupported_grant_type");
  if (!v("code") || !/^[\w.~-]{43,128}$/.test(v("code_verifier"))) return no("invalid_request");
  const code = { code: v("code"), clientId: v("client_id"), redirect: v("redirect_uri"), verifier: v("code_verifier") };
  const c = staff ? null : await takeCode(code);
  if (!c) {
    const s = staff || (!named && (await staffClaudeOn())) ? await takeStaffCode(req, code) : null;
    return s ? given(s.tokens, STAFF_SCOPE) : no("invalid_grant");
  }
  logMerchant(c.accountId, "app.connected", { app: c.app });
  const lang = langOr(c.lang);
  if (c.to.includes("@")) sendEmailSoon({ to: c.to, lang, help: "dashboard", ...appConnectedEmail(lang, c.app) }, "the app-connected notice");
  return given(c.tokens);
});
