import { isUnlimited, money, salePrice, sellableStock } from "./safeOrder";
import { SITE_DEFAULTS } from "./siteContent";
import { SITE_HOST } from "./siteAddress";
import { blogShare, type BlogPost } from "./site/blogContent";
import { enPath } from "./site/sitePages";
import { planCards, PRICING_WORDS } from "./site/pricingContent";
import { plansSaid, plansText, type PlansSaid } from "./site/freeOrders";
import { PLANS_DEFAULT, type PlansSetting } from "./plans";
import { keptMoney } from "./moneyText";
import { fromJordanBox } from "./jordanTime";

/* Structured data (schema.org JSON-LD) that search engines and AI tools read from a page's server HTML:
   - the landing page: Bastah as an Organization, the app as a SoftwareApplication, and the FAQ section as an FAQPage
     (in the page's language: Arabic at /, English at /en, so the words match what a crawler sees);
   - /faq and /pricing: the questions on the page, as an FAQPage, in the page's language; on /pricing the app and its plans too;
   - a store's product address (/<link>?p=<id>): the Product, its Offer (the price a customer pays now, in JOD, and
     whether it can be bought) and a BreadcrumbList (store > category > product);
   - a store's category address (/<link>?category=<name>): a BreadcrumbList (store > category).
   - a post of the website's blog (/blog/<slug>): the BlogPosting, with the day its words were last changed;
   - every page of the website with a path at its top (Home / Industries / Perfumes): a BreadcrumbList, made where the path
     is drawn (components/site/parts.tsx PageHero), so the two are one.
   No React hooks and no browser APIs: drawn by server components (app/page.tsx, app/[slug]/page.tsx). Addresses are
   absolute, on the site's address (components/siteAddress.ts). Bastah's plans and their prices are on the landing page and /pricing (appLd). */

const SITE_URL = `https://${SITE_HOST}`;

type Json = Record<string, unknown>;

export { JsonLd } from "./JsonLdScript";

/** Bastah, its app and its FAQ, for the landing page. `email` and `whatsapp` (the chat's address): support's, as staff set them in Diwan. `lang`: the
    language of the address it is on (/ or /en), the FAQ's questions and answers are given in it */
