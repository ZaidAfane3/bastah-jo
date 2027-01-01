import { SKILL_GUIDE } from "@/components/skillGuide";
import { freeOrdersText } from "@/components/site/freeOrders";
import { websitePlans } from "@/server/websitePlans";

/* https://bastah.co/SKILL.md: the guide an AI app reads to help someone start a Bastah store or connect the one they have
   (components/skillGuide.ts), with Diwan's number of free orders in it. For anyone. Caches keep it for five minutes at most. Open in
   robots.txt before the launch too (app/robots.ts), but never a search result ("noindex"). */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return new Response(freeOrdersText(SKILL_GUIDE, (await websitePlans()).freeOrders), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" } });
}
