/* Bastah's own public website pages beside the landing page (/ and /en): every address the site's menus, footer,
   sitemap (server/sitemaps.ts) and llms.txt lead to. Each page has an Arabic address and an English twin under /en
   (/solutions/payments and /en/solutions/payments), like the landing page, so search engines see each language at an
   address of its own. A new page is added here (and its folders in app/ and app/en/); its first part ("solutions",
   "industries"...) must be in components/safe.ts (PAGES_ADDED_LATER and APP_PAGES) so no store can take that name. */

type Bi = { en: string; ar: string };
const bi = (en: string, ar: string): Bi => ({ en, ar });

/** The page about Bastah in Claude, ChatGPT and Perplexity (Claude alone at first, and its address stayed), shown as new in the header (Nav.tsx) */
export const CLAUDE_PAGE = "/solutions/claude";

export type SitePage = { path: string; title: Bi };

export const INDUSTRY_SLUGS = ["fashion", "perfumes", "jewelry", "beauty", "electronics", "home", "digital-products"] as const;
export type IndustrySlug = (typeof INDUSTRY_SLUGS)[number];

const INDUSTRY_TITLES: Record<IndustrySlug, Bi> = {
  fashion: bi("Fashion", "الأزياء"),
  perfumes: bi("Perfumes", "العطور"),
  jewelry: bi("Jewelry", "المجوهرات"),
  beauty: bi("Beauty", "العناية والتجميل"),
  electronics: bi("Electronics", "الإلكترونيات"),
  home: bi("Home", "المنزل"),
  "digital-products": bi("Digital products", "المنتجات الرقمية"),
};

/* the blog's posts, in the order they are listed when published on one day (their words: blogContent.ts) */
export const BLOG_SLUGS = ["online-store-cost-jordan", "busy-season-checklist", "instagram-to-online-store", "cliq-or-cash-on-delivery"] as const;
export type BlogSlug = (typeof BLOG_SLUGS)[number];

const BLOG_TITLES: Record<BlogSlug, Bi> = {
  "online-store-cost-jordan": bi("How much does an online store cost in Jordan?", "كم تكلفة المتجر الإلكتروني في الأردن؟"),
  "busy-season-checklist": bi("Get your online store ready for busy seasons in Jordan", "جهّز متجرك الإلكتروني للمواسم في الأردن"),
  "instagram-to-online-store": bi("From Instagram to your own online store", "من إنستغرام إلى متجرك الإلكتروني"),
  "cliq-or-cash-on-delivery": bi("CliQ or cash on delivery?", "كليك أم الدفع عند الاستلام؟"),
};

export const SITE_PAGES: SitePage[] = [
  { path: "/solutions", title: bi("Solutions", "الحلول") },
  { path: "/solutions/payments", title: bi("Payments", "المدفوعات") },
  { path: "/solutions/shipping", title: bi("Shipping", "الشحن") },
  { path: "/solutions/store-design", title: bi("Store design", "تصميم المتجر") },
  { path: "/solutions/marketing", title: bi("Marketing", "التسويق") },
  { path: CLAUDE_PAGE, title: bi("Bastah in AI apps", "بسطة في مساعدك الذكي") },
  { path: "/solutions/themes", title: bi("Themes", "الثيمات") },
  { path: "/industries", title: bi("Industries", "القطاعات") },
  ...INDUSTRY_SLUGS.map((s) => ({ path: `/industries/${s}`, title: INDUSTRY_TITLES[s] })),
  { path: "/pricing", title: bi("Pricing", "الأسعار") },
  { path: "/blog", title: bi("Blog", "المدونة") },
  ...BLOG_SLUGS.map((s) => ({ path: `/blog/${s}`, title: BLOG_TITLES[s] })),
  { path: "/faq", title: bi("FAQ", "الأسئلة الشائعة") },
  { path: "/about", title: bi("About", "من نحن") },
  { path: "/contact", title: bi("Contact", "تواصل معنا") },
];