export function homeJsonLd(email: string, lang: "ar" | "en" = "ar", plans: PlansSetting = PLANS_DEFAULT, whatsapp = ""): Json {
  const s = SITE_DEFAULTS;
  const org = `${SITE_URL}/#organization`;
  const sameAs = s.social.map((x) => x.href).filter((h) => /^https?:\/\//.test(h));
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": org,
        name: "Bastah",
        alternateName: "بسطة",
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/icon.svg`,
        ...(email ? { email } : {}),
        /* an address of a chat, not a telephone: the number takes messages only */
        ...(whatsapp ? { contactPoint: { "@type": "ContactPoint", contactType: "customer support", url: whatsapp, availableLanguage: ["ar", "en"] } } : {}),
        address: { "@type": "PostalAddress", addressLocality: "Amman", addressCountry: "JO" },
        ...(s.legal.number
          ? { identifier: { "@type": "PropertyValue", propertyID: "Jordan commercial registration number", value: s.legal.number } }
          : {}),
        ...(sameAs.length ? { sameAs } : {}),
      },
      appLd(lang, plans, { "@id": org }),
      ...(s.faq.items.length ? [faqLd(s.faq.items, "/", lang, plansSaid(plans))] : []),
    ],
  };
}

/* Bastah's app with its three monthly plans. Their names and prices are the Pricing page's own (pricingContent.ts
   planCards: Diwan's prices), never typed here. No ratings: there are none to show.
   That the price is monthly is said in words, the page's own: Google's test calls a `priceSpecification` here invalid (2 Jan 2027). */
const appLd = (lang: "ar" | "en", plans: PlansSetting, publisher: Json): Json => ({
  "@type": "SoftwareApplication",
  "@id": `${SITE_URL}/#app`,
  name: "Bastah",
  alternateName: "بسطة",
  url: `${SITE_URL}/`,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  inLanguage: ["ar", "en"],
  description: SITE_DEFAULTS.seo.description.en,
  publisher,
  offers: planCards(plans).map((p) => ({
    "@type": "Offer",
    name: p.name[lang],
    price: p.price,
    priceCurrency: "JOD",
    url: `${SITE_URL}${lang === "en" ? enPath("/pricing") : "/pricing"}`,
    description: PRICING_WORDS.lead[lang],
  })),
});
const orgLd = (lang: "ar" | "en"): Json => ({ "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: lang === "ar" ? "بسطة" : "Bastah", url: `${SITE_URL}/`, logo: `${SITE_URL}/icon.svg` });

/** Bastah's app and its plans, for the pricing page */
export const appJsonLd = (lang: "ar" | "en", plans: PlansSetting): Json => ({ "@context": "https://schema.org", ...appLd(lang, plans, orgLd(lang)) });

type Questions = { q: Record<"ar" | "en", string>; a: Record<"ar" | "en", string> }[];
const faqLd = (items: Questions, path: string, lang: "ar" | "en", said: PlansSaid): Json => ({
  "@type": "FAQPage",
  "@id": `${SITE_URL}${lang === "en" ? enPath(path) : path}#faq`,
  inLanguage: lang,
  mainEntity: items.map((x) => ({
    "@type": "Question",
    name: plansText(x.q[lang], said),
    acceptedAnswer: { "@type": "Answer", text: plansText(x.a[lang], said) },
  })),
});

/** The questions a page of the website shows (/faq and /pricing), word for word. `said`: what they say of the plans, Diwan's */
export const faqJsonLd = (items: Questions, path: string, lang: "ar" | "en", said: PlansSaid): Json => ({ "@context": "https://schema.org", ...faqLd(items, path, lang, said) });

/* A day as Google wants it, with a time and a time zone: noon in Jordan, so it is the same day wherever it is read */
const noonOf = (day: string) => fromJordanBox(`${day}T12:00`) ?? day;

/** A post of the website's blog, in the language of the address it is on */
export function blogPostJsonLd(post: BlogPost, lang: "ar" | "en"): Json {
  const path = `/blog/${post.slug}`;
  const url = `${SITE_URL}${lang === "en" ? enPath(path) : path}`;
  const org = orgLd(lang);
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#post`,
    headline: post.title[lang],
    description: post.summary[lang],
    image: abs(blogShare(post.slug)),
    datePublished: noonOf(post.date),
    dateModified: noonOf(post.updated ?? post.date),
    inLanguage: lang,
    mainEntityOfPage: url,
    author: org,
    publisher: org,
  };
}

const abs = (src: string) => (/^https?:\/\//.test(src) ? src : `${SITE_URL}${src.startsWith("/") ? "" : "/"}${src}`);

/* a category's own address in the store (StorefrontTheme: ?category=<name>; an old ?q=<name> search still works) */
const categoryUrl = (storeUrl: string, category: string) => `${storeUrl}?category=${encodeURIComponent(category)}`;

/* `host`: the merchant's own domain, when it works */
type LdStore = { slug: string; name: string; host?: string | null };
const homeOf = (s: LdStore) => (s.host ? `https://${s.host}/` : `${SITE_URL}/${encodeURIComponent(s.slug)}`);

/** A category of an open store, as its own address shows it: where it sits in the store */
export function categoryJsonLd(store: LdStore, category: string): Json {
  const storeUrl = homeOf(store);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: store.name || store.slug, item: storeUrl },
      { "@type": "ListItem", position: 2, name: category, item: categoryUrl(storeUrl, category) },
    ],
  };
}

/** One product of an open store, as its own address shows it (null when it has no name or no real price). `category`: its
    main category's name as the page shows it, "" for none */
export function productJsonLd(store: LdStore, p: Record<string, unknown>, category: string): Json | null {
  const name = typeof p.name === "string" ? p.name.trim() : "";
  const price = money(p.price);
  if (!name || price === null || price <= 0) return null;
  const pays = salePrice(price, p.sale) ?? price;
  const storeUrl = homeOf(store);
  const url = `${storeUrl}?p=${encodeURIComponent(String(p.id))}`;
  const images = Array.isArray(p.images) ? p.images.filter((x): x is string => typeof x === "string" && !!x).map(abs) : [];
  const inStock = isUnlimited(p) || sellableStock(p) > 0;
  const crumbs = [
    { name: store.name || store.slug, item: storeUrl },
    ...(category ? [{ name: category, item: categoryUrl(storeUrl, category) }] : []),
    { name, item: url },
  ];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        "@id": `${url}#product`,
        name,
        url,
        ...(images.length ? { image: images } : {}),
        ...(typeof p.description === "string" && p.description ? { description: p.description.slice(0, 5000) } : {}),
        ...(typeof p.brand === "string" && p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
        ...(category ? { category } : {}),
        offers: {
          "@type": "Offer",
          url,
          price: keptMoney(pays),
          priceCurrency: "JOD",
          availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          seller: { "@type": "Organization", name: store.name || store.slug, url: storeUrl },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.item })),
      },
    ],
  };
}
