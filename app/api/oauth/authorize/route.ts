import { NextResponse } from "next/server";
import { STAFF_ALLOW_PAGE, STAFF_MCP_PATH } from "@/components/diwan/staffClaude";
import { askToConnect, backToApp, baseOf, fromHere, namesPath, rightResource } from "@/server/connect/access";
import { clientOf, nameAt } from "@/server/connect/clients";
import { guarded, tooMany } from "@/server/auth";
import { askStaff, staffClaudeOn } from "@/server/staffConnect/access";

export const dynamic = "force-dynamic";

/* An app sends the merchant's browser here to ask for his store. What it asked is checked and kept, and he goes on to the
   page where he allows it (/connect). An app or an address that is not known is never sent an answer: he sees why instead.
   One that names Diwan's own address (server/staffConnect) goes to Diwan's page instead, and is kept apart from the
   merchants': a staff member allows it there. */
export const GET = guarded(async (req) => {
  const base = baseOf(req);
  const go = (to: string) => NextResponse.redirect(to, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  const sp = req.nextUrl.searchParams;
  const staff = namesPath(base, sp.get("resource"), STAFF_MCP_PATH);
  const page = `${base}${staff ? STAFF_ALLOW_PAGE : "/connect"}`;
  if (tooMany(req, "connect-ask", 60, 10)) return go(`${page}?error=1`);
  const [clientId, redirect, state] = [sp.get("client_id") ?? "", sp.get("redirect_uri") ?? "", sp.get("state")];
  const client = await clientOf(clientId);
  /* Diwan is for Claude alone (owner, 1 Jan 2027) */
  if (!client || (staff && client.of !== "claude") || redirect.length > 500 || !client.takes(redirect) || (state !== null && state.length > 2000)) return go(`${page}?error=1`);
  const no = (error: string) => go(fromHere(base, backToApp(redirect, state, { error })));
  if (sp.get("response_type") !== "code") return no("unsupported_response_type");
  const challenge = sp.get("code_challenge") ?? "";
  if (sp.get("code_challenge_method") !== "S256" || !/^[\w-]{43}$/.test(challenge)) return no("invalid_request");
  if (!staff && !rightResource(base, sp.get("resource"))) return no("invalid_target");
  if (staff && !(await staffClaudeOn())) return no("temporarily_unavailable");
  return go(`${page}?request=${await (staff ? askStaff : askToConnect)({ clientId, app: nameAt(redirect), redirect, challenge, state })}`);
});
