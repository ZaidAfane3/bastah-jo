/* The blog: every post is complete in both languages, its files exist, and its links lead to real pages. */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLAN_IDS, PLAN_NAMES, PLANS_DEFAULT } from "../plans";
import { APP_PAGES, isSitePage, isSlug } from "../safe";
import { blogCards, blogCover, blogPost, blogShare, readTime, type BlogPost } from "./blogContent";
import { withPlans } from "./blogPlans";
import { planCards } from "./pricingContent";
import { BLOG_SLUGS, SITE_PAGES } from "./sitePages";

const post = (slug: string): BlogPost => {
  const p = blogPost(slug);
  if (!p) throw new Error(`no post ${slug}`);
  return p;
};
const file = (p: string) => existsSync(`public${p}`);

describe("the blog", () => {
  it("has its own address, which no store can take", () => {
    expect(APP_PAGES.has("blog")).toBe(true);
    expect(isSlug("blog")).toBe(false);
    expect(isSitePage("/en/blog")).toBe(true);
    expect(blogPost("no-such-post")).toBeNull();
  });

  it.each([...BLOG_SLUGS])("%s: complete in both languages, with its pictures", (slug) => {
    const p = post(slug);
    for (const x of [p.title, p.topic, p.summary, p.body, p.coverAlt]) {
      expect(x.en.trim()).not.toBe("");
      expect(x.ar).toMatch(/[\u0600-\u06FF]/);
    }
    expect(new Date(p.date).toISOString().slice(0, 10)).toBe(p.date);
    /* both languages say the same things: as many headings, lists and links */
    for (const mark of [/^## /gm, /^### /gm, /^- /gm, /^\d+\. /gm, /\|/g, /\]\(/g]) expect(p.body.ar.match(mark)?.length).toBe(p.body.en.match(mark)?.length);
    /* the format has no bold: stars would show as they are */
    expect(p.body.en + p.body.ar).not.toContain("**");
    expect([blogCover(slug, 640), blogCover(slug, 1280), blogShare(slug)].filter((f) => !file(f))).toEqual([]);
    expect(isSitePage(`/en/blog/${slug}`)).toBe(true);
  });

  it("links only to pages that exist", () => {
    const pages = new Set(["/signup", "/demo", ...SITE_PAGES.map((x) => x.path)]);
    for (const s of BLOG_SLUGS) {
      const p = post(s);
      for (const [, href] of (p.body.en + p.body.ar).matchAll(/\]\(([^)\s]+)\)/g)) expect(pages.has(href), `${s}: ${href}`).toBe(true);
    }
  });

  it("says what the plans cost from the plans' own data, as the pricing page does", () => {
    const { body } = post("online-store-cost-jordan");
    for (const lang of ["en", "ar"] as const) {
      expect(body[lang]).not.toMatch(/[{}]/);
      for (const id of PLAN_IDS) {
        const row = body[lang].split("\n").find((l) => l.startsWith(`| ${PLAN_NAMES[id][lang]} |`));
        expect(row).toContain(`| ${planCards(PLANS_DEFAULT).find((p) => p.id === id)?.price} `);
        expect(row).toContain(` ${PLANS_DEFAULT.plans[id].products.toLocaleString("en-US")} |`);
      }
      for (const year of ["119.88", "239.88", "479.88"]) expect(body[lang]).toContain(`| ${year} `);
    }
    /* a price changed in Diwan reaches the text */
    const s = { ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, price: 12 } } };
    const raw = { ...post("online-store-cost-jordan"), body: { en: "{basic.price} {basic.year} {other.price} {basic.other}", ar: "{basic.price}" } };
    expect(withPlans(raw, s).body).toEqual({ en: "12 144 {other.price} {basic.other}", ar: "12" });
  });

  it("says how many orders are free as Diwan has it, and never the days to choose a plan", () => {
    const at = (freeOrders: number) => blogPost("online-store-cost-jordan", { ...PLANS_DEFAULT, freeOrders })?.body ?? { en: "", ar: "" };
    /* the owner's words (1 Jan 2027) */
    expect(at(5).en).toContain("## What happens after the 5 free orders?\n\nYour first 5 orders are free. After that, choose a plan to keep receiving orders. Nothing is deleted.\n");
    expect(at(5).ar).toContain("## ماذا يحدث بعد الطلبات الخمسة المجانية؟\n\nأول 5 طلبات مجانية. بعدها تختار باقة ليستمر متجرك في استقبال الطلبات، ولا يُحذف شيء.\n");
    expect(at(5).en + at(5).ar).not.toMatch(/3 days|3 أيام/);
    for (const text of [at(12).en, at(12).ar]) expect(text).not.toMatch(/\b5 (free |orders|طلبات)|fifth|الخمسة|الخامس/);
    expect(at(12).en.match(/first 12 orders/g)).toHaveLength(3);
    expect(at(12).ar.match(/أول 12 طلبًا/g)).toHaveLength(3);
    expect(at(1).en).toContain("Your first order is free.");
    expect(at(1).ar).toContain("أول طلب مجاني.");
  });

  it("lists the newest first, without the texts", () => {
    const dates = blogCards().map((c) => c.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(blogCards().every((c) => !("body" in c))).toBe(true);
  });

  it("counts Arabic minutes properly", () => {
    const ar = (n: number) => readTime({ en: "a", ar: Array(n * 200).fill("كلمة").join(" ") }).ar;
    expect([1, 2, 3, 11].map(ar)).toEqual(["قراءة دقيقة", "قراءة دقيقتين", "قراءة 3 دقائق", "قراءة 11 دقيقة"]);
  });
});
