import { arCount, countNum } from "@/components/arCount";
import { allows, FEATURE_NAMES, FIXED_FEATURES, isPlanId, PLAN_IDS, type FixedFeature, type PlanId, type PlanNumber, type PlansSetting } from "@/components/plans";
import { PAYS, PLANS, SHIPS, COUPONS, TWO_LANGUAGES } from "./pricingContent";
import { bi, type Bi } from "./words";

/* «قارن بين الباقات» / "Compare the plans": the table under the cards of the pricing page (planTable.tsx draws it).

   Owner's rule (1 Jan 2027): it always says what the plans really have. So nothing here says which plan has what: a number
   or a feature comes from the plans' own data, as Diwan has it now (PlansSetting), and every number and every feature of a
   plan must be here. One without its line is a type error, which stops the build: give it its group, or say in `leftOut`
   why the website doesn't show it yet. What every plan has is in EVERY: only what works today. */

const GROUPS = {
  store: bi("Your store", "المتجر"),
  products: bi("Products", "المنتجات"),
  orders: bi("Orders and delivery", "الطلبات والتوصيل"),
  payments: bi("Payments", "الدفع"),
  marketing: bi("Marketing", "التسويق"),
  reports: bi("Reports", "التقارير"),
  connections: bi("Connected apps", "ربط التطبيقات"),
  support: bi("Support", "الدعم"),
};
type GroupId = keyof typeof GROUPS;

const same = (s: string) => bi(s, s);
/** Room for pictures, from MB: "250 MB", "1 GB" (kept left to right, so an Arabic line never shows "GB 1") */
const room = (mb: number) => same(`\u2066${mb >= 1000 ? `${countNum(Math.round(mb / 100) / 10)} GB` : `${countNum(mb)} MB`}\u2069`);

/** What a cell says: a tick or none, or words */
type Cell = boolean | Bi;

/* The numbers of a plan. The price isn't a row: it is at the head of each plan's column. */
const NUMBERS: Record<Exclude<PlanNumber, "price">, { group: GroupId; name: Bi; cell: (n: number) => Cell }> = {
  products: { group: "products", name: bi("Number of products", "عدد المنتجات"), cell: (n) => same(countNum(n)) },
  pictureMb: { group: "products", name: bi("Room for pictures and videos", "مساحة الصور والفيديو"), cell: room },
  campaignEmails: { group: "marketing", name: bi("Campaign emails a month", "رسائل الحملات شهريًا"), cell: (n) => n > 0 && same(countNum(n)) },
  cartReminders: { group: "marketing", name: bi("Automatic reminders for each abandoned cart", "التذكيرات التلقائية لكل سلة متروكة"), cell: (n) => n > 0 && same(countNum(n)) },
  reportMonths: {
    group: "reports",
    name: bi("How far back reports go", "المدة التي تغطيها التقارير"),
    cell: (n) => (n > 0 ? bi(n === 1 ? "1 month" : `${countNum(n)} months`, arCount(n, { one: "شهر واحد", two: "شهران", few: "أشهر", many: "شهرًا" })) : bi("All months", "كل الأشهر")),
  },
};

/* The features a plan has or not, named as everywhere else (FEATURE_NAMES). Campaigns, cart reminders and older reports
   are the numbers above. */
const FEATURES: Record<FixedFeature, { group: GroupId } | { leftOut: string }> = {
  ownDomain: { group: "store" },
  instagram: { leftOut: "Meta hasn't approved the app yet, so most merchants can't connect (docs/ON-LAUNCH.md, Instagram import)" },
  backInStock: { group: "products" },
  nextOrder: { group: "marketing" },
  backgroundVideo: { group: "store" },
  reportProfit: { group: "reports" },
  busiestTimes: { group: "reports" },
  reportFiles: { group: "reports" },
  claudeConnect: { group: "connections" },
  googleAnalytics: { group: "connections" },
  metaPixel: { group: "connections" },
  priority: { group: "support" },
};
/* (one with no line, which the types refuse, is in no group: the test then says which) */
const placeOf = (f: FixedFeature): { group?: GroupId; leftOut?: string } => FEATURES[f] ?? {};

