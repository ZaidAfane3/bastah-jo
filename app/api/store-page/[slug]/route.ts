import { NextResponse, type NextRequest } from "next/server";
import { PAGE_HEADERS, variantOfQuery } from "@/components/storeVariant";
import { SLUG_RULE } from "@/components/safe";
import { sharedStorePage } from "@/server/sharedStorePages";

export const dynamic = "force-dynamic";

/* Only for middleware.ts: a store's page that another visitor asked for in the same moment (server/sharedStorePages.ts), with
   the headers it is to have in PAGE_HEADERS. Its type here is plain bytes, so it is compressed once only, on its way to the
   visitor. 204: none to share, the page is drawn for this visit. The same page anyone gets at /<link name>. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const slug = String((await ctx.params).slug ?? "").toLowerCase();
  const variant = variantOfQuery(req.nextUrl.searchParams);
  const page = variant && SLUG_RULE.test(slug) ? await sharedStorePage(slug, variant) : null;
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  return page ? new NextResponse(page.body, { headers: { ...headers, "Content-Type": "application/octet-stream", [PAGE_HEADERS]: page.headers } }) : new NextResponse(null, { status: 204, headers });
}
