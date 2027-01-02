/* Bastah's plans (owner, 22 Dec 2026), cheapest first: Start, Launch and Growth («البداية»، «الانطلاقة»، «النمو»). The one place that says what each plan has, for the server
   and the pages alike: no React, no database.

   - Their ids in the code and the database are older than their names (owner, 1 Jan 2027: only the names changed): "basic"
     is Start, "growth" is Launch and "pro" is Growth. The names are written in PLAN_NAMES alone; a sentence takes them from
     there (planPhrase, plansWithText).
   - The free start is "the free period" / «الفترة المجانية» on the pages, so nobody takes it for the plan «البداية».

   - The prices and numbers are Diwan's (platform setting "plans", PLANS_DEFAULT until saved); which features each plan
     has too (`features`). A number of 0 means the plan does not have that feature at all.
   - Which plan a store is on: shops.plan / plan_since / plan_paid_until (server/schema.ts), read by server/plans.ts.
     A store nobody gave a plan is on the free start (owner, 22 Dec 2026): Diwan's `fallback` plan's features, and its
     first `freeOrders` orders are free. Then he has `chooseDays` days to choose a plan while his store keeps selling;
     with none chosen by then, new customer orders pause (server/freeStart.ts) until staff give him a plan. Everything
     else stays open to him, and his store and products stay visible.
   - Staff can give one store free days (server/extraDays.ts): its plan's last day moves, or its days to choose a plan.
   - Every limit is checked on the server. The pages use the same rules only to say it before he tries.
   - A lower plan never deletes or hides anything he made and never stops his customers ordering: it only stops him from
     adding more, and what sends by itself pauses and says why.
   - A paid plan ends with its last paid day, in Jordan (owner, 29 Dec 2026): not renewed by then, the store closes to its
     customers at once (planClosed, server/planEnd.ts). His dashboard stays open to him, nothing is deleted, and a
     recorded payment opens the store again by itself.
   - Another plan never cuts a paid one short (owner, 30 Dec 2026): paid for while one runs, it waits (shops.next_plan) and
     starts the day after its last paid day (server/nextPlan.ts).
   - No trial days and no fourth plan. Bastah Ship and WhatsApp messages are outside the plans. */

import type { Lang } from "./content";
import { isObj } from "./isObj";

export const PLAN_IDS = ["basic", "growth", "pro"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export const isPlanId = (v: unknown): v is PlanId => PLAN_IDS.includes(v as PlanId);

/** A plan's price (JOD a month) and its numbers, all changeable in Diwan */
export type PlanNumbers = {
  price: number;
  /** products in the store (deleted ones waiting in the bin don't count) */
  products: number;
  /** room for pictures and videos, in MB */
  pictureMb: number;
  /** campaign emails in a calendar month, Jordan time; 0: no campaigns */
  campaignEmails: number;
  /** automatic reminders for one abandoned cart, 0 to 3; 0: none */
  cartReminders: number;
  /** how many months back the reports go, this month included; 0: all of them */
  reportMonths: number;
};
export type PlanNumber = keyof PlanNumbers;

/** What Diwan saves (platform setting "plans") */
export type PlansSetting = {
  plans: Record<PlanId, PlanNumbers>;
  /** the features and limits of a store nobody has given a plan (the free start) */
  fallback: PlanId;
  /** the first plan that has each feature (the plans above it have it too) */
  features: Record<FixedFeature, PlanId>;
  /** how many of its first orders are free before it is asked to choose a plan */
  freeOrders: number;
  /** the days it then has to choose one, before new customer orders pause */
  chooseDays: number;
  /** from how many days before the last paid day he is told every day to renew */
  warnDays: number;
};

export const PLANS_DEFAULT: PlansSetting = {
  plans: {
    basic: { price: 9.99, products: 100, pictureMb: 250, campaignEmails: 0, cartReminders: 0, reportMonths: 3 },
    growth: { price: 19.99, products: 1_000, pictureMb: 1_000, campaignEmails: 5_000, cartReminders: 1, reportMonths: 0 },
    pro: { price: 39.99, products: 2_000, pictureMb: 3_000, campaignEmails: 40_000, cartReminders: 3, reportMonths: 0 },
  },
  /* the free start has Start's features and limits (owner, 22 Dec 2026) */
  fallback: "basic",
  features: {
    ownDomain: "growth",
    instagram: "growth",
    backInStock: "growth",
    nextOrder: "growth",
    backgroundVideo: "growth",
    reportProfit: "growth",
    busiestTimes: "growth",
    reportFiles: "growth",
    claudeConnect: "growth",
    googleAnalytics: "growth",
    metaPixel: "growth",
    priority: "pro",
  },
  freeOrders: 5,
  chooseDays: 3,
  warnDays: 3,
};

/** The most free orders Diwan can set (at least 1) */
const FREE_ORDERS_MAX = 1_000;
/** The most days to choose a plan Diwan can set (at least 1) */
const CHOOSE_DAYS_MAX = 365;
/** The most warning days Diwan can set */
const WARN_DAYS_MAX = 30;

/** The most Diwan can set for each number */
export const PLAN_NUMBER_MAX: PlanNumbers = { price: 1_000, products: 20_000, pictureMb: 20_000, campaignEmails: 1_000_000, cartReminders: 3, reportMonths: 120 };

/** What a plan has or doesn't have */
export const PLAN_FEATURES = [
  "campaigns",
  "cartReminders",
  "ownDomain",
  "instagram",
  "backInStock",
  "nextOrder",
  "backgroundVideo",
  "reportHistory",
  "reportProfit",
  "busiestTimes",
  "reportFiles",
  "claudeConnect",
  "googleAnalytics",
  "metaPixel",
  "priority",
] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];

