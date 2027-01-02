/* The public pages, llms.txt and the guide for AI apps (/SKILL.md) say the same about paying, delivery, following an order
   and what isn't built (owner, 1 Jan 2027). When this fails, take the words from facts.ts instead of writing new ones. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { content } from "@/components/content";
import { homeJsonLd } from "@/components/jsonLd";
import { SITE_DEFAULTS } from "@/components/siteContent";
import { SKILL_GUIDE } from "@/components/skillGuide";
import { FAQ_ITEMS } from "./faqContent";
import { FOLLOW_ORDERS, WAYS_TO_DELIVER, WAYS_TO_PAY, WAYS_TO_PAY_NOW } from "./facts";
import { INDUSTRIES } from "./industriesContent";
import { PAYMENTS, PAYMENTS_META } from "./paymentsContent";
import { sitePageDescription } from "./pageTitles";
import { withPlanFacts } from "./planFacts";
import { PLANS_DEFAULT } from "@/components/plans";
import { planCards } from "./pricingContent";
import { SHIPPING } from "./shippingContent";

const LANGS = ["en", "ar"] as const;
type Lang = (typeof LANGS)[number];
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const LLMS = withPlanFacts(read("public/llms.txt"), PLANS_DEFAULT);
const SHARE_CARD = read("docs/share-card/bastah-card.html");

type Text = { at: string; lang: Lang; text: string };
/** Every pair of texts in a page's content, in both languages, and where it is. A function gives what it returns. */
function textsOf(v: unknown, at: string, out: Text[] = []): Text[] {
  if (Array.isArray(v)) v.forEach((x, i) => textsOf(x, `${at}[${i}]`, out));
  else if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.en === "string" && typeof o.ar === "string") for (const lang of LANGS) out.push({ at, lang, text: o[lang] as string });
    else for (const [k, x] of Object.entries(o)) textsOf(x, `${at}.${k}`, out);
  }
  return out;
}

/* every words file of the website, a new one too */
const files = readdirSync(__dirname).filter((f) => /(Content|Story|questions|sitePages|facts)\.ts$/.test(f));
const modules = await Promise.all(files.map(async (f) => [f, { ...((await import(/* @vite-ignore */ join(__dirname, f))) as object) }] as const));
const lines = (at: string, s: string): Text[] => s.split("\n").map((text, i) => ({ at: `${at}:${i + 1}`, lang: /[\u0600-\u06ff]/.test(text) ? "ar" : "en", text }));
const TEXTS: Text[] = [
  ...textsOf(SITE_DEFAULTS, "siteContent.ts"),
  ...modules.flatMap(([f, m]) => textsOf(m, f)),
  ...lines("llms.txt", LLMS),
  ...lines("SKILL.md", SKILL_GUIDE),
  ...lines("share card", SHARE_CARD.slice(SHARE_CARD.indexOf("<body>"))),
  /* pages that write their title and description, or a drawing's words, in the code itself */
  ...["app/layout.tsx", "app/page.tsx", "app/en/page.tsx", "app/manifest.ts", "app/your-store/page.tsx", "components/LiveCards.tsx", "components/Sections.tsx", "components/Hero.tsx", "components/Nav.tsx", "components/site/shipping.tsx", "components/site/pricing.tsx"]
    .filter((f) => existsSync(join(process.cwd(), f)))
    .flatMap((f) => lines(f, read(f).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, "")))),
];

const WAYS: Record<string, RegExp> = {
  Visa: /\bvisa\b|فيزا/i,
  "Apple Pay": /apple pay|آبل باي/i,
  CliQ: /\bcliq\b|كليك/i,
  cash: /cash on delivery|(?:^|[^ا-ي])و?الدفع عند الاستلام/i,
};
/* read as facts (the plans' cards and table, llms.txt, SKILL.md, the share picture): only the ways that work today, until Visa and Apple Pay have
   been tried for real (facts.ts) */
const FACTS_ONLY = /^(facts\.ts\.WAYS_TO_PAY_NOW|pricingContent\.ts\.|llms|share card|SKILL|public\/llms|components\/skillGuide)/i;
const waysIn = (s: string) => Object.keys(WAYS).filter((w) => WAYS[w].test(s));
/* texts about two of the ways on purpose, not a list of what a store offers */
const SOME_WAYS = (t: Text) =>
  /* the article that compares CliQ with cash, and the links to it */
  t.at.startsWith("blogContent.ts") || /cliq-or-cash-on-delivery|CliQ or cash on delivery\?|كليك أم الدفع عند الاستلام/.test(t.text) ||
  /* a page's short title (the owner's own for Payments: "CliQ and cash on delivery for your store") */
  /^(sitePages\.ts\.|.*_META\.title$)/.test(t.at) || ["CliQ and cash on delivery for your store", "كليك والدفع عند الاستلام لمتجرك الإلكتروني"].includes(t.text) ||
  /* one line of four, which together name every way (checked below) */
  t.at.startsWith("paymentsContent.ts.PAYMENTS.checkout.points");

describe("paying", () => {
  it("whoever lists the ways to pay lists all four, by the same names", () => {
    const wrong = TEXTS.filter((t) => !SOME_WAYS(t) && !(FACTS_ONLY.test(t.at) && t.text.includes(WAYS_TO_PAY_NOW[t.lang]))).filter((t) => t.text.split(/(?<=[.؟?])\s|\n/).some((s) => [2, 3].includes(waysIn(s).length)));
    expect(wrong).toEqual([]);
    expect(waysIn(PAYMENTS.checkout.points.map((p) => p.en).join("\n"))).toHaveLength(4);
    expect(waysIn(PAYMENTS.checkout.points.map((p) => p.ar).join("\n"))).toHaveLength(4);
    expect(TEXTS.filter((t) => /آبل/.test(t.text))).toEqual([]);
  });
});

