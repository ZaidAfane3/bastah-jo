import { SITE_HOST } from "@/components/siteAddress";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";
import { db } from "./db";

/* /sitemap.xml, named in /robots.txt (app/robots.ts), is a short list of three lists, so each one is easy to read (owner,
   29 Dec 2026):
   - /sitemap_ar.xml: Bastah's own public pages in Arabic, and the pages that are one address in both languages (sign-up,
     the privacy policy, the terms, the example store address);
   - /sitemap_en.xml: the English twins under /en;
   - /sitemap_stores.xml: every store a visitor can shop in (published, not paused by its merchant, not suspended by
     Bastah), read from the database on each request, so a store that opens, changes its link or closes shows at once. A
     store's own products and pages are not listed yet: they live at ?p= and ?page= addresses inside the store.
   Only addresses here, no language twins: each page names its own twin in its head (pageLanguages in sitePages.ts, and
   HOME_LANGUAGES for the landing page), and with the twins inside, browsers show the file as one block of text.
   Google doesn't use a page's "priority" or "how often it changes", so they are left out too. */

const BASE = `https://${SITE_HOST}`;

/** The most addresses one sitemap file may hold */
const MAX = 50_000;

export const SITEMAPS = ["/sitemap_ar.xml", "/sitemap_en.xml", "/sitemap_stores.xml"] as const;

/** A new public page at the top of the site with no English twin is added here; the website's pages come from SITE_PAGES */
export const arabicPages = () => ["/", ...SITE_PAGES.map((p) => p.path), "/signup", "/your-store", "/privacy", "/terms"].map((p) => BASE + p);
export const englishPages = () => ["/", ...SITE_PAGES.map((p) => p.path)].map((p) => BASE + enPath(p));

const escaped = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const file = (tag: string, lines: string[]) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<${tag} ${NS}>\n${lines.map((l) => `${l}\n`).join("")}</${tag}>\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });

/** /sitemap.xml */
export const sitemapIndex = () => file("sitemapindex", SITEMAPS.map((p) => `<sitemap><loc>${escaped(BASE + p)}</loc></sitemap>`));

/** One list of addresses; `changed`: when the page last changed, for the pages that know it (the stores) */
export const sitemapOf = (pages: { url: string; changed?: Date | null }[]) =>
  file("urlset", pages.map((p) => `<url><loc>${escaped(p.url)}</loc>${p.changed ? `<lastmod>${p.changed.toISOString()}</lastmod>` : ""}</url>`));

/** /sitemap_stores.xml. When the database can't be read it answers 503, never an empty list: a crawler then keeps the stores
    it knows and asks again. */
export async function storesSitemap(): Promise<Response> {
  try {
    const { rows } = await (await db()).query(
      `SELECT slug, updated_at FROM shops
        WHERE published AND NOT paused AND status <> 'suspended' AND slug IS NOT NULL AND slug <> ''
        ORDER BY published_at DESC NULLS LAST LIMIT $1`,
      [MAX],
    );
    return sitemapOf(rows.map((r: { slug: string; updated_at: Date | null }) => ({ url: `${BASE}/${encodeURIComponent(r.slug)}`, changed: r.updated_at })));
  } catch (e) {
    console.error("[sitemap]", (e as Error)?.message ?? e);
    return new Response(null, { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  }
}
