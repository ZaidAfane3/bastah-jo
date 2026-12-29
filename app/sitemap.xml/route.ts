import { sitemapIndex } from "@/server/sitemaps";

/* /sitemap.xml: the list of the site's two sitemaps (server/sitemaps.ts) */
export const dynamic = "force-dynamic";

export const GET = () => sitemapIndex();
