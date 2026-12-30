import { cleanReference } from "@/components/planPay";
import { isPlanId } from "@/components/plans";
import { answer, readJson, tooManyFor } from "@/server/auth";
import { formOk } from "@/server/forms";
import { askPlan, planPayInfo, requestStands, withdrawPlan } from "@/server/planPay";
import { merchantRoute } from "@/server/tickets";
import { receiptId } from "@/server/transferReceipts";

export const dynamic = "force-dynamic";

/* Paying for a plan by CliQ (components/planPay.ts, components/PayPlan.tsx, /settings/plan). No money moves here: he sends
   it from his bank's app, says so here, and Bastah's staff confirm it once they see it (app/api/diwan/plan-requests).
   - GET: PlanPayInfo.
   - POST { plan, price, reference, cliq, receipt, replaces? }: "I've paid". `receipt`: the id app/api/plan/receipt gave;
     "no-receipt" (409): none, or one that was let go. "ok" with the request; "waiting" (409: one waits
     already, other than `replaces`: the id of the waiting request this one takes the place of); "decided" (409: staff
     answered that one meanwhile); "next" (409: another plan he paid for starts when this one ends);
     "price-changed" (409, with the price now: staff changed it since the page opened); "cliq-changed" (409: the
     CliQ name did); "not-open" (409: Diwan has no CliQ
     name); "invalid" (400); "slow-down" (429: 10 in an hour).
   - DELETE { id }: takes back the waiting request; "decided" (409) when staff answered it meanwhile. No page calls it any
     more (owner, 29 Dec 2026: another request replaces it): it is here for pages opened before that went live, and can go,
     with withdrawPlan, in the first release after it. */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await planPayInfo(me.id)) }));

const isId = (v: unknown): v is string => typeof v === "string" && /^\d{1,18}$/.test(v);

export const POST = merchantRoute(async (req, me) => {
  if (tooManyFor(`plan-pay:${me.id}`, 10, 60)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, 1_000);
  if (!formOk("planPay", body)) return answer({ result: "invalid" }, 400);
  const reference = cleanReference(body?.reference);
  const price = body?.price;
  const replaces = body?.replaces;
  if (!isPlanId(body?.plan) || !reference || typeof price !== "number" || (replaces !== undefined && !isId(replaces))) return answer({ result: "invalid" }, 400);
  const r = await askPlan(me.id, { plan: body.plan, price, reference, receipt: receiptId(body.receipt), cliq: typeof body.cliq === "string" ? body.cliq : undefined, replaces });
  return answer(r, r.result === "ok" ? 200 : r.result === "no-store" ? 404 : 409);
  /* the same number sent again after staff refused it is a new request, not the first press's answer */
}, (kept, me) => requestStands(me.id, kept.request?.id));

export const DELETE = merchantRoute(async (req, me) => {
  const id = (await readJson(req, 1_000))?.id;
  if (!isId(id)) return answer({ result: "invalid" }, 400);
  return (await withdrawPlan(me.id, id)) ? answer({ result: "ok" }) : answer({ result: "decided" }, 409);
});
