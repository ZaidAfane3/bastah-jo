import { NextResponse, type NextRequest } from "next/server";
import { addressBusy, readJson, sameOrigin } from "@/server/auth";
import { STAFF_COOKIE } from "@/server/staff";
import { isBot, isPrefetch } from "@/server/storeVisits";
import { recordSiteLeave, recordSiteView } from "@/server/siteVisits";

export const dynamic = "force-dynamic";

/* A visitor opened, or is leaving, a page of Bastah's own website: POST /api/public/site/visit, sent by the page in the
   visitor's browser (components/site/siteVisit.ts) without a session. server/siteVisits.ts decides what is kept and keeps
   nothing that names the visitor.

   Not counted: requests from other sites, programs (search engines, link previews, scripts), prefetches, Bastah's staff
   (a Diwan cookie in the browser), a body over a few thousand characters, and more than a person could send. Whatever
   happens the answer is the same quick, empty 204. */

const MAX_BODY = 4000;
const done = () => new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  try {
    if (!sameOrigin(req) || isPrefetch(req) || isBot(req.headers.get("user-agent") ?? "")) return done();
    if (req.cookies.get(STAFF_COOKIE)?.value) return done();
    /* a person opens far fewer pages than this: each page sends one view and a leave or two */
    if (addressBusy(req, "site-visit", 600, 10)) return done();
    const body = await readJson(req, MAX_BODY);
    if (!body) return done();
    /* saved after the answer has gone: the page is never held up by the database */
    void (body.t === "leave" ? recordSiteLeave(body) : recordSiteView(req, body)).catch((e) => console.error("[site visit]", e));
  } catch (e) {
    console.error("[site visit]", e);
  }
  return done();
}