/** The features a plan has or not by itself; the others follow from its numbers (allows) */
export type FixedFeature = Exclude<PlanFeature, "campaigns" | "cartReminders" | "reportHistory">;
export const FIXED_FEATURES = PLAN_FEATURES.filter((f): f is FixedFeature => f !== "campaigns" && f !== "cartReminders" && f !== "reportHistory");

const rank = (p: PlanId) => PLAN_IDS.indexOf(p);

/** The room for pictures of a plan, in bytes (as components/mediaRules.ts counts: 1 MB is a million) */
export const pictureBytes = (s: PlansSetting, plan: PlanId): number => s.plans[plan].pictureMb * 1_000_000;

/** Whether a plan has a feature */
export function allows(s: PlansSetting, plan: PlanId, feature: PlanFeature): boolean {
  switch (feature) {
    case "campaigns":
      return s.plans[plan].campaignEmails > 0;
    case "cartReminders":
      return s.plans[plan].cartReminders > 0;
    case "reportHistory":
      return s.plans[plan].reportMonths === 0;
    default:
      return rank(plan) >= rank(s.features[feature]);
  }
}

/** The lowest plan that has a feature, or null when none has it (Diwan set its number to 0 everywhere) */
export const planWith = (s: PlansSetting, feature: PlanFeature): PlanId | null => PLAN_IDS.find((p) => allows(s, p, feature)) ?? null;

/** The lowest plan above `plan` with more of a number, or null: what to ask for when he reached it */
export const planWithMore = (s: PlansSetting, plan: PlanId, key: "products" | "pictureMb" | "campaignEmails" | "cartReminders"): PlanId | null =>
  PLAN_IDS.find((p) => rank(p) > rank(plan) && s.plans[p][key] > s.plans[plan][key]) ?? null;

/** A store's plan as saved (dates "2026-12-31", Jordan days; plan null: nobody gave it one) */
export type StorePlanRow = {
  plan: PlanId | null;
  since: string | null;
  paidUntil: string | null;
  /** when its last free order came (ISO), and how many free orders there were then; null: not yet */
  freeUsedAt?: string | null;
  freeUsedOf?: number | null;
  /** its days to choose a plan go on until then at least (ISO): days staff gave it (server/extraDays.ts) */
  freeUntil?: string | null;
  /** the transfer staff have not answered was sent by the last paid day, so it keeps the store open (server/planEnd.ts
      sentInTimeSql). Whether one waits at all, whenever it was sent, is MerchantPlan `checking`. */
  sentInTime?: boolean;
  /** published, and not closed by its merchant: customers can open it, unless its plan ended */
  live?: boolean;
  /** another plan he paid for, which starts when this one ends (shops.next_plan, server/nextPlan.ts) */
  next?: { plan: PlanId; months: number } | null;
  /** the day of the month it is paid to (planDayOf) */
  planDay?: number | null;
};

