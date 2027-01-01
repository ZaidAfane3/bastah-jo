/* What the public pages tell search engines and AI apps, against what they show (owner, 1 Jan 2027): the path at the top, the
   plans' prices, the articles' dates, and llms.txt. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement, type ComponentType } from "react";
import { prerender } from "react-dom/static";
import { afterEach, describe, expect, it, vi } from "vitest";
import ArHome from "@/app/page";
import EnHome from "@/app/en/page";
import ArPricing from "@/app/pricing/page";
import EnPricing from "@/app/en/pricing/page";
import ArIndustry from "@/app/industries/[slug]/page";
import EnIndustry from "@/app/en/industries/[slug]/page";
import ArPost from "@/app/blog/[slug]/page";
import EnPost from "@/app/en/blog/[slug]/page";
import ArShipping from "@/app/solutions/shipping/page";
import EnShipping from "@/app/en/solutions/shipping/page";
import { GET as llms } from "@/app/api/llms/route";
import { PLANS_DEFAULT } from "@/components/plans";
import { PrefsProvider } from "@/components/Prefs";
import { blogPost } from "./blogContent";
import { PLANS } from "./pricingContent";
import { BLOG_SLUGS, type BlogSlug } from "./sitePages";

const at = vi.hoisted(() => ({ path: "/" }));
vi.mock("@/server/settings", () => ({ readSetting: async (key: string) => (key === "plans" ? PLANS_DEFAULT : { email: "", phone: "", whatsapp: "", hours: { en: "", ar: "" } }) }));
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
  const was = PLANS.map((p) => p.price);
  afterEach(() => PLANS.forEach((p, i) => (p.price = was[i])));
  const cards = (html: string) => [...html.matchAll(/<article class="pr-card.*?<h2[^>]*>(.*?)<\/h2>.*?<bdi dir="ltr">(.*?)<\/bdi>/g)].map((m) => [m[1], Number(m[2])]);

  it.each([["ar", ArHome, ArPricing, ""], ["en", EnHome, EnPricing, "/en"]] as const)("%s: the home and pricing pages give what the Pricing page shows, and follow it", async (_, home, pricing, prefix) => {
    for (const change of [0, 1.5]) {
      PLANS.forEach((p, i) => (p.price = was[i] + change));
      const page = await sent(pricing, `${prefix}/pricing`);
      const shown = cards(page.html);
      expect(shown.map((x) => x[1])).toEqual(PLANS.map((p) => p.price));
      for (const { of } of [page, await sent(home, prefix || "/")]) {
        const [app] = of("SoftwareApplication") as { offers: { name: string; price: number; priceCurrency: string; priceSpecification: { price: number } }[] }[];
        expect(app.offers.map((o) => [o.name, o.price])).toEqual(shown);
        for (const o of app.offers) expect([o.priceCurrency, o.priceSpecification.price]).toEqual(["JOD", o.price]);
        expect(JSON.stringify(app)).not.toMatch(/aggregateRating|"review"/);
        for (const org of of("Organization")) expect(org).not.toHaveProperty("sameAs");
      }
    }
  });

  it("llms.txt gives the prices and limits of the Pricing page, in both languages, and follows it", async () => {
    PLANS.forEach((p, i) => (p.price = was[i] + 1));
    const file = await (await llms()).text();
    expect(file).not.toMatch(/\{[a-z]+\.[a-z.]+\}/);
    for (const p of PLANS) {
      const limits = p.points.filter((x) => x.icon === "box" || x.icon === "mail").map((x) => x.text);
      expect(limits.length).toBe(p.id === "basic" ? 1 : 2);
      expect(file).toContain(`${p.name.en} ${p.price}`);
      expect(file).toContain(`${p.name.ar} ${p.price}`);
      expect(file).toContain(`${p.name.en}: ${limits.map((l) => l.en).join(", ").replace(/^U/, "u")}.`);
      expect(file).toContain(`${p.name.ar}: ${limits.map((l) => l.ar).join("، ")}.`);
    }
  });
  it("the file types none of them by hand", () => {
    expect(readFileSync("public/llms.txt", "utf8")).not.toMatch(/\d\.99|1,000|2,000|5,000|40,000/);
  });
  it("the Pricing page says what a new setup of the app starts with (Diwan > Settings > Plans)", () => {
    const { plans } = PLANS_DEFAULT;
    for (const p of PLANS) {
      const n = plans[p.id as keyof typeof plans];
      expect(p.price).toBe(n.price);
      expect(p.points.find((x) => x.icon === "box")?.text.en).toBe(`Up to ${n.products.toLocaleString("en-US")} products`);
      if (n.campaignEmails) expect(p.points.find((x) => x.icon === "mail")?.text.en).toBe(`${n.campaignEmails.toLocaleString("en-US")} campaign emails a month`);
    }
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
    expect([post.datePublished, post.dateModified]).toEqual(["2026-12-24", "2026-12-27"]);
    expect(/<div class="bl__byline">.*?<time dateTime="([^"]+)"/i.exec(html)![1]).toBe(post.dateModified);
  });
});

it("the website's footer leads to the file for AI apps, and a store's doesn't", async () => {
  for (const [page, path, words] of [[ArPricing, "/pricing", "لتطبيقات الذكاء الاصطناعي"], [EnPricing, "/en/pricing", "For AI apps"]] as const) {
    const { html } = await sent(page, path);
    expect(html.match(new RegExp(`<a href="/llms.txt">${words}</a>`, "g"))).toHaveLength(1);
  }
  expect(readFileSync("components/storefront/Footer.tsx", "utf8")).not.toMatch(/llms\.txt|siteContent"/);
});
