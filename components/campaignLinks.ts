import { cleanLine } from "./safe";
import { campaignLink, storeHome } from "./campaignRules";
import { atOnce } from "./steps";
import { fromFils, placedOrders, refundsIn, salesFigures, toFils, type CountedOrder, type Span } from "./storeNumbers";
import type { VisitSource } from "./visitStats";

/* Marketing > Campaign results: the rules the page (components/CampaignResults.tsx), the store's page
   (components/sendVisit.ts) and the server (server/campaignResults.ts, server/storeVisits.ts) share.

   A campaign here is a name the merchant gives to a group of ads or posts with one goal («إعلانات رمضان»). It has one
   link for each place he puts it in (PLACES): his store's address with the place in utm_source and the campaign's code
   in utm_campaign. A campaign email that started with its clicks counted (server/campaigns.ts) has a code too, put on
   its button's link.

   What is counted: a visit that opened such a link, and an order placed the same day (Jordan time) by the same visitor
   key (server/storeVisits.ts: no cookie, no IP address kept, a key that changes every day and in every store). The code
   says which campaign, never who the visitor is. */

export const CAMPAIGN_NAME_MAX = 60;
export const CAMPAIGN_PAGE_MAX = 500;
/** The most campaigns a store keeps at a time */
export const CAMPAIGNS_MAX = 100;

/** Where he can put a campaign's link, each with the word its utm_source holds (server/storeVisits.ts visitSource) */
export const PLACES = ["instagram", "facebook", "tiktok", "whatsapp", "google", "other"] as const satisfies readonly VisitSource[];
export type Place = (typeof PLACES)[number];

/** An address with a campaign's code on it (and the place, for a link he puts somewhere himself); the rest of it stays */
export function labelledUrl(url: string, code: string, place?: Place): string {
  const u = new URL(url);
  if (place) u.searchParams.set("utm_source", place);
  u.searchParams.set("utm_campaign", code);
  return u.toString();
}

/** The page of his store a campaign opens, kept without the store's link name (he may change it): "" is the home page.
    null: not a page of his store on Bastah. */
export function pageOf(url: unknown, slug: string): string | null {
  const typed = typeof url === "string" ? url.trim() : "";
  if (!typed) return "";
  if (typed.length > CAMPAIGN_PAGE_MAX) return null;
  const ok = campaignLink(typed, slug);
  if (!ok) return null;
  const u = new URL(ok);
  for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
  return `${u.pathname.slice(slug.length + 1).replace(/^\/$/, "")}${u.search}${u.hash}`;
}

/** The link he copies for one place */
export const placeLink = (slug: string, page: string, code: string, place: Place) => labelledUrl(`${storeHome(slug)}${page}`, code, place);

/** What the form sends, checked */
export function cleanCampaign(body: Record<string, unknown>, slug: string): { ok: true; name: string; page: string } | { ok: false; fields: ("name" | "page")[] } {
  const name = cleanLine(body.name, CAMPAIGN_NAME_MAX * 4);
  const page = pageOf(body.page, slug);
  const fields: ("name" | "page")[] = [];
  if (!name || name.length > CAMPAIGN_NAME_MAX) fields.push("name");
  if (page === null) fields.push("page");
  return fields.length || page === null ? { ok: false, fields } : { ok: true, name, page };
}

/* ---------------- the report ---------------- */

/** The periods the page offers (storeNumbers.ts Period) */
export const RESULT_PERIODS = ["last7", "last30", "thisMonth", "last365"] as const;
export type ResultPeriod = (typeof RESULT_PERIODS)[number];
export const resultPeriod = (v: unknown): ResultPeriod => (RESULT_PERIODS.includes(v as ResultPeriod) ? (v as ResultPeriod) : "last30");

/** visits: times a campaign's link was opened (a new one after 30 minutes without opening anything, as every visit);
    orders: placed in the period; sales: what those orders brought so far; waiting: those still on their way */
export type CampaignFigures = { visits: number; orders: number; sales: number; waiting: number };
export type CampaignResult = CampaignFigures & {
  code: string;
  kind: "links" | "email";
  /** the campaign's id (the links' own, or the email's) */
  id: string;
  name: string;
  createdAt: string;
  /** the page its links open ("": the home page); an email has none here */
  page: string;
  /** a campaign of links: the same numbers for each place that has any, most visits first */
  places: ({ place: VisitSource } & CampaignFigures)[];
};
export type CampaignReport = {
  slug: string;
  period: ResultPeriod;
  /** his plan shows results from this day only (YYYY-MM-DD), when the period reaches further back; null: all of it */
  since: string | null;
  campaigns: CampaignResult[];
  total: CampaignFigures;
};

/** The orders a campaign brought in a period and what they came to by now, by the reports' own rules: the orders placed
    in it (a CliQ or card order once its payment is marked received), their net sales (products after discounts, without
    delivery, once an order is a sale: a cash order when it is delivered) less what was given back since, and the net
    sales of the ones still on their way. */
export function orderFigures(orders: CountedOrder[], span: Span, now: number): Omit<CampaignFigures, "visits"> {
  const placed = atOnce(placedOrders(orders, span, now + 1));
  const ever = { from: 1, to: now + 1 };
  const f = salesFigures(placed, [], ever);
  return { orders: placed.length, sales: fromFils(toFils(f.net) - toFils(refundsIn(placed, ever).net)), waiting: f.expected.sales };
}
