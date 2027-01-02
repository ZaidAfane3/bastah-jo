import type { StaffConnectRequest } from "@/components/diwan/staffClaude";
import { answer, readJson } from "@/server/auth";
import { baseOf, fromHere } from "@/server/connect/access";
import { staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { answerStaffRequest, CONNECT_PERM, staffClaudeOn, staffMark, staffRequestApp } from "@/server/staffConnect/access";

export const dynamic = "force-dynamic";

/* The page where a staff member allows an app to read Diwan (app/diwan/allow): what is asked, and their answer. A full
   staff sign-in and Bastah's own page are needed for both (server/staff.ts staffRoute), and their own password, typed
   again, to allow. */
const expired = () => answer({ result: "expired" }, 404);
const off = () => answer({ result: "off" }, 403);

export const GET = staffRoute(CONNECT_PERM, async (req) => {
  if (!(await staffClaudeOn())) return off();
  const asked: StaffConnectRequest | null = await staffRequestApp(req.nextUrl.searchParams.get("id") ?? "");
  return asked ? answer({ result: "ok", ...asked }) : expired();
});

export const POST = staffRoute(CONNECT_PERM, async (req, me) => {
  const b = await readJson(req, 2_000);
  if (typeof b?.id !== "string" || typeof b.allow !== "boolean") return answer({ result: "invalid" }, 400);
  let mark: string | undefined;
  if (b.allow) {
    if (!(await staffClaudeOn())) return off();
    if (!(await staffRequestApp(b.id))) return expired();
    /* read before the password is checked: one changed in between ends what is allowed now */
    mark = (await staffMark(me.id)) ?? undefined;
    const refused = await passwordAgain(req, me, b.myPassword, "claude.connect");
    if (refused) return refused;
    if (!mark) return expired();
  }
  const to = await answerStaffRequest(req, b.id, me.id, b.allow, mark);
  return to ? answer({ result: "ok", to: fromHere(baseOf(req), to) }) : expired();
});
