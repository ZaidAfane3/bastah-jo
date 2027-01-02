import { sentence, WAYS_TO_DELIVER, WAYS_TO_PAY } from "./facts";
import { bi, type Bi } from "./words";
import { industryTitle, type IndustrySlug } from "./sitePages";
import { countNum } from "@/components/arCount";
import { allows, PLAN_IDS, PLAN_NAMES, PLANS_DEFAULT, type PlanFeature } from "@/components/plans";

/* The words of the industries pages (/industries and /industries/<slug>, components/site/industries.tsx), in both
   languages. Plain data, so the pages' server files read the titles and descriptions for their metadata.
   The words are the mock-up's (Dukkan-Dashboard-Redesign/industries*.html), word for word (owner, 7 Dec 2026); the own points
   and the question of jewelry, beauty, electronics, home and digital products are the owner's (1 Jan 2027). Only what the
   app really does: no reviews on a product page, no sizes outside clothing and shoes, no file sent by itself. */

/** The order the industries are shown in (the landing page's order, components/siteContent.ts industries) */
export const INDUSTRY_ORDER: IndustrySlug[] = ["fashion", "perfumes", "jewelry", "digital-products", "electronics", "beauty", "home"];

/** A picture beside an industry's list: a screenshot of the app drawn in its sizes (components/Sections.tsx Shot), or a
    picture of its own (`src` + "-<width>.webp" for each width, or `src` as it is when `widths` is empty) */
export type IndustryPicture =
  | { shot: "dash-products" | "dash-orders" | "dash-dashboard"; alt: Bi }
  | { src: Bi; widths: number[]; width: number; height: number; alt: Bi };

export type Industry = {
  /** its name on the cards, the breadcrumbs and the small label */
  name: Bi;
  /** one line: the card on /industries and the page's big title */
  blurb: Bi;
  lead: Bi;
  /** over the themes made for it (themesContent.ts INDUSTRY_THEMES) */
  themesTitle: Bi;
  listTitle: Bi;
  /** its own points first, then what every store gets (COMMON) */
  points: Bi[];
  /** what its merchants ask, under the points */
  question?: { q: Bi; a: Bi };
  picture: IndustryPicture;
};

/* What every store gets, whatever it sells */
const PAY = sentence(WAYS_TO_PAY);
const SHIP = sentence(WAYS_TO_DELIVER);
const DESIGN = bi("Click any element in your store and edit it live.", "اضغط على أي عنصر في متجرك وعدّله مباشرة.");
const MARKETING = bi("Coupons, offers and abandoned cart recovery.", "كوبونات وعروض واسترجاع السلات المتروكة.");
const COMMON = [PAY, SHIP, DESIGN, MARKETING];

/* The plans' names and numbers come from components/plans.ts, never typed here: a renamed plan can't make a line false */
const PLANS = PLANS_DEFAULT;
/** The plans that have a feature, as a line's note: "Growth and Pro plans" / «باقتي النمو والاحترافية» */
function plansNote(feature: PlanFeature): Bi {
  const ids = PLAN_IDS.filter((p) => allows(PLANS, p, feature));
  const en = ids.map((p) => PLAN_NAMES[p].en).join(" and ");
  const ar = ids.map((p) => PLAN_NAMES[p].ar).join(" و");
  return ids.length > 1 ? bi(`${en} plans`, `باقتي ${ar}`) : bi(`${en} plan`, `باقة ${ar}`);
}
const BACK_IN_STOCK = plansNote("backInStock");
/** How many products a plan holds: "1,000" */
const room = (p: "growth" | "pro") => countNum(PLANS.plans[p].products);

const products = (alt: Bi): IndustryPicture => ({ shot: "dash-products", alt });

