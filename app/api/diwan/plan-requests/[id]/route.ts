import { payOutcome } from "@/components/planPay";
import { isPlanId, type PlanId } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";
import { answer } from "@/server/auth";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { emailNotice, notify } from "@/server/notify";
import { givenPlan, givePlan } from "@/server/nextPlan";
import { liveSql, sentInTimeSql } from "@/server/planEnd";
import { closeTransfer, foldReference, lockReference, othersOf, recordPayment, sameMoney } from "@/server/planTransfers";
import { body, dayOf, notFound, reasonOf, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { jordanDate } from "@/server/jordanSql";

export const dynamic = "force-dynamic";

/* Staff's answer to a merchant's CliQ transfer for a plan (components/planPay.ts), with their own password ({ myPassword },
   server/staffConfirm.ts passwordAgain):
   - { confirm: true, until }: the money arrived. Records the payment, starts the plan and tells the merchant. `until` is
     the last paid day the page showed: 409 "changed" with the new one, nothing saved, when it would be another (midnight
     passed, or the store's plan moved). 409 "same-payment" with `payments` (which ones), nothing saved, when this money
     seems recorded already (server/planTransfers.ts sameMoney), until each of them is in { others: [ids] }: he was shown
     them and says this is another payment;
   - { confirm: true, same: true, payment, until? }: the payment just told (its id), of this same store, is this transfer.
     The transfer is closed as received and linked to it: no other payment, and no message to the merchant, who was told
     of that one. The plan stays as it is, unless that payment gave none (`months` 0): then it gives the plan as { until }
     above does, 409 "changed" included, and the merchant is told, or he would have paid for a plan that never started. 409 "no-payment" when that payment is no
     longer one it could be, or bought a theme; 409 "spent" when it already gave its month and the store, its plan ended,
     is open only while this transfer waits: closing it would shut the store with no word of why;
   - { refuse: true, reason, held? }: it did not. The merchant reads the reason word for word, in his bell and by email.
     `held` false: the box did not say that this closes the store; 409 "closes" when it now does, and nothing is saved;
   Another plan than the one that runs waits for it to end (server/nextPlan.ts); 409 "next" when one waits already.
   Only a waiting transfer is answered: 409 "decided" with the answer it got. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = /^\d{1,18}$/.test(ctx.params.id ?? "") ? ctx.params.id : null;
  if (!id) return notFound();
  const b = await body(req);
  const confirm = b?.confirm === true;
  if (confirm === (b?.refuse === true)) return answer({ result: "invalid" }, 400);
  /* the payment he says it is */
  const same = confirm && b?.same === true;
  const samePayment = same && /^\d{1,18}$/.test(String(b?.payment ?? "")) ? String(b?.payment) : null;
  const until = confirm ? dayOf(b?.until) : null;
  const reason = confirm ? null : reasonOf(b?.reason);
  if (same ? !samePayment : confirm && !until) return answer({ result: "invalid" }, 400);
  if (!confirm && !reason) return answer({ result: "reason-needed" }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, confirm ? "shop.payment" : "shop.payment_refused");
  if (refused) return refused;

  /* the payment, the plan, the transfer's answer, the log and the merchant's message: all kept or none */
  const c = await (await db()).connect();
  const stop = async (data: Record<string, unknown>, status = 409) => {
    await c.query("ROLLBACK");
    return answer(data, status);
  };
  let tell: () => void = () => {};
  try {
    await c.query("BEGIN");
    /* the store first, then the transfer, in the same order as every payment of a store (../../shops/[id]/payments): two
       staff at once, or this and "Mark as paid", wait for each other here */
    const { rows: owner } = await c.query(`SELECT account_id FROM plan_requests WHERE id = $1`, [id]);
    if (!owner.length) return await stop({ result: "not-found" }, 404);
    const shop = String(owner[0].account_id);
    const { rows: shops } = await c.query(`SELECT plan, plan_paid_until::text AS until, plan_day, next_plan, ${sentInTimeSql("shops")} AS sent_in_time, ${liveSql("shops")} AS live FROM shops WHERE account_id = $1 FOR UPDATE`, [shop]);
    const { rows: asked } = await c.query(`SELECT plan, amount::text AS amount, reference, status, ${jordanDate("created_at")}::text AS sent_on FROM plan_requests WHERE id = $1 FOR UPDATE`, [id]);
    const [s, r] = [shops[0], asked[0] as { plan: PlanId; amount: string; reference: string; status: string; sent_on: string } | undefined];
    if (!s || !r) return await stop({ result: "not-found" }, 404);
    if (r.status !== "waiting") return await stop({ result: "decided", status: r.status });
    const target = { type: "shop", id: shop };
    const amount = r.amount;
    const store = await shopNameOf(shop, c);
    const today = storeToday();
    const transfer = { id, reference: r.reference };
    /* it moved between the day he sent its number and today */
    const money = { shop, amount, reference: r.reference, from: r.sent_on, to: today };
    const before = { plan: isPlanId(s.plan) ? s.plan : null, paidUntil: (s.until as string | null) ?? null };
    const gives = payOutcome({ ...before, planDay: s.plan_day == null ? null : Number(s.plan_day), sentInTime: s.sent_in_time === true }, r.plan, today);
    /* the plan ended, and only this transfer keeps it from closing the store (planEnd.ts) */
    const held = s.sent_in_time === true && before.paidUntil !== null && before.paidUntil < today;
    /* the store's plan starts or goes on, or the next one waits for it to end, paid by this payment */
    const start = async (payment: string) => {
      await givePlan(c, shop, r.plan, gives, 1, today);
      await audit(req, staff.id, "shop.plan", target, null, { ...givenPlan(before, r.plan, gives), payment, store }, c);
    };
    /* one plan waits at a time (askPlan refuses another transfer until it starts) */
    const nextWaits = s.next_plan !== null;

    if (!confirm) {
      /* the plan ended since he opened the box, which did not say that refusing closes the store */
      if (held && s.live === true && b?.held === false) return await stop({ result: "closes" });
      await c.query(`UPDATE plan_requests SET status = 'refused', reason = $2, decided_at = now(), decided_by = $3 WHERE id = $1`, [id, seal(reason), staff.id]);
      await audit(req, staff.id, "shop.payment_refused", target, reason, { request: id, plan: r.plan, amount, method: "cliq", reference: r.reference, store }, c);
      const said = { plan: r.plan, reason: reason! };
      await notify(shop, "planPaymentRefused", said, c);
      tell = () => emailNotice(shop, "planPaymentRefused", said);
    } else if (same) {
      await lockReference(c, foldReference(r.reference));
      const [twin] = await sameMoney(c, money, { only: samePayment });
      if (!twin || twin.other || twin.spent) return await stop({ result: "no-payment" });
      /* it paid for an earlier month, and only this transfer keeps the store open: closed as that payment, the store would
         shut while he reads that his transfer was confirmed. Refused with the reason, or confirmed as other money. */
      if (twin.months !== 0 && held) return await stop({ result: "spent" });
      if (twin.months === 0) {
        if (nextWaits) return await stop({ result: "next" });
        if (gives.until !== until) return await stop({ result: "changed", until: gives.until });
        await c.query(`UPDATE payments SET months = 1, plan = $2 WHERE id = $1`, [twin.id, r.plan]);
        await start(twin.id);
        /* the payment was told of when it was recorded; that it pays for a plan is new */
        const news = { amount: twin.amount, method: twin.method, plan: r.plan, until: gives.until, ...(gives.starts ? { starts: gives.starts } : {}) };
        await notify(shop, "paymentReceived", news, c);
        tell = () => emailNotice(shop, "paymentReceived", news);
      }
      await closeTransfer(c, transfer, twin.id, String(staff.id));
      await audit(req, staff.id, "shop.payment_linked", target, null, { request: id, payment: twin.id, plan: r.plan, amount, method: "cliq", reference: r.reference, store }, c);
    } else {
      if (nextWaits) return await stop({ result: "next" });
      if (gives.until !== until) return await stop({ result: "changed", until: gives.until });
      await lockReference(c, foldReference(r.reference));
      /* the same money marked by hand already ("Mark as paid"), sent twice by the merchant, or another store's transfer */
      const payments = await sameMoney(c, money, { others: othersOf(b?.others) });
      if (payments.length) return await stop({ result: "same-payment", payments });
      const payment = await recordPayment(c, { shop, amount, method: "cliq", reference: r.reference, paidOn: today, staff: String(staff.id), note: "", months: 1, plan: r.plan });
      await start(payment);
      await closeTransfer(c, transfer, payment, String(staff.id));
      await audit(req, staff.id, "shop.payment", target, null, { payment, amount, method: "cliq", store }, c);
      const news = { amount, method: "cliq", plan: r.plan, until: gives.until, ...(gives.starts ? { starts: gives.starts } : {}) };
      await notify(shop, "paymentReceived", news, c);
      tell = () => emailNotice(shop, "paymentReceived", news);
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  tell();
  return answer({ result: "ok" });
});
