/* The site's sitemaps (server/sitemaps.ts): a short list of two plain lists, every page once, and never a store. */
import { existsSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as index } from "@/app/sitemap.xml/route";
import { GET as ar } from "@/app/sitemap_ar.xml/route";
import { GET as en } from "@/app/sitemap_en.xml/route";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
afterEach(() => vi.unstubAllEnvs());

describe("the sitemaps", () => {
  it.each(["", "off", "on"])("/sitemap.xml names the two lists and nothing else (SEARCH_INDEXING=%j)", async (setting) => {
    vi.stubEnv("SEARCH_INDEXING", setting);
    const r = index();
    expect(r.headers.get("content-type")).toContain("application/xml");
    const xml = await r.text();
    expect(xml).toContain("<sitemapindex ");
    expect(locs(xml)).toEqual(["https://bastah.co/sitemap_ar.xml", "https://bastah.co/sitemap_en.xml"]);
  });

  it("no store is named: only the website's own pages (and the blog's posts), and no list of stores is served", async () => {
    const own = new Set(["/", ...SITE_PAGES.map((p) => p.path), "/signup", "/your-store", "/privacy", "/terms"].flatMap((p) => [`https://bastah.co${p}`, `https://bastah.co${enPath(p)}`]));
    for (const r of [await ar(), await en()]) expect(locs(await r.text()).filter((u) => !own.has(u) && !/^https:\/\/bastah\.co(\/en)?\/blog\/[a-z0-9-]+$/.test(u))).toEqual([]);
    expect(readdirSync("app").filter((f) => f.startsWith("sitemap")).sort()).toEqual(["sitemap.xml", "sitemap_ar.xml", "sitemap_en.xml"]);
    expect(existsSync("app/sitemap.ts")).toBe(false);
  });

  it("every page of the website is there once, in each language, as a plain address", async () => {
    const [a, e] = [await (await ar()).text(), await (await en()).text()];
    for (const p of ["/", ...SITE_PAGES.map((x) => x.path)]) {
      expect(locs(a).filter((u) => u === `https://bastah.co${p}`)).toHaveLength(1);
      expect(locs(e).filter((u) => u === `https://bastah.co${enPath(p)}`)).toHaveLength(1);
    }
    expect(locs(a)).toEqual(expect.arrayContaining(["/signup", "/your-store", "/privacy", "/terms"].map((p) => `https://bastah.co${p}`)));
    expect(locs(a).some((u) => /\/en(\/|$)/.test(u))).toBe(false);
    /* browsers draw a file with another namespace inside (the language twins') as one block of text */
    for (const xml of [a, e]) expect(xml).not.toMatch(/xhtml|priority|changefreq/);
  });
});
