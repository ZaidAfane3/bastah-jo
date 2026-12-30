import { NextResponse, type NextRequest } from "next/server";
import { storeForHost } from "@/server/customDomains";

export const dynamic = "force-dynamic";

/* Only for middleware.ts: the store a merchant's own domain opens (server/customDomains.ts storeForHost).
     200 { slug, host }      its link name, and the host it is served at
     404 { result: "none" }  no store's working domain, or its store is suspended
   It says nothing opening the domain does not already say. */
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(req: NextRequest) {
  try {
    const store = await storeForHost(req.nextUrl.searchParams.get("host")?.slice(0, 260) ?? "");
    return store ? NextResponse.json(store, { headers }) : NextResponse.json({ result: "none" }, { status: 404, headers });
  } catch (e) {
    console.error("[store host]", (e as Error)?.message ?? e);
    return NextResponse.json({ result: "error" }, { status: 503, headers });
  }
}