export const INDUSTRIES: Record<IndustrySlug, Industry> = {
  fashion: {
    name: bi("Fashion", "أزياء"),
    blurb: bi("A clothing store that looks like you.", "متجر ملابس يشبه ذوقك."),
    lead: bi(
      "Hoodies, tees, caps or anything you can wear. Your store comes alive with bold colors, quick category buttons and a product page with sizes and colors.",
      "هوديز وتيشيرتات وكابات وكل ما يُلبس. يصير متجرك مليان حياة بألوان جريئة، وأزرار تصنيفات سريعة، وصفحة منتج فيها مقاسات وألوان.",
    ),
    themesTitle: bi("Themes for fashion stores", "ثيمات لمتاجر الأزياء"),
    listTitle: bi("Everything a fashion store needs.", "كل ما يحتاجه متجر أزياء."),
    points: [
      bi("Colorful quick buttons for Men, Women and more.", "أزرار ملوّنة سريعة لرجالي ونسائي وغيرها."),
      bi("Product pages with sizes and colors for each piece.", "صفحات منتجات بمقاسات وألوان لكل قطعة."),
      bi("A page for every category, ready to fill.", "صفحة جاهزة لكل تصنيف وتنتظر منتجاتك."),
      ...COMMON,
    ],
    picture: {
      src: bi("/landing/themes/lamma-store-en", "/landing/themes/lamma-store-ar"),
      widths: [800, 1200, 1600, 2360],
      width: 2360,
      height: 1622,
      alt: bi("The Lamma theme for clothing stores", "ثيم لَمّة لمتاجر الملابس"),
    },
  },
  perfumes: {
    name: bi("Perfumes", "العطور"),
    blurb: bi("Smart tools for selling your perfumes.", "حلول ذكية لبيع عطورك."),
    lead: bi(
      "Whether you sell fine fragrances, oud or gift sets, your store shows every scent with elegance and takes orders without any technical fuss.",
      "سواء كنت تبيع عطورًا فاخرة أو دهن عود أو أطقم هدايا، يعرض متجرك كل عطر بأناقة ويستقبل الطلبات بدون أي تعقيدات تقنية.",
    ),
    themesTitle: bi("Themes for perfume stores", "ثيمات لمتاجر العطور"),
    listTitle: bi("Everything a perfume store needs.", "كل ما يحتاجه متجر العطور."),
    points: [
      bi("Show each perfume's notes and size on its card.", "اعرض نوتات كل عطر وحجمه على بطاقته."),
      bi("A ready luxury design for your collections and banners.", "تصميم فاخر جاهز لمجموعاتك وبنراتك."),
      bi("Choose which part of each bottle's picture shows.", "اختر الجزء الظاهر من صورة كل زجاجة."),
      ...COMMON,
    ],
    picture: {
      src: bi("/landing/pages/industries/perfume-designer", "/landing/pages/industries/perfume-designer"),
      widths: [800, 1600],
      width: 2880,
      height: 1800,
      alt: bi("A perfume store in the Bastah store designer", "متجر عطور في مصمّم متجر بسطة"),
    },
  },
  jewelry: {
    name: bi("Jewelry", "المجوهرات"),
    blurb: bi("Premium presentation with secure checkout.", "عرض فاخر مع دفع آمن."),
    lead: bi("A store worthy of your pieces, with payment methods your customers trust.", "متجر يليق بقطعك، مع طرق دفع يثق بها عملاؤك."),
    themesTitle: bi("Themes for jewelry stores", "ثيمات لمتاجر المجوهرات"),
    listTitle: bi("Everything a jewelry store needs.", "كل ما يحتاجه متجر المجوهرات."),
    points: [
      bi("Large photos that show the details of each piece.", "صور كبيرة تُظهر تفاصيل كل قطعة."),
      bi("A clear return policy customers can read before they buy.", "سياسة إرجاع واضحة يقرؤها العميل قبل أن يشتري."),
      ...COMMON,
    ],
    question: {
      q: bi("Can I change my prices when the gold price changes?", "هل أستطيع تغيير السعر عندما يتغير سعر الذهب؟"),
      a: bi(
        "Yes, edit a price from your dashboard at any time. Prices don't follow the gold price automatically.",
        "نعم، تعدّل السعر من لوحة التحكم في أي وقت. لا يتغير السعر تلقائيًا مع سعر الذهب.",
      ),
    },
    picture: {
      src: bi("/landing/pages/industries/jawhar-store-en", "/landing/pages/industries/jawhar-store-ar"),
      widths: [800, 1600],
      width: 2360,
      height: 1622,
      alt: bi("The Jawhar theme for jewelry stores", "ثيم جوهر لمتاجر المجوهرات"),
    },
  },
  "digital-products": {
    name: bi("Digital products", "المنتجات الرقمية"),
    blurb: bi("Downloads, courses and licenses, with no shipping.", "ملفات ودورات وتراخيص، بدون شحن."),
    lead: bi("Sell your downloads, courses and licenses from your own store.", "بِع ملفاتك ودوراتك وتراخيصك من متجرك."),
    themesTitle: bi("Themes for digital products", "ثيمات لمتاجر المنتجات الرقمية"),
    listTitle: bi("Everything a digital products store needs.", "كل ما يحتاجه متجر المنتجات الرقمية."),
    points: [
      bi("Sell files, courses and digital cards.", "بِع الملفات والدورات والبطاقات الرقمية."),
      bi("A clear description of what the customer gets before paying.", "وصف واضح لما يحصل عليه العميل قبل أن يدفع."),
      bi("Discount coupons when you launch a new product.", "كوبونات خصم عند إطلاق منتج جديد."),
      ...COMMON,
    ],
    question: {
      q: bi("How does the customer receive the product?", "كيف يستلم العميل المنتج؟"),
      a: bi(
        "You send it yourself. The order reaches your dashboard with the customer's mobile number and email, and you send them the file, link or code. Bastah doesn't send it automatically.",
        "ترسله أنت. يصل الطلب إلى لوحة التحكم ومعه رقم هاتف العميل وبريده الإلكتروني، فترسل له الملف أو الرابط أو الرمز. لا ترسله بسطة تلقائيًا.",
      ),
    },
    picture: { shot: "dash-dashboard", alt: bi("The Bastah dashboard", "لوحة تحكم بسطة") },
  },
  electronics: {
    name: bi("Electronics", "الإلكترونيات"),
    blurb: bi("Warranty and fast fulfilment.", "ضمان وتجهيز سريع للطلبات."),
    lead: bi(
      "A store for devices and accessories, with orders organised from the first click to delivery.",
      "متجر للأجهزة والإكسسوارات بطلبات مرتبة من أول نقرة حتى التسليم.",
    ),
    themesTitle: bi("Themes for electronics stores", "ثيمات لمتاجر الإلكترونيات"),
    listTitle: bi("Everything an electronics store needs.", "كل ما يحتاجه متجر الإلكترونيات."),
    points: [
      bi("A separate code for each model and color.", "رمز خاص لكل موديل ولون."),
      bi("An alert when stock is running low.", "تنبيه عندما يقترب المخزون من النفاد."),
      bi("Categories and brands that make products easy to find.", "تصنيفات وعلامات تجارية تسهّل الوصول إلى المنتج."),
      ...COMMON,
    ],
    question: {
      q: bi("How do I explain the warranty?", "كيف أوضّح الكفالة للعميل؟"),
      a: bi(
        "Write its length and terms in the product description, or on a page of its own in your store.",
        "اكتب مدتها وشروطها في وصف المنتج، أو في صفحة خاصة في متجرك.",
      ),
    },
    picture: { shot: "dash-orders", alt: bi("Order management in Bastah", "إدارة الطلبات في بسطة") },
  },
  beauty: {
    name: bi("Beauty", "العناية والتجميل"),
    blurb: bi("Care and makeup products, with shades to choose from.", "منتجات عناية وتجميل بدرجات ألوان يختار منها العميل."),
    lead: bi("A store for care and beauty products that makes buying again easy.", "متجر لمنتجات العناية والتجميل يجعل الشراء المتكرر سهلًا."),
    themesTitle: bi("Themes for beauty stores", "ثيمات لمتاجر العناية والتجميل"),
    listTitle: bi("Everything a beauty store needs.", "كل ما يحتاجه متجر العناية والتجميل."),
    points: [
      bi(`An email to the customer when a product is back in stock (${BACK_IN_STOCK.en}).`, `رسالة للعميل عندما يتوفر المنتج من جديد (في ${BACK_IN_STOCK.ar}).`),
      ...COMMON,
    ],
    question: {
      q: bi("Where do I write the ingredients and how to use a product?", "أين أكتب المكونات وطريقة الاستخدام؟"),
      a: bi(
        "In the product description, so customers read it before they order.",
        "في وصف المنتج، فيقرؤها العميل قبل أن يطلب.",
      ),
    },
    picture: products(bi("Product management in Bastah", "إدارة المنتجات في بسطة")),
  },
  home: {
    name: bi("Home", "مستلزمات المنزل"),
    blurb: bi("Large catalogs with flexible shipping.", "كتالوجات كبيرة مع خيارات شحن مرنة."),
    lead: bi("A store for home goods with room for all your products.", "متجر لمستلزمات المنزل يتّسع لكل منتجاتك."),
    themesTitle: bi("Themes for home goods stores", "ثيمات لمتاجر مستلزمات المنزل"),
    listTitle: bi("Everything a home goods store needs.", "كل ما يحتاجه متجر مستلزمات المنزل."),
    points: [
      bi("A category for each room: kitchen, living room and bedroom.", "تصنيف لكل غرفة: المطبخ والصالة وغرفة النوم."),
      bi("Wide photos that show the product in its place.", "صور واسعة تُظهر المنتج في مكانه."),
      bi(`Room for many products: up to ${room("growth")} on ${PLAN_NAMES.growth.en} and ${room("pro")} on ${PLAN_NAMES.pro.en}.`, `مساحة لمنتجات كثيرة: حتى ${room("growth")} في باقة ${PLAN_NAMES.growth.ar} و${room("pro")} في ${PLAN_NAMES.pro.ar}.`),
      ...COMMON,
    ],
    question: {
      q: bi("How do I deliver large items?", "كيف أوصل القطع الكبيرة؟"),
      a: bi(
        "Add the courier you already work with, once Bastah approves proof of your agreement, or let the customer pick the item up from you.",
        "يمكنك إضافة شركة التوصيل التي تعمل معها بعد موافقة بسطة على إثبات الاتفاق، أو أن يستلم العميل القطعة منك.",
      ),
    },
    picture: products(bi("Product management in Bastah", "إدارة المنتجات في بسطة")),
  },
};

/** The words of /industries itself */
export const INDUSTRIES_PAGE = {
  title: bi("Industries", "القطاعات"),
  description: bi("One store, with tools that fit what you sell.", "متجر واحد، بأدوات تناسب ما تبيعه."),
  headline: { before: bi("Launch in", "انطلق بتجارتك مهما كان"), highlight: bi("any", "قطاعك"), after: bi("industry.", ".") },
};

/** The words an industry's page shares with the others */
export const INDUSTRY_PAGE = {
  listEyebrow: bi("What you get", "ما تحصل عليه"),
  others: bi("Other industries", "قطاعات أخرى"),
};

/** An industry page's metadata: its title in the site's list of pages (sitePages.ts) and its first paragraph */
export const industryMeta = (slug: IndustrySlug) => ({ title: industryTitle(slug), description: INDUSTRIES[slug].lead });
