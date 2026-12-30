import { answer } from "@/server/auth";
import { staffCampaign, stopCampaign } from "@/server/campaigns";
import { notify } from "@/server/notify";
import { audit, staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** Stops a campaign that is sending: POST /api/diwan/campaigns/<id>/stop. The customers it hasn't reached yet never get
    it; a batch already handed to the email service still arrives. The merchant gets a notice in his bell, and the line
    goes to the staff log. Answers "ok" (with the campaign as it is now), "missing", "not-sending". */
export const POST = staffRoute("shops.status", async (req, me, { params }) => {
  const id = String(params.id ?? "");
  if (!(await staffCampaign(id))) return answer({ result: "missing" }, 404);
  const stopped = await stopCampaign(id, me.id, (c, s, left) => audit(req, me.id, "campaign.stop", { type: "campaign", id }, null, { account: s.accountId, title: s.subject, channel: s.channel, left }, c));
  if (!stopped) return answer({ result: "not-sending" }, 409);
  const now = await staffCampaign(id);
  await notify(stopped.accountId, "campaignStopped", { subject: stopped.subject });
  return answer({ result: "ok", campaign: now });
});
