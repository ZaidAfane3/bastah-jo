import type { WaitingTransfer } from "@/components/diwan/waitingTransfer";
import { payOutcome } from "@/components/planPay";
import { isPlanId } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { readSetting } from "@/server/settings";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* The transfers waiting for staff, oldest first. Diwan's Payments page shows them at its top; one is confirmed or refused
   by ./[id]. No email or mobile here (security F08): the store's page shows them after the staff member's password. */
export const GET = staffRoute("billing", async () => {
  const pool = await db();
  const [setting, { rows }] = await Promise.all([
    readSetting("plans", pool),
    pool.query(
      `SELECT r.id, r.account_id, r.plan, r.amount, r.reference, r.created_at, s.name AS shop, s.store_number, s.status = 'suspended' AS suspended, a.name AS owner,
              s.plan AS now_plan, s.plan_paid_until::text AS until, s.plan_day
         FROM plan_requests r JOIN shops s ON s.account_id = r.account_id JOIN accounts a ON a.id = r.account_id
        WHERE r.status = 'waiting' ORDER BY r.created_at, r.id LIMIT 200`,
    ),
  ]);
  const today = storeToday();
  const list = rows.map((r): WaitingTransfer => {
    const current = { plan: isPlanId(r.now_plan) ? r.now_plan : null, paidUntil: (r.until as string | null) ?? null };
    const { kind, until, credit } = payOutcome(setting, { ...current, planDay: r.plan_day == null ? null : Number(r.plan_day) }, r.plan, today);
    return {
      id: String(r.id),
      shopId: String(r.account_id),
      shop: r.shop,
      storeNumber: r.store_number == null ? null : Number(r.store_number),
      owner: r.owner,
      suspended: r.suspended === true,
      plan: r.plan,
      amount: String(r.amount),
      reference: r.reference,
      sentAt: new Date(r.created_at).toISOString(),
      current,
      gives: { kind, until, credit },
    };
  });
  return answer({ result: "ok", rows: list });
});
