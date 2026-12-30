import type { CreditTransfer, PlanTransfer, ThemeTransfer } from "@/components/diwan/waitingTransfer";
import { payOutcome } from "@/components/planPay";
import { isPlanId } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { readSetting } from "@/server/settings";
import { staffRoute } from "@/server/staff";
import { themeNames } from "@/server/themeNames";
import { receiptOf } from "@/server/transferReceipts";

export const dynamic = "force-dynamic";

/* The transfers waiting for staff, oldest first: `rows` for a plan, `themes` for a theme, `credits` for photo credits. Diwan's Payments page shows them
   together at its top; one is confirmed or refused by ./[id], a theme's by ../theme-requests/[id], photo credits' by
   ../photo-credit-requests/[id]. No email or mobile here (security F08): the store's page shows them after the staff member's password. */
export const GET = staffRoute("billing", async () => {
  const pool = await db();
  const from = (table: string, what: string) =>
    pool.query(
      `SELECT r.id, r.account_id, r.${what}, r.amount, r.reference, r.created_at, t.public_id AS receipt_public, t.name AS receipt_name, t.mime AS receipt_mime, s.name AS shop, s.store_number, s.status = 'suspended' AS suspended, a.name AS owner,
              s.plan AS now_plan, s.plan_paid_until::text AS until, s.plan_day
         FROM ${table} r JOIN shops s ON s.account_id = r.account_id JOIN accounts a ON a.id = r.account_id LEFT JOIN transfer_receipts t ON t.id = r.receipt_id
        WHERE r.status = 'waiting' ORDER BY r.created_at, r.id LIMIT 200`,
    );
  const [setting, plans, themes, credits] = await Promise.all([readSetting("plans", pool), from("plan_requests", "plan"), from("theme_requests", "theme_id"), from("photo_credit_requests", "credits")]);
  const today = storeToday();
  const receiptFor = (r: Record<string, unknown>) => {
    const one = receiptOf(r);
    return one && { ...one, picture: String(r.receipt_mime).startsWith("image/") };
  };
  const sent = (r: Record<string, unknown>) => ({
    id: String(r.id),
    shopId: String(r.account_id),
    shop: r.shop as string | null,
    storeNumber: r.store_number == null ? null : Number(r.store_number),
    owner: r.owner as string,
    amount: String(r.amount),
    reference: r.reference as string,
    receipt: receiptFor(r),
    sentAt: new Date(r.created_at as string).toISOString(),
    current: { plan: isPlanId(r.now_plan) ? r.now_plan : null, paidUntil: (r.until as string | null) ?? null },
    suspended: r.suspended === true,
  });
  const rows = plans.rows.map((r): PlanTransfer => {
    const row = sent(r);
    const { kind, until, credit } = payOutcome(setting, { ...row.current, planDay: r.plan_day == null ? null : Number(r.plan_day) }, r.plan, today);
    return { ...row, plan: r.plan, gives: { kind, until, credit } };
  });
  /* each theme's name is asked for once */
  const names = new Map<string, ReturnType<typeof themeNames>>();
  const nameOf = (id: string) => {
    const known = names.get(id) ?? themeNames(pool, id);
    names.set(id, known);
    return known;
  };
  return answer({ result: "ok", rows, credits: credits.rows.map((r): CreditTransfer => ({ ...sent(r), credits: Number(r.credits) })), themes: await Promise.all(themes.rows.map(async (r): Promise<ThemeTransfer> => ({ ...sent(r), theme: r.theme_id, themeName: await nameOf(r.theme_id) }))) });
});
