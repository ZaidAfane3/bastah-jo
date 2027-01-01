/* What the public pages tell search engines and AI apps, against what they show (owner, 1 Jan 2027): the path at the top, the
   plans' prices, the articles' dates, and llms.txt. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement, type ComponentType } from "react";
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ArHome from "@/app/page";
import EnHome from "@/app/en/page";
import ArPricing from "@/app/pricing/page";
import EnPricing from "@/app/en/pricing/page";
import ArFaq from "@/app/faq/page";
import EnFaq from "@/app/en/faq/page";
import ArIndustry from "@/app/industries/[slug]/page";
import EnIndustry from "@/app/en/industries/[slug]/page";
import ArPost from "@/app/blog/[slug]/page";
import EnPost from "@/app/en/blog/[slug]/page";
import ArShipping from "@/app/solutions/shipping/page";
import EnShipping from "@/app/en/solutions/shipping/page";
import { GET as llms } from "@/app/api/llms/route";
import { moneyText } from "@/components/moneyText";
import { PLAN_IDS, PLANS_DEFAULT, type PlansSetting } from "@/components/plans";
import { PrefsProvider } from "@/components/Prefs";
import { blogPost } from "./blogContent";
import { planCards, PRICING_WORDS } from "./pricingContent";
import { BLOG_SLUGS, type BlogSlug } from "./sitePages";

const at = vi.hoisted(() => ({ path: "/", plans: null as unknown }));
vi.mock("@/server/settings", () => ({ readSetting: async (key: string) => (key === "plans" ? (at.plans ?? PLANS_DEFAULT) : { email: "", phone: "", whatsapp: "", hours: { en: "", ar: "" } }) }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path, useRouter: () => ({}), useSearchParams: () => new URLSearchParams(), notFound: () => { throw new Error("404"); } }));

type Json = Record<string, unknown> & { "@type"?: string };
async function sent(Page: unknown, path: string) {
  at.path = path;
  const slug = path.split("/").pop() ?? "";
  const html = await new Response((await prerender(createElement(PrefsProvider, null, createElement(Page as ComponentType<{ params: Promise<{ slug: string }> }>, { params: Promise.resolve({ slug }) })))).prelude).text();
  const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].flatMap((m) => {
    const d = JSON.parse(m[1]) as Json & { "@graph"?: Json[] };
    return d["@graph"] ?? [d];
  });
  return { html: html.replace(/<script.*?<\/script>/g, ""), data, of: (type: string) => data.filter((d) => d["@type"] === type) };
}
const text = (s: string) => s.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'").trim();

describe("the path at the top of a page", () => {
  it.each([
    [ArShipping, "/solutions/shipping"],
    [EnShipping, "/en/solutions/shipping"],
    [ArIndustry, "/industries/perfumes"],
    [EnIndustry, "/en/industries/perfumes"],
    [ArPost, "/blog/cliq-or-cash-on-delivery"],
    [EnPost, "/en/blog/cliq-or-cash-on-delivery"],
  ])("%#: is given once, with the same names and links (%s)", async (page, path) => {
    const { html, of } = await sent(page, path);
    const nav = /<nav class="crumbs[^>]*>(.*?)<\/nav>/.exec(html)![1];
    const shown = [...nav.matchAll(/<a href="([^"]+)">(.*?)<\/a>|<span aria-current="page">(.*?)<\/span>/g)].map((m) => ({ name: text(m[2] ?? m[3]), item: `https://bastah.co${m[1] ?? path}` }));
    expect(shown).toHaveLength(3);
    const lists = of("BreadcrumbList") as { itemListElement: { position: number; name: string; item: string }[] }[];
    expect(lists).toHaveLength(1);
    expect(lists[0].itemListElement.map(({ name, item }) => ({ name, item }))).toEqual(shown);
    expect(lists[0].itemListElement.map((x) => x.position)).toEqual([1, 2, 3]);
  });
});

describe("the plans' prices", () => {
  const { basic, growth, pro } = PLANS_DEFAULT.plans;
  /* as staff save them in Diwan > Settings > Plans */
  const CHANGED: PlansSetting = { ...PLANS_DEFAULT, plans: { basic: { ...basic, price: 12.5, products: 150 }, growth: { ...growth, price: 25, products: 1_500, campaignEmails: 6_000 }, pro: { ...pro, price: 45.25, products: 2_005, campaignEmails: 50_000 } } };
  beforeEach(() => void (at.plans = null));
  const cards = (html: string) => [...html.matchAll(/<article class="pr-card.*?<h2[^>]*>(.*?)<\/h2>.*?<bdi dir="ltr">(.*?)<\/bdi>/g)].map((m) => [m[1], Number(m[2])]);

  it.each([["ar", ArHome, ArPricing, ""], ["en", EnHome, EnPricing, "/en"]] as const)("%s: the Pricing page shows Diwan's, and its search data and the home page's give the same", async (_, home, pricing, prefix) => {
    for (const now of [PLANS_DEFAULT, CHANGED]) {
      at.plans = now;
      const page = await sent(pricing, `${prefix}/pricing`);
      const shown = cards(page.html);
      expect(shown.map((x) => x[1])).toEqual(PLAN_IDS.map((p) => now.plans[p].price));
      for (const { of } of [page, await sent(home, prefix || "/")]) {
        const [app] = of("SoftwareApplication") as { offers: { name: string; price: number; priceCurrency: string; description: string }[] }[];
        expect(app.offers.map((o) => [o.name, o.price])).toEqual(shown);
        for (const o of app.offers) expect([o.priceCurrency, o.description]).toEqual(["JOD", PRICING_WORDS.lead[prefix ? "en" : "ar"]]);
        /* Google's Rich Results Test calls it invalid on an app */
        expect(JSON.stringify(app)).not.toContain("priceSpecification");
        expect(JSON.stringify(app)).not.toMatch(/aggregateRating|"review"/);
        for (const org of of("Organization")) expect(org).not.toHaveProperty("sameAs");
      }
    }
  });
  it("no page keeps an old price or limit once Diwan has new ones", async () => {
    at.plans = CHANGED;
    const all = [await (await llms()).text()];
    for (const [page, path] of [[ArHome, "/"], [EnHome, "/en"], [ArPricing, "/pricing"], [EnPricing, "/en/pricing"], [ArFaq, "/faq"], [EnFaq, "/en/faq"]] as const) all.push((await sent(page, path)).html);
    /* (the Misk theme costs 19.99 too: a theme's price, not a plan's) */
    for (const t of all) expect(t.replace(/Misk theme is 19\.99|«مِسك» سعره 19\.99/g, "")).not.toMatch(/(?<!\d)(9|19|39)\.99|1,000 |2,000 |(?<!\d)5,000|40,000|(?<!\d)100 (products|منتج)/);
    expect(all.filter((t) => /plans start at 12\.50? JOD|تبدأ الباقات من 12\.50? د\.أ/.test(t))).toHaveLength(4);
  });
  it("the cards count in Arabic too, and a plan with no campaign emails has no line for them", () => {
    const with_ = (products: number, campaignEmails: number) => planCards({ ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, growth: { ...growth, products, campaignEmails } } })[1].points.map((x) => x.text);
    expect(with_(1, 1).slice(0, 2)).toEqual([{ en: "Up to 1 product", ar: "حتى منتج واحد" }, { en: "1 campaign email a month", ar: "رسالة حملات واحدة شهريًا" }]);
    expect(with_(2_005, 3).slice(0, 2).map((x) => x.ar)).toEqual(["حتى 2,005 منتجات", "3 رسائل حملات شهريًا"]);
    expect(JSON.stringify(with_(10, 0))).not.toContain("campaign");
  });

  it("llms.txt gives the prices and limits of the Pricing page, in both languages", async () => {
    at.plans = CHANGED;
    const file = await (await llms()).text();
    expect(file).not.toMatch(/\{[a-z]+\.[a-z.]+\}/);
    for (const p of planCards(CHANGED)) {
      const limits = p.points.filter((x) => x.icon === "box" || x.icon === "mail").map((x) => x.text);
      expect(limits.length).toBe(p.id === "basic" ? 1 : 2);
      expect(file).toContain(`${p.name.en} ${moneyText(p.price)}`);
      expect(file).toContain(`${p.name.ar} ${moneyText(p.price)}`);
      expect(file).toContain(`${p.name.en}: ${limits.map((l) => l.en).join(", ").replace(/^U/, "u")}.`);
      expect(file).toContain(`${p.name.ar}: ${limits.map((l) => l.ar).join("، ")}.`);
    }
  });
  it("neither llms.txt nor the Pricing page's words type any of them by hand", () => {
    for (const f of ["public/llms.txt", "components/site/pricingContent.ts"]) expect(readFileSync(f, "utf8")).not.toMatch(/\d\.99|1,000|2,000|5,000|40,000/);
  });
});

