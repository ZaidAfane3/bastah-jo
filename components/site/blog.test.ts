/* The blog: the first posts (BLOG_SEED) are complete in both languages, their files exist, and their links lead to real
   pages; the rules Diwan's editor and the public pages share (blogRules.ts). The posts in the database: server/blog.pg.test.ts. */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_PAGES, isSitePage, isSlug } from "../safe";
import { BLOG_SEED, readTime } from "./blogContent";
import { BLOG_COVER, BLOG_NEXT, BLOG_SLUG, BLOG_STATUSES, blogCover, blogShare, type BlogPost } from "./blogRules";
import { SITE_PAGES, sitePageOf, twinPath } from "./sitePages";

const file = (p: string) => existsSync(`public${p}`);

describe("the blog", () => {
  it("has its own address, which no store can take, and any post's address is a page of the website", () => {
    expect(APP_PAGES.has("blog")).toBe(true);
    expect(isSlug("blog")).toBe(false);
    expect(isSitePage("/en/blog")).toBe(true);
    expect(sitePageOf("/en/blog/a-new-post")).toBe("/blog/a-new-post");
    expect(twinPath("/blog/a-new-post", "en")).toBe("/en/blog/a-new-post");
    for (const bad of ["/blog/A", "/blog/a", "/blog/a/b", "/blog/-x", `/blog/${"a".repeat(62)}`]) expect(sitePageOf(bad)).toBeNull();
    /* the posts are not in the fixed list of pages: the sitemaps read them from the database */
    expect(SITE_PAGES.some((p) => p.path.startsWith("/blog/"))).toBe(false);
  });

  it.each(BLOG_SEED.map((p) => p.slug))("%s: complete in both languages, with its pictures", (slug) => {
    const p = BLOG_SEED.find((x) => x.slug === slug) as BlogPost;
    expect(BLOG_SLUG.test(slug)).toBe(true);
    expect(BLOG_COVER.test(p.cover)).toBe(true);
    for (const x of [p.title, p.topic, p.summary, p.body, p.coverAlt]) {
      expect(x.en.trim()).not.toBe("");
      expect(x.ar).toMatch(/[\u0600-\u06FF]/);
    }
    expect(new Date(p.date).toISOString().slice(0, 10)).toBe(p.date);
    /* both languages say the same things: as many headings, lists and links */
    for (const mark of [/^## /gm, /^- /gm, /\]\(/g]) expect(p.body.ar.match(mark)?.length).toBe(p.body.en.match(mark)?.length);
    /* the format has no bold: stars would show as they are */
    expect(p.body.en + p.body.ar).not.toContain("**");
    expect([blogCover(p.cover, 640), blogCover(p.cover, 1280), blogShare(p.cover)].filter((f) => !file(f))).toEqual([]);
  });

  it("the first posts link only to pages that exist, and are listed the newest first", () => {
    const pages = new Set(["/signup", "/demo", ...SITE_PAGES.map((x) => x.path), ...BLOG_SEED.map((p) => `/blog/${p.slug}`)]);
    for (const p of BLOG_SEED) for (const [, href] of (p.body.en + p.body.ar).matchAll(/\]\(([^)\s]+)\)/g)) expect(pages.has(href), `${p.slug}: ${href}`).toBe(true);
    const dates = BLOG_SEED.map((c) => c.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(new Set(BLOG_SEED.map((p) => p.slug)).size).toBe(BLOG_SEED.length);
  });

  it("an uploaded cover is drawn smaller by the media route; a first post's has its own files", () => {
    const up = "/media/abcdefghijklmnopqrstuvwx";
    expect(BLOG_COVER.test(up)).toBe(true);
    expect([blogCover(up, 640), blogShare(up)]).toEqual([`${up}?w=640`, `${up}?w=1280`]);
    expect(blogCover("/landing/blog/x-y", 1280)).toBe("/landing/blog/x-y-1280.webp");
    for (const bad of ["https://evil.example/x.jpg", "/media/short", "/landing/blog/../x", "javascript:alert(1)"]) expect(BLOG_COVER.test(bad)).toBe(false);
  });

  it("every step leads to known steps, and a published post is never deleted or made a draft without hiding it first", () => {
    for (const s of BLOG_STATUSES) for (const to of BLOG_NEXT[s]) expect(BLOG_STATUSES).toContain(to);
    expect(BLOG_NEXT.live).toEqual(["hidden"]);
  });

  it("counts Arabic minutes properly", () => {
    const ar = (n: number) => readTime({ en: "a", ar: Array(n * 200).fill("كلمة").join(" ") }).ar;
    expect([1, 2, 3, 11].map(ar)).toEqual(["قراءة دقيقة", "قراءة دقيقتين", "قراءة 3 دقائق", "قراءة 11 دقيقة"]);
  });
});
