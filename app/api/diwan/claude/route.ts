import type { StaffConnectionsAnswer } from "@/components/diwan/staffClaude";
import { answer, readJson } from "@/server/auth";
import { can, staffRoute } from "@/server/staff";
import { CONNECT_PERM, disconnectStaff, staffClaudeOn, staffConnections } from "@/server/staffConnect/access";

export const dynamic = "force-dynamic";

/* «Diwan في Claude» (app/diwan/(console)/claude): the apps the signed-in staff member connected, and the rest of the team's
   for whoever may manage staff */
export const GET = staffRoute(CONNECT_PERM, async (_req, me) => {
  const everyone = can(me, "staff");
  const [on, list] = await Promise.all([staffClaudeOn(), staffConnections(everyone ? null : me.id)]);
  const said: StaffConnectionsAnswer = { on, mine: list.filter((c) => c.who.id === me.id), others: everyone ? list.filter((c) => c.who.id !== me.id) : null };
  return answer({ result: "ok", ...said });
});

/* ending one is always possible, also while it is switched off */
export const POST = staffRoute(null, async (req, me) => {
  const id = (await readJson(req, 1_000))?.disconnect;
  if (typeof id !== "string") return answer({ result: "invalid" }, 400);
  await disconnectStaff(req, me, id);
  return answer({ result: "ok" });
});