/* What every plan has */
const EVERY: Record<GroupId, Bi[]> = {
  store: [
    TWO_LANGUAGES,
    bi("Free ready-made themes", "ثيمات جاهزة مجانية"),
    bi("Store designer, with no coding", "مصمم المتجر دون برمجة"),
    bi("Your own link on bastah.co", "رابط خاص بمتجرك على bastah.co"),
  ],
  products: [bi("Sizes, colours and stock", "المقاسات والألوان والمخزون")],
  orders: [
    bi("Orders with no limit", "طلبات بلا حد"),
    bi("Customers order without signing up", "يطلب العملاء دون تسجيل"),
    bi("Orders you add yourself", "طلبات تضيفها بنفسك"),
    SHIPS,
    bi("Pickup from your store", "الاستلام من متجرك"),
    bi("Return requests", "طلبات الإرجاع"),
    bi("Invoices to print", "فواتير للطباعة"),
  ],
  payments: [PAYS, bi("No commission on your sales", "بدون عمولة على مبيعاتك")],
  marketing: [COUPONS, bi("Abandoned carts list", "قائمة السلات المتروكة"), bi("Results of each campaign link", "نتائج كل رابط حملة")],
  reports: [bi("Sales, product and customer reports", "تقارير المبيعات والمنتجات والعملاء")],
  connections: [],
  support: [bi("Support tickets", "تذاكر الدعم")],
};

/** `of`: the number or the feature it shows, null for what every plan has or what only a card promises. `soon`: not
    ready yet, so the plans that will have it say «قريبًا» in place of a tick */
export type CompareRow = { of: PlanNumber | FixedFeature | null; name: Bi; soon: boolean; cells: Record<PlanId, Cell> };
export type CompareGroup = { id: GroupId; title: Bi; rows: CompareRow[] };

const points = PLANS.flatMap((p) => p.points.map((x) => ({ ...x, plan: p.id })));
const each = (f: (p: PlanId) => Cell) => Object.fromEntries(PLAN_IDS.map((p) => [p, f(p)])) as Record<PlanId, Cell>;

/** The table's groups and rows for the plans as Diwan has them now: in each group its numbers, what every plan has, then
    its features */
export function compareGroups(s: PlansSetting): CompareGroup[] {
  return (Object.keys(GROUPS) as GroupId[]).map((id) => ({
    id,
    title: GROUPS[id],
    rows: [
      ...(Object.keys(NUMBERS) as (keyof typeof NUMBERS)[])
        .filter((k) => NUMBERS[k].group === id)
        .map((k) => ({ of: k, name: NUMBERS[k].name, soon: false, cells: each((p) => NUMBERS[k].cell(s.plans[p][k])) })),
      ...EVERY[id].map((name) => ({ of: null, name, soon: false, cells: each(() => true) })),
      ...FIXED_FEATURES.filter((f) => placeOf(f).group === id).map((f) => ({ of: f, name: FEATURE_NAMES[f], soon: points.some((x) => x.feature === f && x.soon), cells: each((p) => allows(s, p, f)) })),
      /* what the cards promise for later that is no feature of the plans yet: all of it is help from Bastah's team */
      ...(id === "support" ? points.filter((x) => x.soon && !x.feature) : []).map((x) => ({
        of: null,
        name: x.text(s),
        soon: true,
        cells: each((p) => isPlanId(x.plan) && PLAN_IDS.indexOf(p) >= PLAN_IDS.indexOf(x.plan)),
      })),
    ],
  }));
}

/** The features the table leaves out for now, and why */
export const LEFT_OUT = FIXED_FEATURES.filter((f) => placeOf(f).leftOut);

export const COMPARE_WORDS = {
  title: bi("Compare the plans", "قارن بين الباقات"),
  lead: bi("Everything in each plan, side by side.", "كل ما في كل باقة، جنبًا إلى جنب."),
  feature: bi("Feature", "الميزة"),
  yes: bi("Included", "متوفرة"),
  no: bi("Not included", "غير متوفرة"),
  soon: bi("Soon", "قريبًا"),
};
