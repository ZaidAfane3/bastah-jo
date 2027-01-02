import { allows, freeStart, isPlanId, merchantPlan, planClosed, planIn, PLAN_IDS, planWith, reportsFrom, type MerchantPlan, type PlanFeature, type PlanId, type PlanNumbers, type PlansSetting, type StorePlanRow } from "@/components/plans";
import { inBin } from "@/components/safeOrder";
import { noteFreeUsed } from "./freeStart";
import { db } from "./db";
import { readSetting, type Reader } from "./settings";
import { storeToday } from "@/components/jordanTime";
import { savedValue } from "./store/values";
import { jordanStart } from "./jordanSql";
import { FREE_START_ORDER } from "./orderSql";
import { nextOf } from "./nextPlan";
import { liveSql, sentInTimeSql } from "./planEnd";
import { transferRefusedSql, transferWaitsSql } from "./planTransfers";
import { isObj } from "@/components/isObj";

/* The plan each store is on (components/plans.ts), read where the server adds, sends or shows something a plan decides.
   A caller holding a connection (a transaction, a lock) passes it as `q`: never a second one from the pool then
   (server/settings.ts Reader). Read each time, so a change in Diwan counts at once. */

export type StorePlan = {
  /** the plan he has: the one given, else Diwan's fallback */
  plan: PlanId;
  /** whether somebody gave it to him (false: the free start) */
  given: boolean;
  since: string | null;
  paidUntil: string | null;
  limits: PlanNumbers;
  setting: PlansSetting;
  /** its row as saved */
  row: StorePlanRow;
};

/** A store's plan now */
export async function planOf(accountId: string, q?: Reader): Promise<StorePlan> {
  const on = q ?? (await db());
  const setting = await readSetting("plans", on);
  const { rows } = await on.query(`SELECT plan, plan_since::text AS plan_since, plan_paid_until::text AS plan_paid_until, plan_day, next_plan, next_months, free_used_at, free_used_of, free_until, ${liveSql("shops")} AS live, ${sentInTimeSql("shops")} AS sent_in_time FROM shops WHERE account_id = $1`, [accountId]);
  const r = rows[0] ?? {};
  const row: StorePlanRow = { plan: isPlanId(r.plan) ? r.plan : null, since: (r.plan_since as string | null) ?? null, paidUntil: (r.plan_paid_until as string | null) ?? null, freeUsedAt: r.free_used_at ? new Date(r.free_used_at).toISOString() : null, freeUsedOf: (r.free_used_of as number | null) ?? null, freeUntil: r.free_until ? new Date(r.free_until).toISOString() : null, sentInTime: r.sent_in_time === true, live: r.live === true, next: nextOf(r), planDay: r.plan_day == null ? null : Number(r.plan_day) };
  const plan = planIn(setting, row);
  return { plan, given: row.plan !== null, since: row.since, paidUntil: row.paidUntil, limits: setting.plans[plan], setting, row };
}

/** Whether the store is closed to its customers because its plan ended (components/plans.ts planClosed) */
export const planEnded = (p: StorePlan): boolean => planClosed(p.row, storeToday());

/** Whether it takes no new customer orders because of its plan: its free orders and its days to choose a plan are over and
    it has none, or its plan ended and the store is closed (the same rule in SQL: server/planRenewals.ts ordersPausedSql) */
export const ordersPaused = (p: StorePlan): boolean => planEnded(p) || freeStart(p.setting, p.row, 0, Date.now())?.paused === true;

/** Whether a store's plan has a feature now */
export const planHas = (p: StorePlan, feature: PlanFeature): boolean => allows(p.setting, p.plan, feature);

/** What a route answers (403) when the plan doesn't have a feature: the plan to pay for to get it */
export const planRefusal = (p: StorePlan, feature: PlanFeature) => ({ result: "plan" as const, feature, plan: planWith(p.setting, feature) });

/** The most automatic reminders a cart gets by its store's plan (components/plans.ts planIn), as SQL over a shops row, for
    a query over many stores. Only fixed words go into the text. */
export const planRemindersSql = (s: PlansSetting, shop: string): string =>
  `(CASE COALESCE(${shop}.plan, '${s.fallback}') ${PLAN_IDS.map((p) => `WHEN '${p}' THEN ${Number(s.plans[p].cartReminders)}`).join(" ")} END)`;

