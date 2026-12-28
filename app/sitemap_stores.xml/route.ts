import { storesSitemap } from "@/server/sitemaps";

/* /sitemap_stores.xml: the live stores (server/sitemaps.ts) */
export const dynamic = "force-dynamic";

export const GET = () => storesSitemap();