const PATHS = new Set(SITE_PAGES.map((p) => p.path));
export const industryTitle = (s: IndustrySlug) => INDUSTRY_TITLES[s];
export const blogTitle = (s: BlogSlug) => BLOG_TITLES[s];

/** "/solutions/payments" → "/en/solutions/payments"; "/" → "/en" */
export const enPath = (path: string) => (path === "/" ? "/en" : `/en${path}`);

/** A page of the website (the landing page or one above), by its Arabic address, with or without "/en" in front.
    Gives its Arabic address, or null for any other page. */
export function sitePageOf(pathname: string): string | null {
  const p = pathname.replace(/(.)\/+$/, "$1");
  const ar = p === "/en" ? "/" : p.startsWith("/en/") ? p.slice(3) : p;
  return ar === "/" || PATHS.has(ar) ? ar : null;
}

/* Bastah's other public pages with an address per language, the English one under /en like the website's: signing up and in
   (app/(signin)), the privacy policy and the terms (components/LegalPage.tsx), the usage policy (components/UsagePolicy.tsx), and the example store address, where a visitor
   checks a store name (components/YourStore.tsx). Their old English address, ?lang=en, is sent
   on to it for good (middleware.ts). A page added here needs its page under en/, its address in the sitemaps
   (server/sitemaps.ts) and pageLanguages in its metadata. */
export const TWIN_PAGES = ["/signup", "/privacy", "/terms", "/usage-policy", "/your-store"];
const TWINS = new Set(TWIN_PAGES);

/** One of TWIN_PAGES, in either language: gives its Arabic address, or null for any other page */
export function twinPageOf(pathname: string): string | null {
  const p = pathname.replace(/(.)\/+$/, "$1");
  const ar = p.startsWith("/en/") ? p.slice(3) : p;
  return TWINS.has(ar) ? ar : null;
}

/** The same page in the other language: /x ↔ /en/x, or null when the page has no twin */
export function twinPath(pathname: string, to: "ar" | "en"): string | null {
  const ar = sitePageOf(pathname) ?? twinPageOf(pathname);
  if (!ar) return null;
  return to === "en" ? enPath(ar) : ar;
}

/* Bastah's own app past the sign-up, as the website leads into it: one address for both languages, so it opened in Arabic
   from an English page for a visitor whose saved choice is Arabic (language check, 1 Jan 2027) */
const APP_PATHS = new Set(["/demo", "/dashboard", "/settings", "/settings/plan", "/store"]);

const asked = (href: string): string => {
  const [, path, query = "", hash = ""] = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(href) ?? [href, href];
  return /[?&]lang=/.test(query) ? href : `${path}?lang=en${query.length > 1 ? `&${query.slice(1)}` : ""}${hash}`;
};

/** A link from the website into the app (sign-up, log-in, the demo, a theme's demo store, the dashboard) in the language on
    screen: "/signup?tab=login" → "/en/signup?tab=login", "/demo" → "/demo?lang=en" in English. Any other link is given back
    as it is. Every link of siteContent.ts gets it there (localize); one written in a component goes through this or inLang. */
export function appInLang(href: string, lang: "ar" | "en"): string {
  if (lang !== "en") return href;
  const path = href.split(/[?#]/)[0];
  return path === "/signup" ? enPath(href) : APP_PATHS.has(path) ? asked(href) : href;
}

/** The address of a page in the language on screen ("/solutions/payments" on an English page → "/en/solutions/payments";
    "/privacy" → "/en/privacy"; the app's: appInLang). Other links (a store, "#faq") are given back as they are. */
export function inLang(href: string, lang: "ar" | "en"): string {
  if (lang !== "en") return href;
  const path = href.split(/[?#]/)[0];
  return path === "/" || PATHS.has(path) || TWINS.has(path) ? enPath(path) + href.slice(path.length) : appInLang(href, lang);
}

/** Search engines' language twins for a page's metadata (alternates.languages) */
export const pageLanguages = (path: string) => ({ ar: path, en: enPath(path), "x-default": path });
