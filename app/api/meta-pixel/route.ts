import { answer, currentAccount, readJson } from "@/server/auth";
import { logMerchant } from "@/server/merchantLog";
import { pixelOf, savePixel } from "@/server/metaPixel";
import { planHas, planOf, planRefusal } from "@/server/plans";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's Meta Pixel (components/MetaPixelPage.tsx): GET what is saved, PUT { id }: another ID, or "" for none */
export const GET = merchantRoute(async (_req, me) => {
  const [plan, id] = await Promise.all([planOf(me.id), pixelOf(me.id)]);
  return answer({ result: "ok", allowed: planHas(plan, "metaPixel"), from: planRefusal(plan, "metaPixel").plan, id });
});

export const PUT = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const id = (await readJson(req, 1_000))?.id;
  const r = await savePixel(me.id, id);
  if (r.result !== "ok") return r.result === "plan" ? answer(planRefusal(await planOf(me.id), "metaPixel"), 403) : answer({ result: "invalid" }, 400);
  if (r.changed) logMerchant(me.id, id ? "pixel.on" : "pixel.off");
  return answer({ result: "ok", id });
});
