import { arCount, countNum } from "@/components/arCount";
import { WAYS_TO_DELIVER, WAYS_TO_PAY_NOW } from "./facts";
import { AFTER_FREE_Q } from "./freeOrders";
import { PLAN_NAMES, planPhrase, planWith, type PlanFeature, type PlanId, type PlansSetting } from "@/components/plans";
import { PLAN_END_Q, PLAN_PAY_Q } from "./questions";
import { bi, type Bi } from "./words";

/* The words of the pricing page (/pricing, components/site/pricing.tsx), in both languages.

   Which lines each card holds is the split the owner approved (22 Dec 2026), shortened to five a card (Launch has three
   more: Claude, owner, 27 Dec 2026, with ChatGPT and Perplexity since 1 Jan 2027, Meta Pixel, 28 Dec, and Google Analytics, 29 Dec). The plans' names, prices, numbers
   and features are never written here: they come from components/plans.ts, as Diwan has them now (server/websitePlans.ts).
   The table under the cards: planCompare.ts. */

export const PRICING_META = {
  title: bi("Pricing", "الأسعار"),
  description: bi(
    "Bastah's plans for online stores in Jordan, compared side by side: a fixed monthly subscription and no commission on your sales.",
    "باقات بسطة للمتاجر الإلكترونية في الأردن ومقارنة بينها: اشتراك شهري ثابت، بدون عمولة على مبيعاتك.",
  ),
};

const choose = (plan: PlanId) => bi(`Choose ${planPhrase(plan, "en")}`, `اختر ${planPhrase(plan, "ar")}`);

export const PRICING_WORDS = {
  title: [bi("Choose the plan", "اختر الباقة"), bi("that fits your store.", "التي تناسب متجرك.")],
  lead: bi("One fixed monthly price, with no surprises.", "اشتراك شهري ثابت، بدون مفاجآت."),
  start: bi("Start free. Your first 5 orders are free.", "ابدأ مجانًا، وأول 5 طلبات مجانية."),
  currency: bi("JOD", "د.أ"),
  per: bi("/ month", "/ شهريًا"),
  /* a plan's free first orders (Diwan's number: freeOrders.ts), on the green sheet behind its card, and the word before the price that
     comes after them. "طلبات" is right for 3 to 10 */
  free: bi("First 5 orders free", "أول 5 طلبات مجانًا"),
  then: bi("then", "ثم"),
  popular: bi("Most popular", "الأكثر اختيارًا"),
  /* a signed-in merchant's buttons: the first plan is a choice for him, not a start, and the plan he is on says so. Always
     "the Start plan", as "Choose Start" reads oddly */
  goFirst: choose("basic"),
  current: bi("Your current plan", "باقتك الحالية"),
  zero: { title: bi("No commission on your sales", "بدون عمولة على مبيعاتك"), text: bi("Everything you sell is yours, whatever your plan.", "كل ما تبيعه لك، مهما كانت باقتك.") },
};

export type PlanIcon = "store" | "box" | "cash" | "truck" | "tag" | "mail" | "cart" | "chart" | "globe" | "headset" | "setup" | "file" | "spark" | "target" | "trend";
/** A line of a card. `feature`: the plans' feature it is about, so it is only on the card of the first plan that has it, as
    Diwan has them now. `soon`: not ready in the app yet; the card adds (soon) / (قريبًا), the table under the cards says the same. */
type PlanPoint = { icon: PlanIcon; text: (s: PlansSetting) => Bi; feature?: PlanFeature; soon?: true };
export type Plan = { id: PlanId; blurb: Bi; go: Bi; listTitle: Bi; points: PlanPoint[]; main?: boolean; free?: boolean };

/* said on a card and in the table (planCompare.ts) */
export const TWO_LANGUAGES = bi("Your store in Arabic and English", "متجرك بالعربية والإنجليزية");
export const PAYS = WAYS_TO_PAY_NOW;
export const SHIPS = bi("Bastah Ship or your own courier", "شحن بسطة أو شركة التوصيل الخاصة بك");
export const COUPONS = bi("Coupons and free delivery offers", "كوبونات وعروض توصيل مجاني");

const upTo = (plan: PlanId) => (s: PlansSetting) => {
  const n = s.plans[plan].products;
  return bi(`Up to ${countNum(n)} ${n === 1 ? "product" : "products"}`, `حتى ${arCount(n, { one: "منتج واحد", two: "منتجين", few: "منتجات", many: "منتجًا" })}`);
};
const emails = (plan: PlanId) => (s: PlansSetting) => {
  const n = s.plans[plan].campaignEmails;
  return bi(`${countNum(n)} campaign ${n === 1 ? "email" : "emails"} a month`, `${arCount(n, { one: "رسالة حملات واحدة", two: "رسالتا حملات", few: "رسائل حملات", many: "رسالة حملات" })} شهريًا`);
};
const after = (plan: PlanId) => bi(`Everything in ${PLAN_NAMES[plan].en}, plus:`, `كل ما في ${PLAN_NAMES[plan].ar}، بالإضافة إلى:`);

