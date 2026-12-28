import type { ConnectionsAnswer } from "@/components/claudeConnect";
import { answer, readJson } from "@/server/auth";
import { connectionsOf, disconnect } from "@/server/connect/access";
import { logMerchant } from "@/server/merchantLog";
import { planHas, planOf, planRefusal } from "@/server/plans";
import { readSetting } from "@/server/settings";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The apps connected to the signed-in merchant's store (components/ClaudeSettings.tsx): the list, and ending one */
export const GET = merchantRoute(async (_req, me) => {
  /* off: what he connected before still waits there, so he can end it */
  if (!(await readSetting("claude_connect")).on) {
    const apps = await connectionsOf(me.id);
    return answer({ result: "off", ...(apps.length ? { apps } : {}) }, 403);
  }
  const plan = await planOf(me.id);
  const said: ConnectionsAnswer = { allowed: planHas(plan, "claudeConnect"), from: planRefusal(plan, "claudeConnect").plan, apps: await connectionsOf(me.id) };
  return answer({ result: "ok", ...said });
});

/* he can always end one, whatever his plan or Diwan's switch */
export const POST = merchantRoute(async (req, me) => {
  const id = (await readJson(req, 1_000))?.disconnect;
  if (typeof id !== "string") return answer({ result: "invalid" }, 400);
  const app = await disconnect(me.id, id);
  if (app) logMerchant(me.id, "app.disconnected", { app });
  return answer({ result: "ok" });
});