/* ---------------- products ---------------- */

type Item = Record<string, unknown>;
const listOf = (text: string | null): unknown[] | null => {
  if (text === null) return [];
  try {
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
/* a product in the bin (components/safeOrder.ts inBin) takes no place (server/shops.ts productCount) */
const inStore = (p: unknown): p is Item => isObj(p) && !inBin(p);

/** How many products a saved list has in the store */
export const productsIn = (text: string | null): number => (listOf(text) ?? []).filter(inStore).length;

/* ---------------- the background video ---------------- */

/** A save of the design while the plan has no background video: a video put behind the page now is not kept, and the page
    keeps the background it had. A video it already had stays, and comes back when he had put a plain colour over it. Null: kept as sent. */
export function backgroundVideoOff(stored: string | null, sent: string): string | null {
  const read = (t: string | null): Item | null => {
    try {
      const v: unknown = t === null ? null : JSON.parse(t);
      return isObj(v) ? v : null;
    } catch {
      return null;
    }
  };
  const design = read(sent);
  const bg = design?.pageBackground;
  if (!design || !isObj(bg) || bg.kind !== "video") return null;
  const before = read(stored)?.pageBackground;
  if (isObj(before) && before.media === bg.media) return null;
  return JSON.stringify({ ...design, pageBackground: isObj(before) ? before : { ...bg, kind: "none", media: "" } });
}

/* ---------------- what he used ---------------- */

/** The campaign emails a store used this calendar month in Jordan: every reader of a campaign still going out, and what
    really went out of a finished one. `q`: the connection to read through (the start of a campaign holds a lock). */
export async function campaignEmailsUsed(accountId: string, q: Reader): Promise<number> {
  const { rows } = await q.query(
    `SELECT COALESCE(sum(CASE WHEN status = 'sending' THEN recipients ELSE sent END), 0)::int AS used
       FROM store_campaigns WHERE account_id = $1 AND channel = 'email'
        AND started_at >= ${jordanStart("month")}`,
    [accountId],
  );
  return Number(rows[0]?.used) || 0;
}

/** The orders that use up the free start: the ones customers placed on the store's page, counted by the
    rule Diwan and the pause go by (server/orderSql.ts FREE_START_ORDER): a cash order whatever its status, a cancelled one
    too; a card or CliQ one once its payment was received or it was delivered. Never the orders the merchant added himself. */
async function customerOrders(accountId: string, q: Reader): Promise<number> {
  const { rows } = await q.query(`SELECT count(*)::int AS n FROM store_orders o WHERE o.account_id = $1 AND ${FREE_START_ORDER()}`, [accountId]);
  return Number(rows[0]?.n) || 0;
}

/** The first Jordan month his reports go back to ("2026-10"), or null for all of them */
export const reportsStart = (p: StorePlan): string | null => reportsFrom(p.limits.reportMonths, storeToday());

/** What the merchant's pages show of his plan (GET /api/plan) */
export async function planForMerchant(accountId: string): Promise<MerchantPlan> {
  const pool = await db();
  /* a store that used its free orders before they were counted gets its days from now, the first time it is seen */
  await noteFreeUsed(accountId).catch((e) => console.error("[free start]", accountId, e));
  const p = await planOf(accountId);
  const [products, media, emails, orders, waits] = await Promise.all([
    savedValue(pool, accountId, "seen-products"),
    pool.query(`SELECT COALESCE(sum(bytes), 0)::bigint AS total FROM media WHERE account_id = $1`, [accountId]),
    campaignEmailsUsed(accountId, pool),
    p.given ? 0 : customerOrders(accountId, pool),
    pool.query(`SELECT ${transferWaitsSql("s")} AS checking, ${transferRefusedSql("s")} AS refused FROM shops s WHERE s.account_id = $1`, [accountId]),
  ]);
  const used = { products: productsIn(products), pictureBytes: Number(media.rows[0]?.total) || 0, campaignEmails: emails };
  return merchantPlan(p.setting, p.row, storeToday(), orders, used, Date.now(), waits.rows[0]?.checking === true, waits.rows[0]?.refused === true);
}
