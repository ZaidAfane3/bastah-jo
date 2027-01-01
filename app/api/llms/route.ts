import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { freeOrdersText } from "@/components/site/freeOrders";
import { websitePlans } from "@/server/websitePlans";

/* https://bastah.co/llms.txt (next.config.mjs leads here): public/llms.txt, with Diwan's number of free orders in it.
   For anyone. Caches keep it for five minutes at most, as /SKILL.md. */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const [text, plans] = await Promise.all([readFile(join(process.cwd(), "public", "llms.txt"), "utf8"), websitePlans()]);
  return new Response(freeOrdersText(text, plans.freeOrders), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
