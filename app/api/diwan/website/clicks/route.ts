import { langOr } from "@/components/langs";
import { answer } from "@/server/auth";
import { staffRoute } from "@/server/staff";
import { siteClicks } from "@/server/siteVisits";
import { SITE_DEVICES, SITE_PERIODS, type SiteDevice } from "@/components/site/siteVisitRules";

export const dynamic = "force-dynamic";

/* The clicks on one page of the website, for Diwan's heat map: ?page=/pricing&device=desktop&lang=ar&days=30 */
export const GET = staffRoute("shops.read", async (req) => {
  const q = req.nextUrl.searchParams;
  const device = (SITE_DEVICES as readonly string[]).includes(q.get("device") ?? "") ? (q.get("device") as SiteDevice) : "desktop";
  const raw = Number(q.get("days"));
  const days = (SITE_PERIODS as readonly number[]).includes(raw) ? raw : 30;
  const lang = langOr(q.get("lang"));
  return answer({ result: "ok", ...(await siteClicks(q.get("page") ?? "/", device, days, lang)) });
});