/* Each article's words, as a mark, and the day they were last changed. Changed the words? Put today's date (Amman) in `updated`
   (blogContent.ts), then the new date and mark here. Nothing else may move the date. */
const WORDS: Record<BlogSlug, [string, string]> = {
  "online-store-cost-jordan": ["2027-01-01", "8d8d3c47aa6f"],
  "busy-season-checklist": ["2026-12-27", "c2244cd399d0"],
  "instagram-to-online-store": ["2026-12-26", "0bbf2d8db39b"],
  "cliq-or-cash-on-delivery": ["2026-12-26", "ffa8d1044645"],
};
describe("an article's date", () => {
  it.each(BLOG_SLUGS)("%s: changes with its words only", (slug) => {
    const { title, summary, body, updated } = blogPost(slug)!;
    const mark = createHash("sha256").update(JSON.stringify([title, summary, body])).digest("hex").slice(0, 12);
    expect([updated, mark]).toEqual(WORDS[slug]);
  });
  it.each(["/blog/busy-season-checklist", "/en/blog/busy-season-checklist"])("%s: shows the date it gives", async (path) => {
    const { html, of } = await sent(path.startsWith("/en") ? EnPost : ArPost, path);
    const [post] = of("BlogPosting");
    /* noon in Jordan: with a time zone, as Google asks, and the same day everywhere */
    expect([post.datePublished, post.dateModified].map((d) => new Date(String(d)).toISOString())).toEqual(["2026-12-24T09:00:00.000Z", "2026-12-27T09:00:00.000Z"]);
    for (const d of [post.datePublished, post.dateModified]) expect(d).toMatch(/T\d\d:\d\d.*(Z|[+-]\d\d:\d\d)$/);
    expect(/<div class="bl__byline">.*?<time dateTime="([^"]+)"/i.exec(html)![1]).toBe(String(post.dateModified).slice(0, 10));
  });
});

it("the website's footer leads to the file for AI apps, and a store's doesn't", async () => {
  for (const [page, path, words] of [[ArPricing, "/pricing", "لتطبيقات الذكاء الاصطناعي"], [EnPricing, "/en/pricing", "For AI apps"]] as const) {
    const { html } = await sent(page, path);
    expect(html.match(new RegExp(`<a href="/llms.txt">${words}</a>`, "g"))).toHaveLength(1);
  }
  expect(readFileSync("components/storefront/Footer.tsx", "utf8")).not.toMatch(/llms\.txt|siteContent"/);
});
