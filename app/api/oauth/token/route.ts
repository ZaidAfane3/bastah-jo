import { NextResponse } from "next/server";
import { langOr } from "@/components/langs";
import { ACCESS_SECONDS, baseOf, renew, rightResource, SCOPE, takeCode, type Tokens } from "@/server/connect/access";
import { guarded, readBytes, tooMany } from "@/server/auth";
import { sendEmailSoon } from "@/server/email";
import { appConnectedEmail } from "@/server/emailWords";
import { logMerchant } from "@/server/merchantLog";

export const dynamic = "force-dynamic";

/* The app changes its one-time code, or its renewing token, for new tokens (server/connect/access.ts). The answers and
   errors are the ones OAuth 2.1 names, as the app reads them. */
const said = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", Pragma: "no-cache" } });
const no = (error: string) => said({ error }, 400);
const given = (t: Tokens) => said({ access_token: t.access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: t.refresh, scope: SCOPE });

export const POST = guarded(async (req) => {
  /* every merchant's Claude comes from the same few addresses: a ceiling against floods only (a token can't be guessed) */
  if (tooMany(req, "connect-token", 3000, 10)) return said({ error: "slow_down" }, 429);
  const body = await readBytes(req, 8_000);
  if (!body) return no("invalid_request");
  const f = new URLSearchParams(Buffer.from(body).toString("utf8"));
  const v = (k: string) => f.get(k) ?? "";
  if (!rightResource(baseOf(req), f.get("resource"))) return no("invalid_target");
  if (v("grant_type") === "refresh_token") {
    const t = await renew(v("refresh_token"), v("client_id"));
    return t ? given(t) : no("invalid_grant");
  }
  if (v("grant_type") !== "authorization_code") return no("unsupported_grant_type");
  if (!v("code") || !/^[\w.~-]{43,128}$/.test(v("code_verifier"))) return no("invalid_request");
  const c = await takeCode({ code: v("code"), clientId: v("client_id"), redirect: v("redirect_uri"), verifier: v("code_verifier") });
  if (!c) return no("invalid_grant");
  logMerchant(c.accountId, "app.connected", { app: c.app });
  const lang = langOr(c.lang);
  if (c.to.includes("@")) sendEmailSoon({ to: c.to, lang, help: "dashboard", ...appConnectedEmail(lang, c.app) }, "the app-connected notice");
  return given(c.tokens);
});