describe("the same sentence on every page", () => {
  const says = (v: unknown, lang: Lang) => textsOf(v, "").filter((t) => t.lang === lang).map((t) => t.text).join("\n");
  const jsonLd = (lang: Lang) => JSON.stringify(homeJsonLd("", lang));
  /* (the Shipping and FAQ pages' descriptions are the owner's own words: pageTitles.test.tsx) */
  const PLACES: [string, (l: Lang) => string, { pay?: true | "now"; deliver?: true; follow?: true }][] = [
    ["the landing page", (l) => says(SITE_DEFAULTS, l), { pay: true, deliver: true, follow: true }],
    ["the landing page's structured data", jsonLd, { pay: true, deliver: true, follow: true }],
    ["the Payments page", (l) => says(PAYMENTS, l), { pay: true }],
    ["the Payments page's description", (l) => PAYMENTS_META.description[l], { pay: true }],
    ["the Shipping page", (l) => says(SHIPPING, l), { deliver: true, follow: true }],
    ["the Pricing page", (l) => says(planCards(PLANS_DEFAULT), l), { pay: "now", deliver: true }],
    ["the FAQ", (l) => says(FAQ_ITEMS, l), { pay: true, deliver: true, follow: true }],
    ...Object.entries(INDUSTRIES).map(([k, d]) => [`/industries/${k}`, (l: Lang) => says(d, l), { pay: true, deliver: true }] as (typeof PLACES)[number]),
    ["llms.txt", () => LLMS, { pay: "now", deliver: true, follow: true }],
    ["SKILL.md", () => SKILL_GUIDE, { pay: "now", deliver: true, follow: true }],
  ];
  it.each(PLACES)("%s", (_, text, { pay, deliver, follow }) => {
    for (const l of LANGS) {
      if (pay === "now") {
        expect(text(l)).toContain(WAYS_TO_PAY_NOW[l]);
        expect(text(l)).not.toMatch(WAYS.Visa);
        expect(text(l)).not.toMatch(WAYS["Apple Pay"]);
      } else if (pay) expect(text(l)).toContain(WAYS_TO_PAY[l]);
      if (deliver) expect(text(l)).toContain(WAYS_TO_DELIVER[l]);
      if (follow) expect(text(l)).toContain(FOLLOW_ORDERS[l]);
    }
  });
  it("the share picture (drawn from its page, in Arabic)", () => {
    expect(SHARE_CARD).toContain(WAYS_TO_PAY_NOW.ar);
    expect(SHARE_CARD).not.toMatch(WAYS.Visa);
  });
});

describe("what no public page says", () => {
  const NEVER: [string, RegExp][] = [
    ["Bastah Ship's price", /flat[- ](price|rate)|\bper order\b|price to confirm|سعر (الشحن )?(ال)?ثابت|لكل طلب|السعر بانتظار التأكيد|(?<![\d.])3(\.00?)? ?(JOD|د\.أ)/i],
    ["live tracking", /pickup to the doorstep|track every order|every order is tracked|where the order is|من الاستلام حتى باب البيت|تتبّ?ع كل طلب|أين طلبه/i],
    ["serial number tracking", /\bserial\b|تسلسلي/i],
    ["instant file delivery", /instant(ly)? deliver|تسليم فوري|توصيل فوري/i],
    ["ad management", /\bad management\b|manage your ads|إدارة الإعلانات|إدارة إعلاناتك/i],
  ];
  /* an industry promises only what its stores have (owner, 2 Jan 2027): no sets of products, no stars or opinions on a
     product's page (reviews are on the store's home page), and sizes only for clothing and shoes */
  const said = (slug: string) => textsOf(sitePageDescription(`/industries/${slug}`, { en: "", ar: "" }), `description ${slug}`);
  const CARDS = [...textsOf(INDUSTRIES, "industries"), ...textsOf(SITE_DEFAULTS, "siteContent.ts"), ...Object.keys(INDUSTRIES).flatMap((s) => said(s))];
  it("sets of products, or stars and opinions on a product's page", () => {
    expect(CARDS.length).toBeGreaterThan(100);
    expect(CARDS.filter((t) => /\bbundles?\b|\broutines?\b|\bstars\b|\bopinions\b|product page with [^.]*reviews|روتين|ونجوم|آراء العملاء|عملائك في صفحته|وتقييمات/i.test(t.text))).toEqual([]);
  });
  it("sizes for jewelry or beauty", () => {
    const texts = (["jewelry", "beauty"] as const).flatMap((s) => [...textsOf(INDUSTRIES[s], s), ...said(s)]);
    expect(texts.length).toBeGreaterThan(20);
    expect(texts.filter((t) => /\bsizes?\b|مقاس|أحجام/i.test(t.text))).toEqual([]);
  });
  it.each(NEVER)("%s", (_, never) => expect(TEXTS.filter((t) => never.test(t.text))).toEqual([]));
  it("and the dashboard keeps its own words about Bastah Ship's price", () => {
    expect(content.en.onboarding.shipping.perOrder).toBeTruthy();
    expect(content.ar.onboarding.shipping.perOrder).toBeTruthy();
  });
});
