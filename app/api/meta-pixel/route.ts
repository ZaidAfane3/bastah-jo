import { answer, currentAccount, readJson } from "@/server/auth";
import { logMerchant } from "@/server/merchantLog";
import { pixelOf, pixelOnForAll, savePixel, switchPixel } from "@/server/metaPixel";
import { planHas, planOf, planRefusal } from "@/server/plans";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's Meta Pixel (components/MetaPixelPage.tsx). GET: what is saved, and `live`: Diwan has it on.
   PUT { id }: another ID, or "" for none. PUT { on }: his own switch, the ID stays. */
export const GET = merchantRoute(async (_req, me) => {
  const [plan, saved, live] = await Promise.all([planOf(me.id), pixelOf(me.id), pixelOnForAll()]);
  return answer({ result: "ok", allowed: planHas(plan, "metaPixel"), from: planRefusal(plan, "metaPixel").plan, live, ...saved });
});

export const PUT = merchantRoute(async (req, me) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 1_000);
  const flip = typeof body?.on === "boolean" ? body.on : null;
  const r = flip !== null ? await switchPixel(me.id, flip) : await savePixel(me.id, body?.id);
  if (r.result !== "ok") return r.result === "plan" ? answer(planRefusal(await planOf(me.id), "metaPixel"), 403) : answer({ result: "invalid" }, 400);
  if (r.changed) logMerchant(me.id, (flip ?? body?.id) ? "app.pixel-on" : "app.pixel-off");
  return answer({ result: "ok", ...(await pixelOf(me.id)) });
});
