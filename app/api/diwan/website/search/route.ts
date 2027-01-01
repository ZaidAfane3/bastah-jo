import { answer } from "@/server/auth";
import { staffRoute } from "@/server/staff";
import { searchReport } from "@/server/searchConsole";
import { SITE_PERIODS } from "@/components/site/siteVisitRules";

export const dynamic = "force-dynamic";

/* Google search's numbers for Diwan > Website visitors (server/searchConsole.ts): ?days=7, 30 or 90 (30 otherwise) */
export const GET = staffRoute("shops.read", async (req) => {
  const raw = Number(req.nextUrl.searchParams.get("days"));
  const days = (SITE_PERIODS as readonly number[]).includes(raw) ? raw : 30;
  return answer({ result: "ok", ...(await searchReport(days)) });
});
