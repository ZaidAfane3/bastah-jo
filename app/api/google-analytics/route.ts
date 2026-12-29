import { answer, currentAccount, readJson } from "@/server/auth";
import { analyticsOf, saveAnalytics } from "@/server/googleAnalytics";
import { logMerchant } from "@/server/merchantLog";
import { planHas, planOf, planRefusal } from "@/server/plans";
import { readSetting } from "@/server/settings";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's Google Analytics (components/GoogleAnalyticsForm.tsx): GET what is saved and whether he may use
   it, PUT { id, on }: his Measurement ID ("" for none) and whether it works in his store */
export const GET = merchantRoute(async (_req, me) => {
  const [plan, saved, offered] = await Promise.all([planOf(me.id), analyticsOf(me.id), readSetting("google_analytics")]);
  return answer({ result: "ok", allowed: planHas(plan, "googleAnalytics"), from: planRefusal(plan, "googleAnalytics").plan, offered: offered.on, ...saved });
});

export const PUT = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const r = await saveAnalytics(me.id, (await readJson(req, 1_000)) ?? {});
  if (r.result === "plan") return answer(planRefusal(await planOf(me.id), "googleAnalytics"), 403);
  if (r.result !== "ok") return answer({ result: r.result }, r.result === "off" ? 403 : 400);
  if (r.changed) logMerchant(me.id, r.saved.on ? "analytics.on" : "analytics.off");
  return answer({ result: "ok", ...r.saved });
});
