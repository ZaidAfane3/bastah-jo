import type { NextRequest } from "next/server";
import { answer } from "@/server/auth";
import { audit, staffRoute } from "@/server/staff";
import { doneAgain } from "@/server/onceKey";
import { listIdeas, suggestIdeas } from "@/server/blogIdeas";

export const dynamic = "force-dynamic";

/* The blog's suggestions by Claude (server/blogIdeas.ts), in Diwan's Website blog page */

/** The ideas, whether Claude is set up, when the next come by themselves, and what today's limits leave */
export const GET = staffRoute("announce", async () => answer({ result: "ok", ...(await listIdeas()) }));

/** Five new titles now. Answers "ok", "off" (no key), "limit" (today's suggestions used), "busy" (already asking) or
    "failed" (Claude didn't answer). Waits for Claude: up to about a minute. */
export const POST = staffRoute("announce", async (req: NextRequest, me) => {
  const r = await suggestIdeas(false);
  if (r === "ok") await audit(req, me.id, "blog.ideas", { type: "blog", id: "ideas" }, null, {});
  return answer({ result: r, ...(await listIdeas()) }, r === "ok" ? 200 : r === "off" ? 409 : r === "limit" || r === "busy" ? 429 : 502);
}, doneAgain);
