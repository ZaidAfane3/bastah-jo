/* The links at the end of the website's pages: each leads to a real page, in the page's own language, once. */
import { describe, expect, it } from "vitest";
import { pageLinks } from "./pageLinks";
import { enPath, inLang, SITE_PAGES, sitePageOf, twinPageOf } from "./sitePages";

const withLinks = SITE_PAGES.filter((p) => pageLinks(p.path).length).map((p) => p.path);

describe("the links between the website's pages", () => {
  it("are on the solutions, pricing and every industry's page", () => {
    expect(withLinks).toHaveLength(6 + 7);
    for (const p of ["/solutions/payments", "/solutions/shipping", "/solutions/marketing", "/solutions/store-design", "/solutions/themes", "/pricing", "/industries/jewelry"]) expect(withLinks).toContain(p);
  });
  it.each(withLinks)("%s: real pages, each once, never itself, in both languages", (path) => {
    const hrefs = pageLinks(path).map((l) => l.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const l of pageLinks(path)) {
      expect(sitePageOf(l.href) ?? twinPageOf(l.href)).toBe(l.href);
      expect(l.href).not.toBe(path);
      expect([inLang(l.href, "ar"), inLang(l.href, "en")]).toEqual([l.href, enPath(l.href)]);
      expect(l.label.en && l.label.ar).toBeTruthy();
    }
  });
});
