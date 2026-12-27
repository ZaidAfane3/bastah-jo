import type { ConnectRequest } from "@/components/claudeConnect";
import { answer, readJson } from "@/server/auth";
import { answerRequest, requestApp } from "@/server/connect/access";
import { db } from "@/server/db";
import { planHas, planOf, planRefusal } from "@/server/plans";
import { readSetting } from "@/server/settings";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The page where a merchant allows an app to read his store (/connect, components/ConnectApp.tsx): what is asked, and his
   answer. His own sign-in and Bastah's own page are needed for both (server/tickets.ts merchantRoute). */
const expired = () => answer({ result: "expired" }, 404);

export const GET = merchantRoute(async (req, me) => {
  if (!(await readSetting("claude_connect")).on) return answer({ result: "off" }, 403);
  const asked = await requestApp(req.nextUrl.searchParams.get("id") ?? "");
  if (!asked) return expired();
  const [plan, { rows }] = await Promise.all([planOf(me.id), (await db()).query(`SELECT name FROM shops WHERE account_id = $1`, [me.id])]);
  const said: ConnectRequest = { ...asked, store: String(rows[0]?.name ?? ""), allowed: planHas(plan, "claudeConnect"), from: planRefusal(plan, "claudeConnect").plan };
  return answer({ result: "ok", ...said });
});

export const POST = merchantRoute(async (req, me) => {
  if (!(await readSetting("claude_connect")).on) return answer({ result: "off" }, 403);
  const b = await readJson(req, 1_000);
  if (typeof b?.id !== "string" || typeof b.allow !== "boolean") return answer({ result: "invalid" }, 400);
  if (b.allow) {
    const plan = await planOf(me.id);
    if (!planHas(plan, "claudeConnect")) return answer(planRefusal(plan, "claudeConnect"), 403);
  }
  const to = await answerRequest(b.id, me.id, b.allow);
  return to ? answer({ result: "ok", to }) : expired();
});
