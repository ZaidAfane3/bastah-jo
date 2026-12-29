import { answer } from "@/server/auth";
import { deleteCampaign } from "@/server/campaignResults";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* DELETE /api/campaign-results/<id>: takes one of the signed-in merchant's own campaigns of links out of his results. Its
   links still open his store. Any other id answers 404. */
export const DELETE = merchantRoute(async (_req, me, ctx) => ((await deleteCampaign(me.id, String(ctx.params.id ?? ""))) ? answer({ result: "ok" }) : answer({ result: "none" }, 404)));
