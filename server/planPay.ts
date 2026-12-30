import { payOutcome, PLAN_CLIQ_DEFAULT, type PlanPayInfo, type PlanRequest } from "@/components/planPay";
import { isPlanId, nextPlanOf, PLAN_IDS, type PlanId } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";
import { plainText } from "./crypto";
import { db } from "./db";
import { readSetting, type Reader } from "./settings";
import { nextOf } from "./nextPlan";
import { sentInTimeSql } from "./planEnd";
import { storeNumberText } from "./storeNumber";
import { spentSql } from "./planTransfers";
import { inTransaction } from "./tickets";
import { ownReceipt, receiptOf } from "./transferReceipts";

/* The merchant's side of paying for a plan by CliQ (components/planPay.ts): what the payment page shows, the request he
   sends once he paid, and another one in its place while it waits. Staff confirm or refuse it (app/api/diwan/plan-requests). */

type ShopRow = { plan: PlanId | null; paidUntil: string | null; planDay: number | null; sentInTime: boolean; storeNumber: string; next: ReturnType<typeof nextOf> };

/** The store's plan as saved. `lock`: held until the transaction ends, so a request is never sent, replaced or
    confirmed at the same moment as another (the confirming route locks the same row). */
async function shopRow(accountId: string, q: Reader, lock = false): Promise<ShopRow | null> {
  const { rows } = await q.query(`SELECT plan, plan_paid_until::text AS until, plan_day, ${sentInTimeSql("shops")} AS sent_in_time, store_number, next_plan, next_months FROM shops WHERE account_id = $1${lock ? " FOR UPDATE" : ""}`, [accountId]);
  const r = rows[0];
  return r ? { plan: isPlanId(r.plan) ? r.plan : null, paidUntil: (r.until as string | null) ?? null, planDay: r.plan_day == null ? null : Number(r.plan_day), sentInTime: r.sent_in_time === true, storeNumber: storeNumberText(r.store_number), next: nextOf(r) } : null;
}

/** His last request (PlanPayInfo `request`). A refused one is over once a payment was recorded after it (a theme's or photo credits' aside):
    the money was found and marked by hand. A received one is told for 2 days. */
async function requestOf(accountId: string, q: Reader): Promise<PlanRequest | null> {
  const { rows } = await q.query(
    `SELECT r.id, r.plan, r.amount, r.reference, r.status, r.reason, r.created_at, t.public_id AS receipt_public, t.name AS receipt_name,
            CASE r.status WHEN 'refused' THEN EXISTS (SELECT 1 FROM payments p WHERE p.account_id = r.account_id AND p.created_at > r.decided_at AND NOT ${spentSql("p")})
                        WHEN 'received' THEN r.decided_at < now() - interval '2 days' ELSE false END AS over
     FROM plan_requests r LEFT JOIN transfer_receipts t ON t.id = r.receipt_id WHERE r.account_id = $1 ORDER BY r.id DESC LIMIT 1`,
    [accountId],
  );
  const r = rows[0];
  if (!r || r.over) return null;
  return { id: String(r.id), plan: r.plan as PlanId, amount: Number(r.amount), reference: String(r.reference), sentAt: new Date(r.created_at as string).toISOString(), status: r.status as PlanRequest["status"], reason: String(r.reason ?? ""), receipt: receiptOf(r) };
}

export async function planPayInfo(accountId: string): Promise<PlanPayInfo> {
  const on = await db();
  const [plans, cliq, shop, request] = await Promise.all([readSetting("plans", on), readSetting("plan_cliq", on), shopRow(accountId, on), requestOf(accountId, on)]);
  const now = shop ?? { plan: null, paidUntil: null, planDay: null, sentInTime: false, storeNumber: "", next: null };
  const today = storeToday();
  return {
    cliq: cliq ?? PLAN_CLIQ_DEFAULT,
    storeNumber: now.storeNumber,
    plan: now.plan,
    paidUntil: now.paidUntil,
    sentInTime: now.sentInTime,
    plans: PLAN_IDS.map((id) => {
      const { kind, until, starts } = payOutcome(now, id, today);
      return { id, price: plans.plans[id].price, kind, until, starts };
    }),
    next: nextPlanOf(now),
    request,
  };
}

