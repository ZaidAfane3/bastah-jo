import { skillGuide } from "@/components/skillGuide";
import { readSetting } from "@/server/settings";

/* https://bastah.co/SKILL.md: the guide an AI app reads to help someone start a Bastah store or connect the one they have
   (components/skillGuide.ts). For anyone. Connecting is in it only while Diwan's "Bastah in Claude" is on, so it is
   written on each visit and kept by caches for five minutes at most. */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  let on = false;
  let kept = "public, max-age=300";
  try {
    on = (await readSetting("claude_connect")).on;
  } catch {
    /* the switch can't be read just now: the guide as when it is off, and no cache keeps that */
    kept = "no-store";
  }
  return new Response(skillGuide(on), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": kept } });
}