export const PLANS: Plan[] = [
  {
    id: "basic",
    free: true,
    blurb: bi("Try 5 orders for free, then subscribe.", "جرّب 5 طلبات مجانًا، ثم اشترك."),
    go: bi("Start free", "ابدأ مجانًا"),
    listTitle: bi(`${PLAN_NAMES.basic.en} includes:`, `تشمل ${PLAN_NAMES.basic.ar}:`),
    points: [
      { icon: "store", text: () => TWO_LANGUAGES },
      { icon: "box", text: upTo("basic") },
      { icon: "cash", text: () => PAYS },
      { icon: "truck", text: () => WAYS_TO_DELIVER },
      { icon: "tag", text: () => COUPONS },
    ],
  },
  {
    id: "growth",
    main: true,
    blurb: bi("For a store that sells every day and wants more customers.", "لمتجر يبيع كل يوم ويريد عملاء أكثر."),
    go: choose("growth"),
    listTitle: after("basic"),
    points: [
      { icon: "box", text: upTo("growth") },
      { icon: "mail", text: emails("growth"), feature: "campaigns" },
      { icon: "cart", text: () => bi("Automatic cart reminders", "تذكير تلقائي بالسلات المتروكة"), feature: "cartReminders" },
      { icon: "chart", text: () => bi("Full reports, profit and files", "تقارير كاملة مع الأرباح والملفات"), feature: "reportFiles" },
      { icon: "spark", text: () => bi("Ask Claude, ChatGPT or Perplexity about your store", "اسأل Claude أو ChatGPT أو Perplexity عن متجرك"), feature: "claudeConnect" },
      { icon: "trend", text: () => bi("Google Analytics for your store", "Google Analytics لمتجرك"), feature: "googleAnalytics" },
      { icon: "target", text: () => bi("Meta Pixel for your ads", "بكسل ميتا لإعلاناتك"), feature: "metaPixel" },
      { icon: "globe", text: () => bi("Your own domain", "نطاقك الخاص"), feature: "ownDomain", soon: true },
    ],
  },
  {
    id: "pro",
    blurb: bi("For a busy store that wants Bastah's team close by.", "لمتجر نشيط يريد فريق بسطة إلى جانبه."),
    go: choose("pro"),
    listTitle: after("growth"),
    points: [
      { icon: "box", text: upTo("pro") },
      { icon: "mail", text: emails("pro") },
      { icon: "headset", text: () => bi("Priority support", "أولوية في الدعم"), feature: "priority" },
      { icon: "setup", text: () => bi("We set up your store with you", "نجهّز متجرك معك"), soon: true },
      { icon: "file", text: () => bi("A monthly review of your sales", "مراجعة شهرية لمبيعاتك"), soon: true },
    ],
  },
];

/** A card's lines as they are written, for the plans as Diwan has them now */
export const pointsOf = (p: Plan, s: PlansSetting): { icon: PlanIcon; text: Bi }[] =>
  p.points
    .filter((x) => (!x.feature || planWith(s, x.feature) === p.id) && (x.icon !== "mail" || s.plans[p.id].campaignEmails > 0))
    .map((x) => {
      const text = x.text(s);
      return { icon: x.icon, text: x.soon ? bi(`${text.en} (soon)`, `${text.ar} (قريبًا)`) : text };
    });

/** The plans' cards with everything filled in, as Diwan has it now: for the search data (components/jsonLd.tsx), public/llms.txt
    (planFacts.ts) and the article on what a store costs (blogPlans.ts) */
export type PlanCard = { id: PlanId; name: Bi; price: number; points: { icon: PlanIcon; text: Bi }[] };
export const planCards = (s: PlansSetting): PlanCard[] => PLANS.map((p) => ({ id: p.id, name: PLAN_NAMES[p.id], price: s.plans[p.id].price, points: pointsOf(p, s) }));

export const PRICING_FAQ: { q: Bi; a: Bi }[] = [
  {
    q: bi("Do you take a commission on my sales?", "هل تأخذون عمولة على مبيعاتي؟"),
    a: bi("No. You pay your plan's fixed price, whatever you sell.", "لا. تدفع سعر باقتك الثابت مهما بلغت مبيعاتك."),
  },
  AFTER_FREE_Q,
  PLAN_PAY_Q,
  PLAN_END_Q,
  {
    q: bi("Can I change my plan later?", "هل يمكنني تغيير الباقة لاحقًا؟"),
    a: bi(
      "Yes, to a bigger or a smaller plan. You keep the plan you paid for until its last paid day, and the new one starts the day after.",
      "نعم، إلى باقة أكبر أو أصغر. تبقى على الباقة التي دفعتها حتى آخر يوم مدفوع فيها، وتبدأ الباقة الجديدة في اليوم التالي.",
    ),
  },
  {
    q: bi("Are the themes included?", "هل الثيمات مشمولة؟"),
    a: bi("Every plan has free themes. Some themes in the theme store are paid, once.", "في كل باقة ثيمات مجانية. وبعض الثيمات في متجر الثيمات مدفوعة، تدفع ثمنها مرة واحدة."),
  },
];
