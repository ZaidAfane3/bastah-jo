import { latin } from "@/components/digits";
import { payMonths } from "@/components/planPay";
import { extendPaidUntil, isPlanId, planDayOf, type PlanId } from "@/components/plans";
import { answer } from "@/server/auth";
import { plainText, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { emailNotice, notify } from "@/server/notify";
import { closeTransfer, findRecorded, foldReference, lockReference, transferOf } from "@/server/planTransfers";
import { readSetting } from "@/server/settings";
import { body, dayOf, jodOf, notFound, shopId, shopNameOf, textOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { storeToday } from "@/components/jordanTime";
import { STAFF_TEXT } from "@/components/limits";

export const dynamic = "force-dynamic";

const METHODS = ["bank", "cliq", "cash", "card"];

/* Marks a payment as received: { amount (JOD), method, reference?, paidOn: "yyyy-mm-dd", note? }. With
   { months: 1 to 24 } it also moves the store's "paid until" that many months on (components/plans.ts extendPaidUntil),
   and { plan } gives it that plan (needed for a store with none); without months the payment stands on its own (a paid
   theme, say). With months it sends { was: { plan, paidUntil }, until }, what the form showed (`until`: the date after
   this payment): 409 "changed", nothing saved, when that changed since or the date would be another. This money recorded
   before (server/planTransfers.ts findRecorded: its transfer number on any payment, or on the transfer a payment closed,
   of this store or another; a CliQ payment of this amount and day with no number; the same amount, method, day and reference; or a transfer of this amount confirmed in those days): 409 "same-payment" with
   `payments` (which ones), nothing saved, unless { again: true } is sent. The merchant gets a message in their bell, and by email when the payment gave a plan.
   With months it also closes the store's waiting CliQ transfer when this is clearly its money (transferOf), so nobody
   confirms it a second time, and gives exactly what confirming that transfer gives (components/planPay.ts payMonths: the
   worth of the days left of another plan, not the days themselves). When `until` is not that date: 409 "closes" with
   `plan`, `until` and `credit` (the days kept), nothing saved: he confirms again with the date in front of him. When
   that transfer asks for another plan than this payment gives: 409 "other-plan" with `plan` (the one it asks for) and
   `until` (the date that plan would be paid until), nothing saved, unless { keep: that plan } is sent: then the payment
   is recorded as typed and the transfer keeps waiting. A payment that moves no plan leaves it waiting too: closed, the
   merchant would have paid for a plan that never started.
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

  /* the payment, its line in the activity log and the merchant's message are kept together or not at all, so a retry
     after a failure never finds the payment saved without them */
  const c = await (await db()).connect();
  /* what the merchant is told: with the plan and its last paid day when the payment gave them */
  let news: Record<string, string> = { amount, method };
  try {
    await c.query("BEGIN");
    /* one payment of a store at a time, so two staff recording the same one at once are seen by the check below */
    await c.query(`SELECT 1 FROM shops WHERE account_id = $1 FOR UPDATE`, [id]);
    await lockReference(c, foldReference(reference));
    const { rows } = await c.query(
      `INSERT INTO payments (account_id, amount, method, reference, paid_on, marked_by, note, request_key, months, plan) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (account_id, request_key) WHERE request_key IS NOT NULL DO NOTHING RETURNING id`,
      [id, amount, method, plainText(reference), paidOn, staff.id, seal(note), key, months, plan],
    );
    if (!rows.length) {
      await c.query("ROLLBACK");
      /* already saved by an earlier press of this form: the same payment answers as the first one did (no second log
         line or message). Sent again with another amount, way, date or reference (the first answer was lost and he
         corrected it), it is not answered "ok" as if the new details were
         kept: he is told the first one is saved. `about`: only the months or the plan differ, put right in the plan
         panel, not in the payment. */
      const { rows: was } = await c.query(
        `SELECT amount = $3::numeric AND method = $4 AND paid_on = $5::date AS same, reference,
                months IS NULL OR (months = $6 AND plan IS NOT DISTINCT FROM $7) AS same_plan
           FROM payments WHERE account_id = $1 AND request_key = $2`,
        [id, key, amount, method, paidOn, months, plan],
      );
      const first = was[0] as { same: boolean; reference: string | null; same_plan: boolean } | undefined;
      if (first && (!first.same || (first.reference ?? "") !== reference)) return answer({ result: "key-used" }, 409);
      return first && !first.same_plan ? answer({ result: "key-used", about: "plan" }, 409) : answer({ result: "ok" });
    }
    const recorded = { shop: id, payment: String(rows[0].id), amount, method, reference, paidOn };
    let transfer: Awaited<ReturnType<typeof transferOf>> = null;
    let itsPlan = false;
    /* the last paid day when the plan is the one the waiting transfer asks for */
    let asksUntil = "";
    if (months) {
      /* the store's plan and "paid until" moved with the payment, or not at all, with their own line in the log */
      const { rows: s } = await c.query(`SELECT plan, plan_paid_until::text AS until, plan_day FROM shops WHERE account_id = $1 FOR UPDATE`, [id]);
      const before = { plan: (s[0]?.plan as string | null) ?? null, paidUntil: (s[0]?.until as string | null) ?? null };
      /* changed since the form was opened (another plan, or the same payment recorded by somebody else): nothing is saved */
      if ((was.plan ?? null) !== before.plan || (was.paidUntil ?? null) !== before.paidUntil) {
        await c.query("ROLLBACK");
        return answer({ result: "changed", ...before }, 409);
      }
      const next = plan ?? before.plan;
      if (!next) {
        await c.query("ROLLBACK");
        return answer({ result: "no-plan" }, 409);
      }
      const day = s[0]?.plan_day == null ? null : Number(s[0].plan_day);
      transfer = await transferOf(c, recorded);
      itsPlan = transfer?.plan === next;
      const asks = transfer && payMonths(await readSetting("plans", c), { plan: before.plan as PlanId | null, paidUntil: before.paidUntil, planDay: day }, transfer.plan, months, today);
      asksUntil = asks?.until ?? "";
      const to = asks && itsPlan ? asks : { until: extendPaidUntil(before.paidUntil, months, today, day), planDay: planDayOf(before.paidUntil, today, day) };
      const after = { plan: next, paidUntil: to.until };
      news = { ...news, plan: next, until: to.until };
      /* the form promised another date (the day changed at midnight, say): never saved as something he did not see */
      if (typeof b?.until === "string" && b.until !== after.paidUntil) {
        await c.query("ROLLBACK");
        return answer(asks && itsPlan ? { result: "closes", plan: next, until: asks.until, credit: asks.credit } : { result: "changed", ...before }, 409);
      }
      await c.query(
        `UPDATE shops SET plan = $2, plan_paid_until = $3::date, plan_day = $5, plan_since = CASE WHEN plan IS DISTINCT FROM $2 THEN $4::date ELSE plan_since END WHERE account_id = $1`,
        [id, after.plan, after.paidUntil, today, to.planDay],
      );
      await audit(req, staff.id, "shop.plan", { type: "shop", id }, null, { before, after, payment: String(rows[0].id), store: await shopNameOf(id, c) }, c);
    }
    /* the same money recorded already under another key (the answer was lost and the page opened again, or another staff
       member recorded it): asked about once, saved only when he says it is another payment ({ again: true }) */
    if (b?.again !== true) {
      const payments = await findRecorded(c, recorded);
      if (payments.length) {
        await c.query("ROLLBACK");
        return answer({ result: "same-payment", payments }, 409);
      }
    }
    if (transfer && !itsPlan && b?.keep !== transfer.plan) {
      await c.query("ROLLBACK");
      return answer({ result: "other-plan", plan: transfer.plan, until: asksUntil }, 409);
    }
    const request = transfer && itsPlan ? transfer.id : null;
    if (request) await closeTransfer(c, request, recorded.payment, String(staff.id));
    await audit(req, staff.id, "shop.payment", { type: "shop", id }, note || null, { payment: String(rows[0].id), amount, method, store: await shopNameOf(id, c), ...(request ? { request } : {}) }, c);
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