/** The plan a store has: the one given, else the free start's */
export const planIn = (s: PlansSetting, row: Pick<StorePlanRow, "plan">): PlanId => row.plan ?? s.fallback;

/** Whether the store is closed to its customers because its plan ended: "paid until" is the last day paid for, so from the
    day after it. A transfer he sent by that day keeps it open until staff answer; one sent later doesn't open it. A plan
    with no date never ends. The same rule in SQL: server/planEnd.ts planClosedSql. */
export const planClosed = (row: StorePlanRow, today: string): boolean =>
  row.plan !== null && row.paidUntil !== null && today > row.paidUntil && !row.sentInTime && !row.next;

const dayAt = (d: string) => Date.parse(`${d}T00:00:00Z`);
const daysBetween = (from: string, to: string) => Math.round((dayAt(to) - dayAt(from)) / 86_400_000);
export const addDays = (d: string, n: number) => new Date(dayAt(d) + n * 86_400_000).toISOString().slice(0, 10);

/** Where a store stands near and past the last paid day of its plan */
export type Renewal = {
  /** "ending": its last paid day is near, or today; "held": it passed, and the store stays open while staff check the
      transfer he sent before it did; "closed": it passed and the store is closed until a payment is recorded */
  state: "ending" | "held" | "closed";
  /** whole days until the last paid day (0: today is the last one; below 0: days since) */
  left: number;
  /** the first day the store is closed ("2027-01-19"): the one after its last paid day */
  closesOn: string;
};

/** Null while there is nothing to say: no plan, no paid-until date, more than `warnDays` days left, or his next plan is paid */
export function renewalOf(s: PlansSetting, row: StorePlanRow, today: string): Renewal | null {
  if (row.plan === null || row.paidUntil === null || row.next) return null;
  const left = daysBetween(today, row.paidUntil);
  if (left > s.warnDays) return null;
  return { state: left >= 0 ? "ending" : planClosed(row, today) ? "closed" : "held", left, closesOn: addDays(row.paidUntil, 1) };
}

/** What he is told today, as a key that changes when there is something new to say, or null when there is nothing: every
    day of the last ones, and that the store closed. Never to renew while his transfer is being checked (`checking`). */
export function renewalStep(r: Renewal, checking: boolean): string | null {
  if (r.state === "closed") return checking ? "closed checking" : "closed";
  return r.state === "ending" && !checking ? `ending ${r.left}` : null;
}

/** The free start of a store nobody gave a plan */
export type FreeStart = {
  /** how many of its free orders it used (never more than there are) */
  used: number;
  total: number;
  /** all of them are used */
  done: boolean;
  /** when its days to choose a plan end (ISO); null until the last free order is recorded */
  endsAt: string | null;
  /** they ended: new customer orders are paused until it has a plan */
  paused: boolean;
};

/** Where a store is on its free start, or null for a store with a plan. The day its last free order came is saved once
    (`freeUsedAt`), so an order cancelled or deleted later moves nothing. It counts while Diwan's number of free orders is
    not above the one it was saved for (`freeUsedOf`): a higher number gives the store the extra orders, then new days.
    Days staff gave this store (`freeUntil`) hold whatever Diwan's number of days becomes. */
export function freeStart(s: PlansSetting, row: StorePlanRow, orders: number, now: number): FreeStart | null {
  if (row.plan !== null) return null;
  const at = row.freeUsedAt && (row.freeUsedOf ?? 0) >= s.freeOrders ? new Date(row.freeUsedAt).getTime() : null;
  const ends = at === null ? null : Math.max(at + s.chooseDays * 86_400_000, row.freeUntil ? new Date(row.freeUntil).getTime() : 0);
  const done = at !== null || orders >= s.freeOrders;
  return { used: done ? s.freeOrders : orders, total: s.freeOrders, done, endsAt: ends === null ? null : new Date(ends).toISOString(), paused: ends !== null && now >= ends };
}

