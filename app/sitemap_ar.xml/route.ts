import { arabicPages, sitemapOf } from "@/server/sitemaps";

/* /sitemap_ar.xml: Bastah's own public pages in Arabic (server/sitemaps.ts) */
export const dynamic = "force-dynamic";

export const GET = () => sitemapOf(arabicPages().map((url) => ({ url })));
