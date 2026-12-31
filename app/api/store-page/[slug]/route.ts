import { NextResponse, type NextRequest } from "next/server";
import { KEPT_HEADERS, variantOfQuery } from "@/components/storeVariant";
import { SLUG_RULE } from "@/components/safe";
import { keptStorePage } from "@/server/keptStorePages";
import { GET as storeExists } from "../../store-exists/[slug]/route";

export const dynamic = "force-dynamic";

/* Only for middleware.ts: a visit to a store's page that others may be asking for too (components/storeVariant.ts). Answers
   the page itself when it is kept (server/keptStorePages.ts), with the headers it is to have in KEPT_HEADERS (its
   type here is plain bytes, so it is compressed once only, on its way to the visitor); else what app/api/store-exists answers, and the
   page is then drawn for this visit as before. The same page anyone gets at /<link name>. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const slug = String((await ctx.params).slug ?? "").toLowerCase();
  const variant = variantOfQuery(req.nextUrl.searchParams);
  if (variant && SLUG_RULE.test(slug)) {
    let page;
    try {
      page = await keptStorePage(slug, variant);
    } catch (e) {
      console.error("[store page]", slug, e);
      return NextResponse.json({ result: "error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (page) return new NextResponse(page.body, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", [KEPT_HEADERS]: page.headers } });
  }
  return storeExists(req, ctx);
}