export type Asked = { result: "ok"; request: PlanRequest } | { result: "waiting" } | { result: "decided" } | { result: "next" } | { result: "not-open" } | { result: "no-store" } | { result: "price-changed"; price: number } | { result: "cliq-changed" } | { result: "no-receipt" };

/** "I've paid": one month of `plan` at `price` to `cliq`, as the page showed them, with the transfer's number and its receipt
    ("no-receipt": none, or not one of his). One waits at a time. `cliq` undefined: a page opened before it was sent along.
    `replaces`: the waiting request the page showed, which this one takes the place of (he typed a wrong number, say). It is
    a new row with its own id, so staff with the old one open can't confirm a number they did not check; it keeps the
    moment the first was sent, so a store kept open by it (server/planEnd.ts sentInTimeSql) stays open. "decided": staff
    answered that one meanwhile. "next": another plan he paid for waits already. Refused for any reason: the first one stays as it was. */
export const askPlan = (accountId: string, ask: { plan: PlanId; price: number; reference: string; receipt?: string | null; cliq?: string; replaces?: string }): Promise<Asked> =>
  inTransaction(async (c): Promise<Asked> => {
    const shop = await shopRow(accountId, c, true);
    if (!shop) return { result: "no-store" };
    if (shop.next) return { result: "next" };
    const cliq = await readSetting("plan_cliq", c);
    if (!cliq?.cliq) return { result: "not-open" };
    const last = await requestOf(accountId, c);
    const old = last?.status === "waiting" ? last.id : null;
    if (old !== null && old !== ask.replaces) return { result: "waiting" };
    if (old === null && ask.replaces && (await c.query(`SELECT 1 FROM plan_requests WHERE account_id = $1 AND id = $2`, [accountId, ask.replaces])).rows.length) return { result: "decided" };
    if (ask.cliq !== undefined && ask.cliq !== cliq.cliq) return { result: "cliq-changed" };
    /* prices have fils: under half a fils apart is the same price */
    const price = (await readSetting("plans", c)).plans[ask.plan].price;
    if (Math.abs(ask.price - price) >= 0.0005) return { result: "price-changed", price };
    const receipt = ask.receipt ? await ownReceipt(accountId, ask.receipt, c) : null;
    if (!receipt) return { result: "no-receipt" };
    const sent = old === null ? null : (await c.query(`DELETE FROM plan_requests WHERE account_id = $1 AND id = $2 AND status = 'waiting' RETURNING created_at::text AS at`, [accountId, old])).rows[0].at;
    await c.query(`INSERT INTO plan_requests (account_id, plan, amount, reference, created_at, asked_at, receipt_id) VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, now()), now(), $6)`, [accountId, ask.plan, price, plainText(ask.reference), sent, receipt]);
    const request = await requestOf(accountId, c);
    if (!request) throw new Error("the plan request just saved can't be read");
    return { result: "ok", request };
  });

/** Whether the request a kept answer names still stands (server/onceKey.ts): refused or replaced since, the same number sent
    again is a new request */
export async function requestStands(accountId: string, id: unknown): Promise<boolean> {
  const { rows } = await (await db()).query(`SELECT 1 FROM plan_requests WHERE account_id = $1 AND id::text = $2 AND status <> 'refused'`, [accountId, String(id)]);
  return rows.length > 0;
}

/** Takes back the request the page shows, while it waits: only for a page opened before 29 Dec 2026's change (DELETE in
    app/api/plan/pay). False: staff decided it meanwhile. One already gone (taken back on
    another device) is what he asked for. */
export const withdrawPlan = (accountId: string, id: string): Promise<boolean> =>
  inTransaction(async (c) => {
    await shopRow(accountId, c, true);
    const { rows } = await c.query(`DELETE FROM plan_requests WHERE account_id = $1 AND id = $2 AND status = 'waiting' RETURNING id`, [accountId, id]);
    if (rows.length) return true;
    return !(await c.query(`SELECT 1 FROM plan_requests WHERE account_id = $1 AND id = $2`, [accountId, id])).rows.length;
  });
