import type { Said } from "./merchantApi";
import { payOutcome, payPlanHref, type PlanPayInfo, type PlanRequest } from "./planPay";
import { isPlanId, PLAN_IDS, PLANS_DEFAULT, type PlanId } from "./plans";

/* What the payment page (PayPlan.tsx) makes of the server's answers (app/api/plan/pay), its sample, and which plan it
   opens on */

export type PayState = { is: "loading" } | { is: "failed"; said: Said } | { is: "ready"; info: PlanPayInfo };

/** GET /api/plan/pay */
export const payState = (r: Said): PayState => (r?.status === 200 && r.data.result === "ok" && Array.isArray(r.data.plans) ? { is: "ready", info: r.data as unknown as PlanPayInfo } : { is: "failed", said: r });

/** The page's sample in the tour (its plan and last paid day: demoData.ts tourPlan) and for a guest (no plan yet). The
    page writes its own words where Bastah's CliQ name stands, so nobody sends money to a made-up one. */
export function samplePay(plan: PlanId | null, paidUntil: string | null, today: string): PlanPayInfo {
  return {
    cliq: { cliq: "sample", name: "sample" },
    storeNumber: "12345",
    plan,
    paidUntil,
    plans: PLAN_IDS.map((id) => {
      const { kind, until, starts } = payOutcome({ plan, paidUntil, planDay: null }, id, today);
      return { id, price: PLANS_DEFAULT.plans[id].price, kind, until, starts };
    }),
    request: null,
  };
}

/** The plan the page opens on: the one in its address, the one of a refused request, or the one he is on; null: none */
export const pickedPlan = (asked: string | null, info: PlanPayInfo): PlanId | null => (isPlanId(asked) ? asked : ((info.request?.status === "refused" ? info.request.plan : null) ?? info.plan));

/** Puts the picked plan in the page's address. The state is null: with the browser's own (it carries Next's mark) Next takes
    the change for its own and never tells useSearchParams, so the page would stay on the plan before. */
export const showPlan = (plan: PlanId): void => window.history.replaceState(null, "", payPlanHref(plan));

/** The page as he first saw it, which he may have paid by (`first`: what is kept so far). A transfer that was confirmed is
    settled, so what he sees from then on counts; a page without Bastah's CliQ name is not one he could pay by. */
export function firstSeen(first: PlanPayInfo | null, info: PlanPayInfo): PlanPayInfo | null {
  if (!info.cliq.cliq) return first;
  const settled = info.request?.status === "received" && !(first?.request?.status === "received" && first.request.id === info.request.id);
  return !first || settled ? info : first;
}

/** The amount of his last request, refused or about to be replaced by another, when the same plan costs something else now,
    or null: sent again as it is, the new price would be asked for a transfer of the old one */
export function askedAmount(info: PlanPayInfo, plan: PlanId): number | null {
  const r = info.request;
  const now = info.plans.find((p) => p.id === plan)?.price;
  return r && r.status !== "received" && r.plan === plan && now !== undefined && Math.abs(r.amount - now) >= 0.0005 ? r.amount : null;
}

/** What Bastah changed since he first saw the page, maybe after he sent the money: the price of this plan, or where to pay */
export function changedSince(first: PlanPayInfo | null, info: PlanPayInfo, plan: PlanId): "price" | "cliq" | null {
  if (!first?.cliq.cliq) return null;
  const price = (i: PlanPayInfo) => i.plans.find((p) => p.id === plan)?.price ?? 0;
  if (first.cliq.cliq !== info.cliq.cliq) return "cliq";
  return Math.abs(price(first) - price(info)) >= 0.0005 ? "price" : null;
}

/** The bell's newest notice of an answer that came after `request` was sent, or null: the page then reads its own again */
export const answerNotice = (list: { id: string; kind: string; at?: number }[], request: PlanRequest | null): string | null =>
  request?.status === "waiting" ? (list.find((n) => (n.kind === "planPaymentRefused" || n.kind === "paymentReceived") && (n.at ?? 0) >= Date.parse(request.sentAt))?.id ?? null) : null;

/** Whether the last paid day stays the same whichever day the transfer is confirmed: when the plan he is on is still paid
    (renewed, or another after it), or renewed with a request that was sent while it was */
export const fixedDay = (info: PlanPayInfo, plan: Pick<PlanPayInfo["plans"][number], "kind" | "starts">, today: string): boolean => plan.starts !== null || plan.kind === "renew" && info.paidUntil !== null && (info.paidUntil >= today || info.sentInTime === true);
