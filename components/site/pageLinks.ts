import { BLOG_SLUGS, CLAUDE_PAGE, INDUSTRY_SLUGS } from "./sitePages";
import { bi, type Bi } from "./words";

/* The links from one public page to others, one short line near the end of its content (parts.tsx PageLinks), before the
   last banner (owner, 1 Jan 2027). Addresses are the Arabic ones; the page on screen gives each in its own language
   (sitePages.ts inLang). Never a second link to a place the page's content leads to already: so the Claude page has none
   here (its "See the plans" button goes to Pricing). */

export type PageLink = { label: Bi; href: string };

const PRICES: PageLink = { label: bi("See the plan prices", "شاهد أسعار الباقات"), href: "/pricing" };
const PAY: PageLink = { label: bi("Ways your customers can pay", "طرق الدفع لعملائك"), href: "/solutions/payments" };
const DELIVERY: PageLink = { label: bi("How delivery works", "كيف يعمل التوصيل؟"), href: "/solutions/shipping" };

const ALL: Record<string, PageLink[]> = {
  "/solutions/payments": [PRICES, DELIVERY, { label: bi("CliQ or cash on delivery?", "كليك أم الدفع عند الاستلام؟"), href: "/blog/cliq-or-cash-on-delivery" }],
  "/solutions/shipping": [PAY, PRICES],
  "/solutions/marketing": [
    { label: bi("Marketing features in each plan", "ميزات التسويق في كل باقة"), href: "/pricing" },
    { label: bi("Get your store ready for busy seasons", "جهّز متجرك للمواسم"), href: "/blog/busy-season-checklist" },
  ],
  "/solutions/store-design": [
    { label: bi("Browse ready themes", "تصفّح الثيمات الجاهزة"), href: "/solutions/themes" },
    { label: bi("Stores for your industry", "متاجر حسب مجالك"), href: "/industries" },
    { label: bi("Try your store name", "جرّب اسم متجرك"), href: "/your-store" },
  ],
  "/solutions/themes": [
    { label: bi("Find a theme for your industry", "اختر ثيمًا يناسب مجالك"), href: "/industries" },
    { label: bi("Design your store without code", "صمّم متجرك بدون برمجة"), href: "/solutions/store-design" },
  ],
  [CLAUDE_PAGE]: [],
  "/pricing": [
    { label: bi("From Instagram to your own store", "من إنستغرام إلى متجرك"), href: "/blog/instagram-to-online-store" },
    { label: bi("What does an online store cost?", "كم تكلفة المتجر الإلكتروني؟"), href: "/blog/online-store-cost-jordan" },
  ],
  ...Object.fromEntries(INDUSTRY_SLUGS.map((s) => [`/industries/${s}`, [PRICES, PAY, DELIVERY]])),
};

/* an article not published yet is not linked */
const posts: readonly string[] = BLOG_SLUGS;
const live = (href: string) => !href.startsWith("/blog/") || posts.includes(href.slice("/blog/".length));

/** The links at the end of a page (its Arabic address) */
export const pageLinks = (path: string): PageLink[] => (ALL[path] ?? []).filter((l) => live(l.href));
