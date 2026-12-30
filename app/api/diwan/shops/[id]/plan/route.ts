import { storeToday } from "@/components/jordanTime";
import { addDays, isPlanId } from "@/components/plans";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { body, dayOf, notFound, shopId, shopNameOf, textOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { JORDAN_TODAY } from "@/server/jordanSql";
import { doneAgain } from "@/server/onceKey";
import { STAFF_TEXT } from "@/components/limits";

export const dynamic = "force-dynamic";

/* Changes a store's plan: { plan: "basic" | "growth" | "pro" | null (back to the free start), paidUntil: "yyyy-mm-dd" |
   null, note?, was: { plan, paidUntil, next } }. `was` is what the form showed (`next`: the plan paid for that waits for
   this one to end, or null): 409 "changed" when somebody changed it since.
   409 "next": no last day while a paid plan waits. 409 "next-past": a last day before yesterday while one waits, which
   would use up days of it that he never had.
   A lower plan never deletes or hides anything of the store (components/plans.ts). Needs the staff member's own password
   ({ myPassword }), and leaves a line in the activity log with both plans and dates. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const b = await body(req);
  const plan = b?.plan === null ? null : isPlanId(b?.plan) ? b.plan : undefined;
  const paidUntil = b?.paidUntil === null ? null : dayOf(b?.paidUntil) ?? undefined;
  /* no plan has no "paid until" */
  if (plan === undefined || paidUntil === undefined || (plan === null && paidUntil !== null)) return answer({ result: "invalid" }, 400);
  const was = b?.was && typeof b.was === "object" ? (b.was as Record<string, unknown>) : {};
  const refused = await passwordAgain(req, staff, b?.myPassword, "shop.plan");
  if (refused) return refused;
  const note = textOf(b?.note, STAFF_TEXT.payNote);

  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    const { rows } = await c.query(`SELECT plan, plan_paid_until::text AS until, next_plan FROM shops WHERE account_id = $1 FOR UPDATE`, [id]);
    const before = { plan: (rows[0]?.plan as string | null) ?? null, paidUntil: (rows[0]?.until as string | null) ?? null };
    const next = (rows[0]?.next_plan as string | null) ?? null;
    if (before.plan === plan && before.paidUntil === paidUntil) {
      await c.query("ROLLBACK");
      return answer({ result: "ok" });
    }
    if ((was.plan ?? null) !== before.plan || (was.paidUntil ?? null) !== before.paidUntil || (was.next ?? null) !== next) {
      await c.query("ROLLBACK");
      return answer({ result: "changed", ...before, next }, 409);
    }
    /* his next plan is paid and starts the day after this one's last (server/nextPlan.ts): with no last day it never would, and
       with one long past its month would be over as it starts. Taking his plan away takes the one that waits too. */
    if (plan !== null && next && (paidUntil === null || paidUntil < addDays(storeToday(), -1))) {
      await c.query("ROLLBACK");
      return answer({ result: paidUntil === null ? "next" : "next-past" }, 409);
    }
    await c.query(
      /* another date sets the plan's day of the month anew (shops.plan_day); no date has none. Free days given before are no
         longer known apart from it (shops.extra_days). */
      `UPDATE shops SET plan = $2, plan_paid_until = $3::date,
              plan_day = CASE WHEN plan_paid_until IS NOT DISTINCT FROM $3::date THEN plan_day ELSE EXTRACT(DAY FROM $3::date)::smallint END,
              plan_since = CASE WHEN $2::text IS NULL THEN NULL WHEN plan IS DISTINCT FROM $2 THEN ${JORDAN_TODAY} ELSE plan_since END,
              extra_days = 0, next_plan = CASE WHEN $2::text IS NULL THEN NULL ELSE next_plan END, next_months = CASE WHEN $2::text IS NULL THEN NULL ELSE next_months END
        WHERE account_id = $1`,
      [id, plan, paidUntil],
    );
    await audit(req, staff.id, "shop.plan", { type: "shop", id }, note || null, { before: { ...before, ...(next ? { nextPlan: next } : {}) }, after: { plan, paidUntil, ...(next && plan ? { nextPlan: next } : {}) }, store: await shopNameOf(id, c) }, c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return answer({ result: "ok" });
}, doneAgain);
