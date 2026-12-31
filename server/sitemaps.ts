import { SITE_HOST } from "@/components/siteAddress";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";
import { livePostPaths } from "./blogPosts";

/* /sitemap.xml, named in /robots.txt (app/robots.ts), is a short list of two lists, so each one is easy to read (owner,
   29 Dec 2026):
   - /sitemap_ar.xml: Bastah's own public pages in Arabic, and the pages that are one address in both languages (sign-up,
     the privacy policy, the terms, the example store address);
   - /sitemap_en.xml: the English twins under /en.
   Never a merchant's store: anyone could read there which stores Bastah has (owner, 29 Dec 2026). Search engines may still
   open a store (app/robots.ts); they find it from links to it.
   Only addresses here, no language twins: each page names its own twin in its head (pageLanguages in sitePages.ts, and
   HOME_LANGUAGES for the landing page), and with the twins inside, browsers show the file as one block of text.
   Google doesn't use a page's "priority" or "how often it changes", so they are left out too. */

const BASE = `https://${SITE_HOST}`;

const SITEMAPS = ["/sitemap_ar.xml", "/sitemap_en.xml"];

/** A new public page at the top of the site with no English twin is added here; the website's pages come from SITE_PAGES,
    and the blog's live posts from the database (server/blogPosts.ts), so a post published in Diwan is listed at once */
export const arabicPages = async () => ["/", ...SITE_PAGES.map((p) => p.path), ...(await livePostPaths()), "/signup", "/your-store", "/privacy", "/terms"].map((p) => BASE + p);
export const englishPages = async () => ["/", ...SITE_PAGES.map((p) => p.path), ...(await livePostPaths())].map((p) => BASE + enPath(p));

const escaped = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const file = (tag: string, lines: string[]) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<${tag} ${NS}>\n${lines.map((l) => `${l}\n`).join("")}</${tag}>\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });

/** /sitemap.xml */
export const sitemapIndex = () => file("sitemapindex", SITEMAPS.map((p) => `<sitemap><loc>${escaped(BASE + p)}</loc></sitemap>`));

/** One list of addresses */
export const sitemapOf = (pages: string[]) => file("urlset", pages.map((url) => `<url><loc>${escaped(url)}</loc></url>`));
