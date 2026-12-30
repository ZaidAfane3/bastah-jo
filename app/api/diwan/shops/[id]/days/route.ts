import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { daysOf, giveDays, lastOf, SELLS } from "@/server/extraDays";
import { emailNotice, notify } from "@/server/notify";
import { planOf } from "@/server/plans";
import { body, notFound, reasonOf, shopId, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";

export const dynamic = "force-dynamic";

/* Free days for one store («أيام إضافية», server/extraDays.ts), from its page in Diwan. */

/* GET ?days=7: what they would give, for the form to show before anything is saved: { days, from, until, fromToday, back }, or
   409
   with why this store can't have them ("no-date", "not-started"). */
export const GET = staffRoute("billing", async (req, _staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const days = daysOf(req.nextUrl.searchParams.get("days"));
  if (!days) return answer({ result: "invalid" }, 400);
  const { rows } = await (await db()).query(`SELECT ${SELLS} FROM shops WHERE account_id = $1`, [id]);
  const gives = giveDays(await planOf(id), days, rows[0]?.sells === true);
  if ("why" in gives) return answer({ result: gives.why }, 409);
  const { from, until, fromToday, back } = gives;
  return answer({ result: "ok", days, from, until, fromToday, back });
});

/* Gives them: { days: 1 to EXTRA_DAYS_MAX, reason, until, was: { plan, last }, myPassword }. `was` is what the form showed
   (`last`: server/extraDays.ts lastOf): 409 "changed" when it is not so any more. `until` is the new last day it showed:
   409 "date" with the one it would be now when the day changed at midnight, so nothing is ever saved that staff did not
   see. The same request sent twice gives them once (server/onceKey.ts): it is answered as the first
   time. The merchant is told in the bell and by email; it leaves one line in the activity log, and no payment. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const b = await body(req);
  const days = daysOf(b?.days);
  if (!days || typeof b?.until !== "string") return answer({ result: "invalid" }, 400);
  const reason = reasonOf(b.reason);
  if (!reason) return answer({ result: "reason-needed" }, 400);
  const was = b.was && typeof b.was === "object" ? (b.was as Record<string, unknown>) : {};
  const refused = await passwordAgain(req, staff, b.myPassword, "shop.days");
  if (refused) return refused;

  const c = await (await db()).connect();
  let news: Record<string, string | number> = {};
  const stop = async (data: Record<string, unknown>) => {
    await c.query("ROLLBACK");
    return answer(data, 409);
  };
  try {
    await c.query("BEGIN");
    /* one change of the store's plan at a time, a payment's too */
    const { rows } = await c.query(`SELECT ${SELLS} FROM shops WHERE account_id = $1 FOR UPDATE`, [id]);
    const p = await planOf(id, c);
    const plan = p.given ? p.plan : null;
    const last = lastOf(p);
    if ((was.plan ?? null) !== plan || (was.last ?? null) !== last) return await stop({ result: "changed" });
    const gives = giveDays(p, days, rows[0]?.sells === true);
    if ("why" in gives) return await stop({ result: gives.why });
    if (gives.until !== b.until) return await stop({ result: "date", until: gives.until });
    if (plan)
      /* the plan is paid from the new last day on, so its day of the month is that one's (shops.plan_day), as when staff
         type another date */
      await c.query(`UPDATE shops SET plan_paid_until = $2::date, plan_day = EXTRACT(DAY FROM $2::date)::smallint WHERE account_id = $1`, [id, gives.until]);
    else
      /* (free_paused_told: an email on its way that his orders are paused is not sent, and he is told again if they pause) */
      await c.query(`UPDATE shops SET free_until = $2, free_paused_told = false WHERE account_id = $1`, [id, gives.freeUntil]);
    await audit(req, staff.id, "shop.days", { type: "shop", id }, reason, { days, plan, before: { lastDay: gives.from }, after: { lastDay: gives.until }, store: await shopNameOf(id, c) }, c);
    news = { days, until: gives.until, ...(plan ? { plan } : {}), ...(gives.back ? { back: gives.back } : {}) };
    await notify(id, "extraDays", news, c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  emailNotice(id, "extraDays", news);
  return answer({ result: "ok" });
});
