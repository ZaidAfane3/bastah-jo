import type { Said } from "./merchantApi";
import { payOutcome, type PlanPayInfo } from "./planPay";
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
      const { kind, until, credit } = payOutcome(PLANS_DEFAULT, { plan, paidUntil, planDay: null }, id, today);
      return { id, price: PLANS_DEFAULT.plans[id].price, kind, until, credit };
    }),
    request: null,
  };
}

/** The plan the page opens on: the one in its address, the one of a refused request, or the one he is on; null: none */
export const pickedPlan = (asked: string | null, info: PlanPayInfo): PlanId | null => (isPlanId(asked) ? asked : (info.request?.plan ?? info.plan));

/** Whether the last paid day stays the same whichever day the transfer is confirmed: only when renewing a plan still paid */
export const fixedDay = (info: PlanPayInfo, kind: PlanPayInfo["plans"][number]["kind"], today: string): boolean => kind === "renew" && info.paidUntil !== null && info.paidUntil >= today;
