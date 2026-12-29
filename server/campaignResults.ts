import { randomBytes } from "node:crypto";
import { CODE_LETTERS, emailCode } from "@/components/campaignCode";
import { CAMPAIGNS_MAX, cleanCampaign, orderFigures, type CampaignFigures, type CampaignReport, type CampaignResult, type ResultPeriod } from "@/components/campaignLinks";
import { dayNumberOfKey, dayNumberStart, jordanDayKey } from "@/components/jordanTime";
import { fromFils, periodSpans, toFils, type CountedOrder } from "@/components/storeNumbers";
import { VISIT_SOURCES, type VisitSource } from "@/components/visitStats";
import { shopOf } from "./campaigns";
import { open, plainText } from "./crypto";
import { db } from "./db";
import { planOf, reportsStart } from "./plans";
import { campaignOrders } from "./storeOrders";
import { campaignVisits } from "./storeVisits";

/* Marketing > Campaign results (GET/POST /api/campaign-results, DELETE /api/campaign-results/<id>): the merchant names a
   campaign, copies its link for each place he advertises in, and sees the visits, orders and sales each one brought.
   The rules are in components/campaignLinks.ts; a visit takes its campaign in server/storeVisits.ts recordVisit and an
   order in noteOrderCampaign. A campaign email shows here too, by itself (components/emailLabels.ts).

   In every plan. How far back it goes follows the plan's reports (server/plans.ts reportsStart).

   The visitor's own browser remembers the campaign for 7 days (components/storefront/campaignNote.ts) and sends it with
   the order; nobody is guessed from their network or kind of phone (owner, 29 Dec 2026). What it can't know: an order
   placed later than that, or from another phone or browser (the ad opened inside Instagram, the order from Safari), has
   no campaign. */

/* letters and digits that are not mistaken for each other */
const newCode = () => `c${Array.from(randomBytes(8), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join("")}`;

export type CreateResult =
  | { status: 200; body: { result: "ok"; campaign: { id: string; code: string } } }
  | { status: 400; body: { result: "invalid"; fields: ("name" | "page")[] } }
  | { status: 409; body: { result: "too-many" } };

/** A new campaign of links: { name, page } (page: an address in his store, or nothing for its home page) */
export async function createCampaign(accountId: string, body: Record<string, unknown>): Promise<CreateResult> {
  const pool = await db();
  const c = cleanCampaign(body, (await shopOf(pool, accountId))?.slug ?? "");
  if (!c.ok) return { status: 400, body: { result: "invalid", fields: c.fields } };
  const code = newCode();
  const { rows } = await pool.query(
    `INSERT INTO ad_campaigns (account_id, code, name, page)
       SELECT $1, $2, $3, $4 WHERE (SELECT count(*) FROM ad_campaigns WHERE account_id = $1) < ${CAMPAIGNS_MAX} RETURNING id`,
    [accountId, code, plainText(c.name), plainText(c.page)],
  );
  return rows[0] ? { status: 200, body: { result: "ok", campaign: { id: String(rows[0].id), code } } } : { status: 409, body: { result: "too-many" } };
}

/** Deletes one of his campaigns of links: its links still open the store, and count for no campaign. False: not his. */
export async function deleteCampaign(accountId: string, id: string): Promise<boolean> {
  if (!/^\d{1,18}$/.test(id)) return false;
  return !!(await (await db()).query(`DELETE FROM ad_campaigns WHERE id = $1 AND account_id = $2`, [id, accountId])).rowCount;
}

const sum = (list: CampaignFigures[]): CampaignFigures => ({
  visits: list.reduce((n, x) => n + x.visits, 0),
  orders: list.reduce((n, x) => n + x.orders, 0),
  sales: fromFils(list.reduce((n, x) => n + toFils(x.sales), 0)),
  waiting: fromFils(list.reduce((n, x) => n + toFils(x.waiting), 0)),
});

/** The report of a period: every campaign of links, and each campaign email that carries its code, newest first */
export async function campaignReport(accountId: string, period: ResultPeriod, now = Date.now()): Promise<CampaignReport> {
  const pool = await db();
  const [shop, plan] = await Promise.all([shopOf(pool, accountId), planOf(accountId)]);
  const { span } = periodSpans({ kind: period }, now);
  const month = reportsStart(plan);
  const first = month ? dayNumberStart(dayNumberOfKey(`${month}-01`) ?? 0) : 0;
  const cut = first > span.from;
  const from = cut ? first : span.from;
  const [links, emails, visits, orders] = await Promise.all([
    pool.query(`SELECT id, code, name, page, created_at FROM ad_campaigns WHERE account_id = $1 ORDER BY id DESC LIMIT ${CAMPAIGNS_MAX}`, [accountId]),
    pool.query(`SELECT id, subject, started_at FROM store_campaigns WHERE account_id = $1 AND labelled AND started_at IS NOT NULL ORDER BY id DESC LIMIT ${CAMPAIGNS_MAX}`, [accountId]),
    campaignVisits(accountId, jordanDayKey(from), jordanDayKey(span.to - 1)),
    campaignOrders(accountId, from),
  ]);
  const figures = (code: string, place?: VisitSource): CampaignFigures => ({
    visits: visits.reduce((n, v) => n + (v.code === code && (!place || v.source === place) ? v.visits : 0), 0),
    ...orderFigures(orders.filter((o) => o.code === code && (!place || o.source === place)).map((o) => o.order as unknown as CountedOrder), { from, to: span.to }, now),
  });
  const campaigns: CampaignResult[] = [
    ...links.rows.map((r) => ({
      code: String(r.code), kind: "links" as const, id: String(r.id), name: String(r.name), page: String(r.page), createdAt: new Date(r.created_at).toISOString(),
      ...figures(String(r.code)),
      places: VISIT_SOURCES.map((place) => ({ place, ...figures(String(r.code), place) })).filter((p) => p.visits || p.orders).sort((a, b) => b.visits - a.visits || b.orders - a.orders),
    })),
    ...emails.rows.map((r) => ({
      code: emailCode(r.id), kind: "email" as const, id: String(r.id), name: open(r.subject) ?? "", page: "", createdAt: new Date(r.started_at).toISOString(),
      ...figures(emailCode(r.id)),
      places: [],
    })),
  ].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return { slug: shop?.slug ?? "", period, since: cut ? jordanDayKey(from) : null, campaigns, total: sum(campaigns) };
}
