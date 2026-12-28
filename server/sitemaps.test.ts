/* The site's sitemaps (server/sitemaps.ts): a short list of three plain lists, every page once, and the live stores. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const shops = vi.hoisted(() => ({ rows: [] as { slug: string; updated_at: Date | null }[], broken: false }));
vi.mock("@/server/db", () => ({
  db: async () => ({ query: async () => { if (shops.broken) throw new Error("no database"); return { rows: shops.rows }; } }),
}));

import { GET as index } from "@/app/sitemap.xml/route";
import { GET as ar } from "@/app/sitemap_ar.xml/route";
import { GET as en } from "@/app/sitemap_en.xml/route";
import { GET as stores } from "@/app/sitemap_stores.xml/route";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
beforeEach(() => { shops.rows = []; shops.broken = false; vi.stubEnv("SEARCH_INDEXING", "on"); });
afterEach(() => vi.unstubAllEnvs());

describe("the sitemaps", () => {
  it("/sitemap.xml names the three lists and nothing else", async () => {
    const r = index();
    expect(r.headers.get("content-type")).toContain("application/xml");
    const xml = await r.text();
    expect(xml).toContain("<sitemapindex ");
    expect(locs(xml)).toEqual(["https://bastah.co/sitemap_ar.xml", "https://bastah.co/sitemap_en.xml", "https://bastah.co/sitemap_stores.xml"]);
  });

  it.each(["", "off"])("before the launch (SEARCH_INDEXING=%j) no store is named", async (setting) => {
    vi.stubEnv("SEARCH_INDEXING", setting);
    shops.rows = [{ slug: "test-store", updated_at: null }];
    expect(locs(await index().text())).toEqual(["https://bastah.co/sitemap_ar.xml", "https://bastah.co/sitemap_en.xml"]);
    const r = await stores();
    expect([r.status, await r.text()]).toEqual([404, ""]);
  });

  it("every page of the website is there once, in each language, as a plain address", async () => {
    const [a, e] = [await ar().text(), await en().text()];
    for (const p of ["/", ...SITE_PAGES.map((x) => x.path)]) {
      expect(locs(a).filter((u) => u === `https://bastah.co${p}`)).toHaveLength(1);
      expect(locs(e).filter((u) => u === `https://bastah.co${enPath(p)}`)).toHaveLength(1);
    }
    expect(locs(a)).toEqual(expect.arrayContaining(["/signup", "/your-store", "/privacy", "/terms"].map((p) => `https://bastah.co${p}`)));
    expect(locs(a).some((u) => /\/en(\/|$)/.test(u))).toBe(false);
    /* browsers draw a file with another namespace inside (the language twins') as one block of text */
    for (const xml of [a, e]) expect(xml).not.toMatch(/xhtml|priority|changefreq/);
  });

  it("lists the live stores with the day each last changed", async () => {
    shops.rows = [{ slug: "perfume-store", updated_at: new Date("2026-12-28T10:00:00Z") }, { slug: "new-store", updated_at: null }];
    const xml = await (await stores()).text();
    expect(locs(xml)).toEqual(["https://bastah.co/perfume-store", "https://bastah.co/new-store"]);
    expect(xml).toContain("<lastmod>2026-12-28T10:00:00.000Z</lastmod>");
  });

  it("answers 503 when the database can't be read, never an empty list", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    shops.broken = true;
    expect((await stores()).status).toBe(503);
  });
});
