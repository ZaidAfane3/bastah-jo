import { latin } from "@/components/digits";
import { payMonths } from "@/components/planPay";
import { isPlanId, type PlanId } from "@/components/plans";
import { answer } from "@/server/auth";
import { plainText, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { emailNotice, notify } from "@/server/notify";
import { sentInTimeSql } from "@/server/planEnd";
import { closeTransfer, foldReference, lockReference, othersOf, recordPayment, sameMoney, transferOf } from "@/server/planTransfers";
import { readSetting } from "@/server/settings";
import { body, dayOf, jodOf, notFound, shopId, shopNameOf, textOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { storeToday } from "@/components/jordanTime";
import { STAFF_TEXT } from "@/components/limits";

export const dynamic = "force-dynamic";

const METHODS = ["cliq", "cash", "card"];

/* No page of Diwan calls this since 29 Dec 2026 (the owner took its form off the store's page).
   Marks a payment as received: { amount (JOD), method, reference?, paidOn: "yyyy-mm-dd", note? }. With
   { months: 1 to 24 } it also pays for that many months of the store's plan, or of { plan } (needed for a store with none):
   what confirming a merchant's transfer gives (components/planPay.ts payMonths), so the paid days left of another plan
   become days of this one worth the same money. Without months the payment stands on its own. With months it sends
   { was: { plan, paidUntil }, until }, what the form showed (`until`: the last paid day after this payment): 409
   "changed", nothing saved, when that changed since; 409 "date" with `plan`, `until` and `credit` (the days kept) when
   the last paid day would be another: he confirms again with it in front of him.
   Money recorded before (server/planTransfers.ts sameMoney): 409 "same-payment" with `payments` (which ones), nothing
   saved, until each of them is in { others: [ids] }: he was shown them and says this is another payment.
   With months it also closes the store's waiting CliQ transfer when this is clearly its money (transferOf), and has its
   number. When that transfer asks for another plan than this payment gives: 409 "other-plan" with `plan` (the one it asks
   for), `until` and `credit` (the date that plan would be paid until), nothing saved, unless { keep: that plan } is sent: then the
   payment is recorded as typed and the transfer keeps waiting. A payment that moves no plan leaves it waiting too:
   closed, the merchant would have paid for a plan that never started. The merchant gets a message in their bell, and by email
   when the payment gave a plan.
   Needs the staff member's own password with it ({ myPassword }, server/staffConfirm.ts passwordAgain). */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const b = await body(req);
  const amount = jodOf(b?.amount);
  const method = typeof b?.method === "string" && METHODS.includes(b.method) ? b.method : null;
  const paidOn = dayOf(b?.paidOn);
  /* a payment of 0 isn't a payment (QA 31), and none is received on a day still to come (in Jordan) */
  const today = storeToday();
  if (!amount || !(Number(amount) > 0) || !method || !paidOn || paidOn > today) return answer({ result: "invalid" }, 400);
  /* the form's own key: the same press sent twice saves one payment */
  const key = typeof b?.key === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(b.key) ? b.key : null;
  /* 0: the payment moves nothing */
  const months = b?.months === undefined || b.months === 0 ? 0 : typeof b.months === "number" && Number.isInteger(b.months) && b.months >= 1 && b.months <= 24 ? b.months : null;
  const plan = b?.plan === undefined || b.plan === null ? null : isPlanId(b.plan) ? b.plan : undefined;
  if (months === null || plan === undefined || (plan && !months)) return answer({ result: "invalid" }, 400);
  /* the plan and "paid until" the form showed */
  const was = b?.was && typeof b.was === "object" ? (b.was as Record<string, unknown>) : {};
  const reference = latin(textOf(b?.reference, STAFF_TEXT.reference));
  const note = textOf(b?.note, STAFF_TEXT.payNote);
  const refused = await passwordAgain(req, staff, b?.myPassword, "shop.payment");
  if (refused) return refused;

  /* the payment, the plan, the lines in the activity log and the merchant's message are kept together or not at all, so a
     retry after a failure never finds the payment saved without them */
  const c = await (await db()).connect();
  /* what the merchant is told: with the plan and its last paid day when the payment gave them */
  let news: Record<string, string> = { amount, method };
  const stop = async (data: Record<string, unknown>, status = 409) => {
    await c.query("ROLLBACK");
    return answer(data, status);
  };
  try {
    await c.query("BEGIN");
    /* one payment of a store at a time, and one of a number: two staff recording the same one at once wait for each other */
    const { rows: shops } = await c.query(`SELECT plan, plan_paid_until::text AS until, plan_day, ${sentInTimeSql("shops")} AS sent_in_time FROM shops WHERE account_id = $1 FOR UPDATE`, [id]);
    await lockReference(c, foldReference(reference));

    /* already saved by an earlier press of this form: the same payment answers as the first one did (no second log line
       or message). Sent again with another amount, way, date or number (the first answer was lost and he corrected it),
       it is not answered "ok" as if the new details were kept: he is told the first one is saved. `about`: only the
       months or the plan differ, put right in the plan panel, not in the payment. With no number typed, the first may
       have taken the one of the transfer it closed. */
    if (key) {
      const { rows } = await c.query(
        `SELECT amount = $3::numeric AND method = $4 AND paid_on = $5::date AS same, reference, months IS NULL OR (months = $6 AND plan IS NOT DISTINCT FROM $7) AS same_plan,
                EXISTS (SELECT 1 FROM plan_requests r WHERE r.payment_id = payments.id) OR EXISTS (SELECT 1 FROM theme_requests r WHERE r.payment_id = payments.id)
                  OR EXISTS (SELECT 1 FROM photo_credit_requests r WHERE r.payment_id = payments.id) AS closed
           FROM payments WHERE account_id = $1 AND request_key = $2`,
        [id, key, amount, method, paidOn, months, plan],
      );
      const first = rows[0] as { same: boolean; reference: string | null; same_plan: boolean; closed: boolean } | undefined;
      if (first && (!first.same || ((first.reference ?? "") !== plainText(reference) && !(first.closed && !reference)))) return await stop({ result: "key-used" });
      if (first) return first.same_plan ? await stop({ result: "ok" }, 200) : await stop({ result: "key-used", about: "plan" });
    }

    /* what it does to the plan, worked out before anything is written */
    let gives: { before: { plan: PlanId | null; paidUntil: string | null }; plan: PlanId; until: string; planDay: number | null } | null = null;
    let transfer: Awaited<ReturnType<typeof transferOf>> = null;
    let asks = { until: "", credit: 0 };
    if (months) {
      const before = { plan: (shops[0]?.plan as string | null) ?? null, paidUntil: (shops[0]?.until as string | null) ?? null };
      /* changed since the form was opened (another plan, or the same payment recorded by somebody else) */
      if ((was.plan ?? null) !== before.plan || (was.paidUntil ?? null) !== before.paidUntil) return await stop({ result: "changed", ...before });
      const now = { plan: isPlanId(before.plan) ? before.plan : null, paidUntil: before.paidUntil, planDay: shops[0]?.plan_day == null ? null : Number(shops[0].plan_day) };
      const next = plan ?? now.plan;
      if (!next) return await stop({ result: "no-plan" });
      const setting = await readSetting("plans", c);
      /* the money of the transfer that waits counts from the day confirming the transfer itself would */
      transfer = await transferOf(c, { shop: id, amount, method, reference, paidOn });
      const own = { ...now, sentInTime: shops[0]?.sent_in_time === true };
      const to = payMonths(setting, transfer?.plan === next ? own : now, next, months, today);
      /* the form showed another date (the day changed at midnight, or a price): never saved as something he did not see */
      if (typeof b?.until === "string" && b.until !== to.until) return await stop({ result: "date", plan: next, until: to.until, credit: to.credit });
      gives = { before: { plan: now.plan, paidUntil: now.paidUntil }, plan: next, until: to.until, planDay: to.planDay };
      if (transfer) asks = payMonths(setting, own, transfer.plan, months, today);
    }
    const closes = transfer && gives && transfer.plan === gives.plan ? transfer : null;
    const number = reference || closes?.reference || "";
    if (!reference) await lockReference(c, foldReference(number));

    const payments = await sameMoney(c, { shop: id, amount, reference: number, from: paidOn, to: paidOn }, { others: othersOf(b?.others) });
    if (payments.length) return await stop({ result: "same-payment", payments });
    if (transfer && !closes && b?.keep !== transfer.plan) return await stop({ result: "other-plan", plan: transfer.plan, until: asks.until, credit: asks.credit });

    const payment = await recordPayment(c, { shop: id, amount, method, reference: number, paidOn, staff: String(staff.id), note: seal(note), key, months, plan });
    const store = await shopNameOf(id, c);
    if (gives) news = { ...news, plan: gives.plan, until: gives.until };
    if (gives) {
      /* the store's plan and "paid until" moved with the payment, or not at all, with their own line in the log */
      await c.query(
        `UPDATE shops SET plan = $2, plan_paid_until = $3::date, plan_day = $5, plan_since = CASE WHEN plan IS DISTINCT FROM $2 THEN $4::date ELSE plan_since END, extra_days = CASE WHEN plan IS DISTINCT FROM $2 OR plan_paid_until < $4::date THEN 0 ELSE extra_days END WHERE account_id = $1`,
        [id, gives.plan, gives.until, today, gives.planDay],
      );
      await audit(req, staff.id, "shop.plan", { type: "shop", id }, null, { before: gives.before, after: { plan: gives.plan, paidUntil: gives.until }, payment, store }, c);
    }
    if (closes) await closeTransfer(c, closes, payment, String(staff.id));
    await audit(req, staff.id, "shop.payment", { type: "shop", id }, note || null, { payment, amount, method, store, ...(closes ? { request: closes.id } : {}) }, c);
    await notify(id, "paymentReceived", news, c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  emailNotice(id, "paymentReceived", news);
  return answer({ result: "ok" });
});
