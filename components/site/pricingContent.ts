import { arCount, countNum } from "@/components/arCount";
import type { PlanId, PlansSetting } from "@/components/plans";
import { AFTER_FREE_Q } from "./freeOrders";
import { WAYS_TO_DELIVER, WAYS_TO_PAY } from "./facts";
import { PLAN_END_Q, PLAN_PAY_Q } from "./questions";
import { bi, type Bi } from "./words";

/* The words of the pricing page (/pricing, components/site/pricing.tsx), in both languages.

   The prices, and how many products and campaign emails a plan holds, are never typed here: planCards() takes them from Diwan
   (server/websitePlans.ts; owner, 2 Jan 2027), the ones merchants are charged. Which lines each card holds are the split the owner approved (22 Dec 2026), shortened to five lines a
   card (Growth has three more: Claude, owner, 27 Dec 2026, Meta Pixel, 28 Dec, and Google Analytics, 29 Dec). (Soon) / (قريبًا): not ready in the app yet. */

export const PRICING_META = {
  title: bi("Pricing", "الأسعار"),
  description: bi(
    "Bastah's plans for online stores in Jordan: a fixed monthly subscription and no commission on your sales.",
    "باقات بسطة للمتاجر الإلكترونية في الأردن: اشتراك شهري ثابت، بدون عمولة على مبيعاتك.",
  ),
};

export const PRICING_WORDS = {
  title: [bi("Choose the plan", "اختر الباقة"), bi("that fits your store.", "التي تناسب متجرك.")],
  lead: bi("One fixed monthly price, with no surprises.", "اشتراك شهري ثابت، بدون مفاجآت."),
  start: bi("Start free. Your first 5 orders are free.", "ابدأ مجانًا، وأول 5 طلبات مجانية."),
  currency: bi("JOD", "د.أ"),
  per: bi("/ month", "/ شهريًا"),
  /* a plan's free first orders (Plan.free; Diwan's number: freeOrders.ts), on the green sheet behind its card, and the word before the price that
     comes after them */
  free: bi("First 5 orders free", "أول 5 طلبات مجانًا"),
  then: bi("then", "ثم"),
  popular: bi("Most popular", "الأكثر اختيارًا"),
  /* a signed-in merchant's buttons: Basic is a choice for him, not a start, and the plan he is on says so */
  goBasic: bi("Choose Basic", "اختر الأساسية"),
  current: bi("Your current plan", "باقتك الحالية"),
  /* after a point that waits for its switch in Diwan (Plan points `waits`), until it is on */
  zero: { title: bi("No commission on your sales", "بدون عمولة على مبيعاتك"), text: bi("Everything you sell is yours, whatever your plan.", "كل ما تبيعه لك، مهما كانت باقتك.") },
};

export type PlanIcon = "store" | "box" | "cash" | "truck" | "tag" | "mail" | "cart" | "chart" | "globe" | "headset" | "setup" | "file" | "spark" | "target" | "trend";
export type Plan = { id: PlanId; name: Bi; price: number; blurb: Bi; go: Bi; listTitle: Bi; points: { icon: PlanIcon; text: Bi }[]; main?: boolean; free?: true };

const products = (n: number) => bi(`Up to ${countNum(n)} ${n === 1 ? "product" : "products"}`, `حتى ${arCount(n, { one: "منتج واحد", two: "منتجين", few: "منتجات", many: "منتجًا" })}`);
const emails = (n: number) =>
  bi(`${countNum(n)} campaign ${n === 1 ? "email" : "emails"} a month`, `${arCount(n, { one: "رسالة حملات واحدة", two: "رسالتا حملات", few: "رسائل حملات", many: "رسالة حملات" })} شهريًا`);

/** The plans' cards, with the prices and limits of `s`: Diwan's, as the server read them */
export const planCards = ({ plans: now }: PlansSetting): Plan[] => [
  {
    id: "basic",
    name: bi("Basic", "الأساسية"),
    price: now.basic.price,
    free: true,
    blurb: bi("Try 5 orders for free, then subscribe.", "جرّب 5 طلبات مجانًا، ثم اشترك."),
    go: bi("Start free", "ابدأ مجانًا"),
    listTitle: bi("Basic includes:", "تشمل الأساسية:"),
    points: [
      { icon: "store", text: bi("Your store in Arabic and English", "متجرك بالعربية والإنجليزية") },
      { icon: "box", text: products(now.basic.products) },
      { icon: "cash", text: WAYS_TO_PAY },
      { icon: "truck", text: WAYS_TO_DELIVER },
      { icon: "tag", text: bi("Coupons and free delivery offers", "كوبونات وعروض توصيل مجاني") },
    ],
  },
  {
    id: "growth",
    name: bi("Growth", "النمو"),
    price: now.growth.price,
    main: true,
    blurb: bi("For a store that sells every day and wants more customers.", "لمتجر يبيع كل يوم ويريد عملاء أكثر."),
    go: bi("Choose Growth", "اختر النمو"),
    listTitle: bi("Everything in Basic, plus:", "كل ما في الأساسية، بالإضافة إلى:"),
    points: [
      { icon: "box", text: products(now.growth.products) },
      ...(now.growth.campaignEmails ? [{ icon: "mail" as const, text: emails(now.growth.campaignEmails) }] : []),
      { icon: "cart", text: bi("Automatic cart reminders", "تذكير تلقائي بالسلات المتروكة") },
      { icon: "chart", text: bi("Full reports, profit and files", "تقارير كاملة مع الأرباح والملفات") },
      { icon: "spark", text: bi("Ask Claude about your store", "اسأل Claude عن متجرك") },
      { icon: "trend", text: bi("Google Analytics for your store", "Google Analytics لمتجرك") },
      { icon: "target", text: bi("Meta Pixel for your ads", "بكسل ميتا لإعلاناتك") },
      { icon: "globe", text: bi("Your own domain (soon)", "نطاقك الخاص (قريبًا)") },
    ],
  },
  {
    id: "pro",
    name: bi("Pro", "الاحترافية"),
    price: now.pro.price,
    blurb: bi("For a busy store that wants Bastah's team close by.", "لمتجر نشيط يريد فريق بسطة إلى جانبه."),
    go: bi("Choose Pro", "اختر الاحترافية"),
    listTitle: bi("Everything in Growth, plus:", "كل ما في النمو، بالإضافة إلى:"),
    points: [
      { icon: "box", text: products(now.pro.products) },
      ...(now.pro.campaignEmails ? [{ icon: "mail" as const, text: emails(now.pro.campaignEmails) }] : []),
      { icon: "headset", text: bi("Priority support", "أولوية في الدعم") },
      { icon: "setup", text: bi("We set up your store with you (soon)", "نجهّز متجرك معك (قريبًا)") },
      { icon: "file", text: bi("A monthly review of your sales (soon)", "مراجعة شهرية لمبيعاتك (قريبًا)") },
    ],
  },
];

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
