import { englishPages, sitemapOf } from "@/server/sitemaps";

/* /sitemap_en.xml: Bastah's own public pages in English (server/sitemaps.ts) */
export const dynamic = "force-dynamic";

export const GET = () => sitemapOf(englishPages().map((url) => ({ url })));