/** The free days staff can give a store on its page in Diwan («أيام إضافية»; server/extraDays.ts works out the date): the
    ready numbers, and the most at once */
export const EXTRA_DAYS = [7, 14, 30] as const;
export const EXTRA_DAYS_MAX = 90;
/** Why a store can't be given days: its plan has no last day, or its days to choose a plan have not started (it still has
    free orders). Null: it can. */
export const noExtraDays = (p: { given: boolean; paidUntil: string | null; freeEndsAt: string | null }): "no-date" | "not-started" | null =>
  p.given ? (p.paidUntil ? null : "no-date") : p.freeEndsAt ? null : "not-started";

/** Where a store stands, for Diwan's lists: on the free start: free orders left, its days to choose a plan running, or its
    new orders paused after them; or its plan: ending soon, or ended ("closed": the store is closed for it) */
export const PLAN_STATES = ["free", "choosing", "paused", ...PLAN_IDS, "ending", "closed"] as const;
export type PlanState = (typeof PLAN_STATES)[number];
export const planStateOf = (plan: PlanId | null, free: FreeStart | null, renewal: Renewal | null): Exclude<PlanState, "ending"> =>
  renewal?.state === "closed" ? "closed" : free?.paused ? "paused" : (plan ?? (free?.done ? "choosing" : "free"));

/** The day of the month a plan is paid to (shops.plan_day), kept through shorter months, so paying month by month ends on
    the same day as paying all at once. It counts only while the saved date still agrees with it; else (none saved, an
    older row) it is the date's own day, or today's when the months start from today. */
export function planDayOf(paidUntil: string | null, today: string, planDay: number | null): number {
  const from = paidUntil !== null && paidUntil >= today ? paidUntil : today;
  const [y, m, d] = from.split("-").map(Number);
  const agrees = from === paidUntil && planDay !== null && planDay > d && planDay <= 31 && d === new Date(Date.UTC(y, m, 0)).getUTCDate();
  return agrees ? planDay : d;
}

/** `months` more on a "paid until" date: from that date, or from `today` when there is none or it has passed. The day of
    the month is `planDay` (planDayOf), or the month's last day when it has no such day: 31 January, 28 February, 31 March. */
