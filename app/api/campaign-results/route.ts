import { resultPeriod } from "@/components/campaignLinks";
import { answer, readJsonOr, unreadable } from "@/server/auth";
import { campaignReport, createCampaign } from "@/server/campaignResults";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's campaign results (server/campaignResults.ts, Marketing > Campaign results). Only his own
   store's: the account comes from his session.
     GET  /api/campaign-results?period=last7|last30|thisMonth|last365   { report }: counts and sums, nothing of a visitor
     POST /api/campaign-results   a new campaign of links: { name, page } -> { campaign: { id, code } }; 400 "invalid"
                                  (with the fields), 409 "too-many" */
const MAX_BODY = 4_000;

export const GET = merchantRoute(async (req, me) => answer({ result: "ok", report: await campaignReport(me.id, resultPeriod(req.nextUrl.searchParams.get("period"))) }));

export const POST = merchantRoute(async (req, me) => {
  const read = await readJsonOr(req, MAX_BODY);
  if (!("body" in read)) return unreadable(read.why);
  const r = await createCampaign(me.id, read.body);
  return answer(r.body, r.status);
});
