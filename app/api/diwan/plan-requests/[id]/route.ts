import { latin } from "@/components/digits";
import { payOutcome } from "@/components/planPay";
import { isPlanId, type PlanId } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";
import { answer } from "@/server/auth";
import { plainText, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { emailNotice, notify } from "@/server/notify";
import { closeTransfer, findTwins, foldReference, lockReference } from "@/server/planTransfers";
import { readSetting } from "@/server/settings";
import { body, dayOf, notFound, reasonOf, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { jordanDate } from "@/server/jordanSql";

export const dynamic = "force-dynamic";

/* Staff's answer to a merchant's CliQ transfer for a plan (components/planPay.ts), with their own password ({ myPassword },
   server/staffConfirm.ts passwordAgain):
   - { confirm: true, until }: the money arrived. Records the payment, starts the plan and tells the merchant. `until` is
     the last paid day the page showed: 409 "changed" with the new one, nothing saved, when it would be another (midnight
     passed, or the store's plan moved). 409 "same-payment", nothing saved, when this money seems recorded already
     (server/planTransfers.ts findTwins): a payment with this number, of this store or any other (`other`: another one's),
     or this store's own with no number, for the same amount in the same days. `payments` says which ones. It is recorded
     all the same when { again: true } is sent;
   - { confirm: true, same: true, payment, until? }: the payment just told (its id), of this same store, is this transfer.
     The transfer is closed as received and linked to it: no other payment, no message to the merchant. The plan stays as
     it is, unless that payment gave none (`months` 0): then it gives the plan as { until } above does, 409 "changed"
     included, or the merchant would have paid for a plan that never started. 409 "no-payment" when that payment is no
     longer one it could be, or bought a theme;
   - { refuse: true, reason }: it did not. The merchant reads the reason word for word, in his bell and by email.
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
  let tell: () => void;
  try {
    await c.query("BEGIN");
    /* the store first, then the transfer, in the same order as every payment of a store (../../shops/[id]/payments): two
       staff at once, or this and "Mark as paid", wait for each other here */
    const { rows: owner } = await c.query(`SELECT account_id FROM plan_requests WHERE id = $1`, [id]);
    if (!owner.length) return await stop({ result: "not-found" }, 404);
    const shop = String(owner[0].account_id);
    const { rows: shops } = await c.query(`SELECT plan, plan_paid_until::text AS until, plan_day FROM shops WHERE account_id = $1 FOR UPDATE`, [shop]);
    const { rows: asked } = await c.query(`SELECT plan, amount::text AS amount, reference, status, ${jordanDate("created_at")}::text AS sent_on FROM plan_requests WHERE id = $1 FOR UPDATE`, [id]);
    const [s, r] = [shops[0], asked[0] as { plan: PlanId; amount: string; reference: string; status: string; sent_on: string } | undefined];
    if (!s || !r) return await stop({ result: "not-found" }, 404);
    if (r.status !== "waiting") return await stop({ result: "decided", status: r.status });
    const target = { type: "shop", id: shop };
    const amount = r.amount;
    const store = await shopNameOf(shop, c);
    const money = { shop, amount, reference: r.reference, sentOn: r.sent_on };

    const today = storeToday();
    const before = { plan: isPlanId(s.plan) ? s.plan : null, paidUntil: (s.until as string | null) ?? null };
    const gives = payOutcome(await readSetting("plans", c), { ...before, planDay: s.plan_day == null ? null : Number(s.plan_day) }, r.plan, today);
    /* the store's plan starts or goes on, paid by this payment */
    const start = async (payment: string) => {
      await c.query(
        `UPDATE shops SET plan = $2, plan_paid_until = $3::date, plan_day = $5, plan_since = CASE WHEN plan IS DISTINCT FROM $2 THEN $4::date ELSE plan_since END WHERE account_id = $1`,
        [shop, r.plan, gives.until, today, gives.planDay],
      );
      await audit(req, staff.id, "shop.plan", target, null, { before, after: { plan: r.plan, paidUntil: gives.until }, payment, store }, c);
    };

    if (!confirm) {
      await c.query(`UPDATE plan_requests SET status = 'refused', reason = $2, decided_at = now(), decided_by = $3 WHERE id = $1`, [id, seal(reason), staff.id]);
      await audit(req, staff.id, "shop.payment_refused", target, reason, { request: id, plan: r.plan, amount, method: "cliq", reference: r.reference, store }, c);
      const said = { plan: r.plan, reason: reason! };
      await notify(shop, "planPaymentRefused", said, c);
      tell = () => emailNotice(shop, "planPaymentRefused", said);
    } else if (same) {
      const [twin] = await findTwins(c, money, samePayment);
      if (!twin || twin.other || twin.theme) return await stop({ result: "no-payment" });
      if (twin.months === 0) {
        if (gives.until !== until) return await stop({ result: "changed", until: gives.until });
        await c.query(`UPDATE payments SET months = 1, plan = $2 WHERE id = $1`, [twin.id, r.plan]);
        await start(twin.id);
      }
      await closeTransfer(c, id, twin.id, String(staff.id));
      await audit(req, staff.id, "shop.payment_linked", target, null, { request: id, payment: twin.id, plan: r.plan, amount, method: "cliq", reference: r.reference, store }, c);
      /* he was told of the payment when it was recorded */
      tell = () => {};
    } else {
      if (gives.until !== until) return await stop({ result: "changed", until: gives.until });
      const reference = plainText(latin(r.reference));
      await lockReference(c, foldReference(r.reference));
      if (b?.again !== true) {
        /* the same money marked by hand already ("Mark as paid"), sent twice by the merchant, or another store's transfer */
        const payments = await findTwins(c, money);
        if (payments.length) return await stop({ result: "same-payment", payments });
      }
      const { rows: paid } = await c.query(
        `INSERT INTO payments (account_id, amount, method, reference, paid_on, marked_by, note, months, plan) VALUES ($1, $2, 'cliq', $3, $4::date, $5, '', 1, $6) RETURNING id`,
        [shop, amount, reference, today, staff.id, r.plan],
      );
      const payment = String(paid[0].id);
      await start(payment);
      await closeTransfer(c, id, payment, String(staff.id));
      await audit(req, staff.id, "shop.payment", target, null, { payment, amount, method: "cliq", store }, c);
      const news = { amount, method: "cliq", plan: r.plan, until: gives.until };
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