export function extendPaidUntil(paidUntil: string | null, months: number, today: string, planDay: number | null = null): string {
  const from = paidUntil !== null && paidUntil >= today ? paidUntil : today;
  const [y, m] = from.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  const day = Math.min(planDayOf(paidUntil, today, planDay), last.getUTCDate());
  return `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** A plan he paid for that waits for the one he is on to end: its first and last days */
export type NextPlan = { plan: PlanId; from: string; until: string };
/** The same from the store's saved row; null: none waits */
export const nextPlanOf = (row: Pick<StorePlanRow, "paidUntil" | "next" | "planDay">): NextPlan | null =>
  row.next && row.paidUntil ? { plan: row.next.plan, from: addDays(row.paidUntil, 1), until: extendPaidUntil(row.paidUntil, row.next.months, row.paidUntil, row.planDay ?? null) } : null;

/** The first Jordan month ("2026-10") the reports of a plan go back to, or null for all of them */
export function reportsFrom(months: number, today: string): string | null {
  if (months <= 0) return null;
  const [y, m] = today.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - months, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/* ---------- checking what Diwan saves ---------- */


/** Diwan's plans, checked: every number whole and within PLAN_NUMBER_MAX (a price has up to 3 decimals), at least one
    product, and no plan with less than the one below it. null when it can't be used; never rounded. What was saved when
    Diwan still chose what happens after the last paid day (`overdue`, `graceDays`, before 29 Dec 2026) is left out,
    whatever it says: the one rule counts for every store at once (planClosed). */
export function cleanPlans(v: unknown): PlansSetting | null {
  if (!isObj(v) || !isObj(v.plans) || !isPlanId(v.fallback)) return null;
  const plans = {} as Record<PlanId, PlanNumbers>;
  for (const id of PLAN_IDS) {
    const p = v.plans[id];
    if (!isObj(p)) return null;
    const out = {} as PlanNumbers;
    for (const k of Object.keys(PLAN_NUMBER_MAX) as PlanNumber[]) {
      const n = p[k];
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > PLAN_NUMBER_MAX[k]) return null;
      if (k === "price" ? Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6 : !Number.isInteger(n)) return null;
      out[k] = n;
    }
    if (out.products < 1 || out.pictureMb < 1 || out.price <= 0) return null;
    plans[id] = out;
  }
  for (const [low, high] of [["basic", "growth"], ["growth", "pro"]] as const) {
    for (const k of ["price", "products", "pictureMb", "campaignEmails", "cartReminders"] as const) if (plans[high][k] < plans[low][k]) return null;
    const months = (id: PlanId) => plans[id].reportMonths || Infinity;
    if (months(high) < months(low)) return null;
  }
  const free = v.freeOrders;
  if (typeof free !== "number" || !Number.isInteger(free) || free < 1 || free > FREE_ORDERS_MAX) return null;
  const days = v.chooseDays;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > CHOOSE_DAYS_MAX) return null;
  /* saved before it existed: the default */
  const { warnDays = PLANS_DEFAULT.warnDays } = v;
  if (typeof warnDays !== "number" || !Number.isInteger(warnDays) || warnDays < 1 || warnDays > WARN_DAYS_MAX) return null;
  if (!isObj(v.features)) return null;
  const features = {} as Record<FixedFeature, PlanId>;
  for (const f of FIXED_FEATURES) {
    /* saved before «بسطة في Claude» (27 Dec 2026), Meta Pixel (28 Dec) or Google Analytics (29 Dec) existed: its default, so the rest of what staff set is kept */
    const from = (f === "claudeConnect" || f === "metaPixel" || f === "googleAnalytics") && v.features[f] === undefined ? PLANS_DEFAULT.features[f] : v.features[f];
    if (!isPlanId(from)) return null;
    features[f] = from;
  }
  return { plans, features, fallback: v.fallback, freeOrders: free, chooseDays: days, warnDays };
}

/** The plans as they are kept in the database: with the two old choices too. The version of the site before 29 Dec 2026
    can't read them without the first, and would go back to the default prices: for the minutes both run during an update,
    or if that one is put back. With these it also stops a store's orders right after its last paid day. */
export const plansToKeep = (v: PlansSetting) => ({ ...v, overdue: "pause", graceDays: 0 });

/** What the merchant's pages (GET /api/plan) and Diwan's page of a store show of its plan (server/plans.ts planForMerchant) */
export type MerchantPlan = {
  plan: PlanId;
  /** the free start, null once he has a plan */
  free: FreeStart | null;
  price: number;
  /** the cheapest plan's price, for the free start's words */
  fromPrice: number;
  since: string | null;
  paidUntil: string | null;
  /** another plan he paid for, which starts when this one ends */
  next: NextPlan | null;
  /** his plan ends soon, or ended (renewalOf) */
  renewal: Renewal | null;
  /** a transfer of his for a plan waits for staff (server/planTransfers.ts transferWaitsSql): he is told it is being
      checked, never to pay */
  checking: boolean;
  /** the last transfer he sent for a plan was refused, and nothing was paid since: he is never told that he didn't pay */
  refused: boolean;
  /** published and not closed by him (StorePlanRow live), so "your store stays open" is only said of an open one */
  live: boolean;
  limits: PlanNumbers;
  pictureBytes: number;
  /** the first month his reports go back to ("2026-10"), null: all */
  reportsFrom: string | null;
  features: Record<PlanFeature, boolean>;
  /** the lowest plan that has each feature, and the lowest one with more of each number */
  from: Record<PlanFeature, PlanId | null>;
  more: Record<"products" | "pictureMb" | "campaignEmails" | "cartReminders", PlanId | null>;
  used: { products: number; pictureBytes: number; campaignEmails: number };
};

/** All of it from the plans, the store's own row, its orders and what it used (the server's, and the tour's sample) */
export function merchantPlan(s: PlansSetting, row: StorePlanRow, today: string, orders: number, used: MerchantPlan["used"], now = Date.now(), checking = false, refused = false): MerchantPlan {
  const plan = planIn(s, row);
  const renewal = renewalOf(s, row, today);
  const more = (key: keyof MerchantPlan["more"]) => planWithMore(s, plan, key);
  const each = <T>(f: (x: PlanFeature) => T) => Object.fromEntries(PLAN_FEATURES.map((x) => [x, f(x)])) as Record<PlanFeature, T>;
  return {
    plan,
    free: freeStart(s, row, orders, now),
    price: s.plans[plan].price,
    fromPrice: s.plans.basic.price,
    since: row.since,
    paidUntil: row.paidUntil,
    next: nextPlanOf(row),
    renewal,
    /* (kept open for his transfer: it waits, even when it was answered between the two reads) */
    checking: checking || renewal?.state === "held",
    refused,
    live: row.live === true,
    limits: s.plans[plan],
    pictureBytes: pictureBytes(s, plan),
    reportsFrom: reportsFrom(s.plans[plan].reportMonths, today),
    features: each((f) => allows(s, plan, f)),
    from: each((f) => planWith(s, f)),
    more: {
      products: more("products"),
      pictureMb: more("pictureMb"),
      campaignEmails: more("campaignEmails"),
      cartReminders: more("cartReminders"),
    },
    used,
  };
}

/* ---------- words ---------- */

/** The plans' names (owner, 1 Jan 2027). The top plan's name was the middle one's before: «النمو» / "Growth" is "pro" here. */
export const PLAN_NAMES: Record<PlanId, Record<Lang, string>> = {
  basic: { en: "Start", ar: "البداية" },
  growth: { en: "Launch", ar: "الانطلاقة" },
  pro: { en: "Growth", ar: "النمو" },
};
/** Each feature as the pages name it */
export const FEATURE_NAMES: Record<PlanFeature, Record<Lang, string>> = {
  campaigns: { en: "Campaigns", ar: "الحملات التسويقية" },
  cartReminders: { en: "Automatic cart reminders", ar: "التذكيرات التلقائية للسلات" },
  ownDomain: { en: "Your own domain", ar: "النطاق الخاص" },
  instagram: { en: "Instagram import", ar: "الاستيراد من إنستغرام" },
  backInStock: { en: "Back-in-stock emails", ar: "رسائل توفّر المنتج" },
  nextOrder: { en: "The next-order code", ar: "كود الطلب القادم" },
  backgroundVideo: { en: "The background video", ar: "فيديو الخلفية" },
  reportHistory: { en: "Older reports", ar: "التقارير الأقدم" },
  reportProfit: { en: "Costs and profit", ar: "التكاليف والربح" },
  busiestTimes: { en: "Your busiest times", ar: "أكثر الأوقات ازدحامًا" },
  reportFiles: { en: "Report files", ar: "ملفات التقارير" },
  claudeConnect: { en: "Bastah in Claude, ChatGPT and Perplexity", ar: "بسطة في Claude وChatGPT وPerplexity" },
  googleAnalytics: { en: "Google Analytics", ar: "Google Analytics" },
  metaPixel: { en: "Meta Pixel", ar: "بكسل ميتا" },
  priority: { en: "Priority support", ar: "أولوية الدعم" },
};

/** The plan inside a sentence: "the Launch plan" / «باقة الانطلاقة» */
export const planPhrase = (plan: PlanId, lang: Lang): string => (lang === "ar" ? `باقة ${PLAN_NAMES[plan].ar}` : `the ${PLAN_NAMES[plan].en} plan`);

/** The plans that have a feature, for the website's sentences, after "on" / «في»: "the Launch and Growth plans" /
    «باقتَي الانطلاقة والنمو», "the Growth plan" / «باقة النمو», "every plan" / «كل الباقات» */
export function plansWithText(feature: PlanFeature, lang: Lang, s: PlansSetting = PLANS_DEFAULT): string {
  const names = PLAN_IDS.filter((p) => allows(s, p, feature)).map((p) => PLAN_NAMES[p][lang]);
  if (names.length === PLAN_IDS.length) return lang === "ar" ? "كل الباقات" : "every plan";
  if (names.length === 1) return lang === "ar" ? `باقة ${names[0]}` : `the ${names[0]} plan`;
  return lang === "ar" ? `باقتَي ${names.join(" و")}` : `the ${names.join(" and ")} plans`;
}
