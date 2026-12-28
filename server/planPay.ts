import { payOutcome, PLAN_CLIQ_DEFAULT, type PlanPayInfo, type PlanRequest } from "@/components/planPay";
import { isPlanId, PLAN_IDS, type PlanId } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";
import { plainText } from "./crypto";
import { db } from "./db";
import { readSetting, type Reader } from "./settings";
import { storeNumberText } from "./storeNumber";
import { inTransaction } from "./tickets";

/* The merchant's side of paying for a plan by CliQ (components/planPay.ts): what the payment page shows, the request he
   sends once he paid, and taking it back while it waits. Staff confirm or refuse it (app/api/diwan/plan-requests). */

type ShopRow = { plan: PlanId | null; paidUntil: string | null; planDay: number | null; storeNumber: string };

/** The store's plan as saved. `lock`: held until the transaction ends, so a request is never sent, taken back or
    confirmed at the same moment as another (the confirming route locks the same row). */
async function shopRow(accountId: string, q: Reader, lock = false): Promise<ShopRow | null> {
  const { rows } = await q.query(`SELECT plan, plan_paid_until::text AS until, plan_day, store_number FROM shops WHERE account_id = $1${lock ? " FOR UPDATE" : ""}`, [accountId]);
  const r = rows[0];
  return r ? { plan: isPlanId(r.plan) ? r.plan : null, paidUntil: (r.until as string | null) ?? null, planDay: r.plan_day == null ? null : Number(r.plan_day), storeNumber: storeNumberText(r.store_number) } : null;
}

/** His waiting request, or his last one when staff refused it; null once one was received, or with none */
async function requestOf(accountId: string, q: Reader): Promise<PlanRequest | null> {
  const { rows } = await q.query(`SELECT id, plan, amount, reference, status, reason, created_at FROM plan_requests WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [accountId]);
  const r = rows[0];
  if (!r || r.status === "received") return null;
  return { id: String(r.id), plan: r.plan as PlanId, amount: Number(r.amount), reference: String(r.reference), sentAt: new Date(r.created_at as string).toISOString(), status: r.status as PlanRequest["status"], reason: String(r.reason ?? "") };
}

export async function planPayInfo(accountId: string): Promise<PlanPayInfo> {
  const on = await db();
  const [plans, cliq, shop, request] = await Promise.all([readSetting("plans", on), readSetting("plan_cliq", on), shopRow(accountId, on), requestOf(accountId, on)]);
  const now = shop ?? { plan: null, paidUntil: null, planDay: null, storeNumber: "" };
  const today = storeToday();
  return {
    cliq: cliq ?? PLAN_CLIQ_DEFAULT,
    storeNumber: now.storeNumber,
    plan: now.plan,
    paidUntil: now.paidUntil,
    plans: PLAN_IDS.map((id) => {
      const { kind, until, credit } = payOutcome(plans, now, id, today);
      return { id, price: plans.plans[id].price, kind, until, credit };
    }),
    request,
  };
}

export type Asked = { result: "ok"; request: PlanRequest } | { result: "waiting" } | { result: "not-open" } | { result: "no-store" } | { result: "price-changed"; price: number };

/** "I've paid": one month of `plan` at `price`, the price the page showed, with the transfer's number. One waits at a time. */
export const askPlan = (accountId: string, ask: { plan: PlanId; price: number; reference: string }): Promise<Asked> =>
  inTransaction(async (c): Promise<Asked> => {
    if (!(await shopRow(accountId, c, true))) return { result: "no-store" };
    const cliq = await readSetting("plan_cliq", c);
    if (!cliq?.cliq) return { result: "not-open" };
    if ((await requestOf(accountId, c))?.status === "waiting") return { result: "waiting" };
    /* prices have fils: under half a fils apart is the same price */
    const price = (await readSetting("plans", c)).plans[ask.plan].price;
    if (Math.abs(ask.price - price) >= 0.0005) return { result: "price-changed", price };
    await c.query(`INSERT INTO plan_requests (account_id, plan, amount, reference) VALUES ($1, $2, $3, $4)`, [accountId, ask.plan, price, plainText(ask.reference)]);
    const request = await requestOf(accountId, c);
    if (!request) throw new Error("the plan request just saved can't be read");
    return { result: "ok", request };
  });

/** Takes back the request the page shows, while it waits. False: staff decided it meanwhile (or it is gone). */
export const withdrawPlan = (accountId: string, id: string): Promise<boolean> =>
  inTransaction(async (c) => {
    await shopRow(accountId, c, true);
    const { rows } = await c.query(`DELETE FROM plan_requests WHERE account_id = $1 AND id = $2 AND status = 'waiting' RETURNING id`, [accountId, id]);
    return rows.length > 0;
  });
