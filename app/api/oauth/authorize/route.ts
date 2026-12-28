import { NextResponse } from "next/server";
import { askToConnect, backToApp, baseOf, rightResource } from "@/server/connect/access";
import { clientOf } from "@/server/connect/clients";
import { guarded, tooMany } from "@/server/auth";
import { readSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

/* An app sends the merchant's browser here to ask for his store. What it asked is checked and kept, and he goes on to the
   page where he allows it (/connect). An app or an address that is not known is never sent an answer: he sees why instead. */
export const GET = guarded(async (req) => {
  const base = baseOf(req);
  const go = (to: string) => NextResponse.redirect(to, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  if (!(await readSetting("claude_connect")).on) return go(`${base}/connect?error=off`);
  if (tooMany(req, "connect-ask", 60, 10)) return go(`${base}/connect?error=1`);
  const sp = req.nextUrl.searchParams;
  const [clientId, redirect, state] = [sp.get("client_id") ?? "", sp.get("redirect_uri") ?? "", sp.get("state")];
  const client = await clientOf(clientId);
  if (!client || redirect.length > 500 || !client.takes(redirect) || (state !== null && state.length > 2000)) return go(`${base}/connect?error=1`);
  const no = (error: string) => go(backToApp(redirect, state, { error }));
  if (sp.get("response_type") !== "code") return no("unsupported_response_type");
  const challenge = sp.get("code_challenge") ?? "";
  if (sp.get("code_challenge_method") !== "S256" || !/^[\w-]{43}$/.test(challenge)) return no("invalid_request");
  if (!rightResource(base, sp.get("resource"))) return no("invalid_target");
  return go(`${base}/connect?request=${await askToConnect({ clientId, app: client.app, redirect, challenge, state })}`);
});
