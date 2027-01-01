import type { NextRequest } from "next/server";
import { answer, readJson } from "@/server/auth";
import { audit, staffRoute } from "@/server/staff";
import { doneAgain } from "@/server/onceKey";
import { approveIdea, declineIdea, listIdeas } from "@/server/blogIdeas";

export const dynamic = "force-dynamic";

/** { action: "approve" } has Claude write the idea's article (a post awaiting review, in a minute or two);
    { action: "decline" } puts it aside. Answers "ok", "off" (no key), "limit" (today's articles used) or "gone" (already
    decided), with the ideas as they now are. Twice is harmless: a decided idea is not decided again. */
export const PATCH = staffRoute("announce", async (req: NextRequest, me, { params }) => {
  const body = await readJson(req, 1_000);
  const action = body?.action;
  if (!/^\d{1,18}$/.test(params.id) || (action !== "approve" && action !== "decline")) return answer({ result: "bad" }, 400);
  const r = action === "approve" ? await approveIdea(params.id, me.id) : (await declineIdea(params.id, me.id)) ? "ok" : "gone";
  if (r === "ok") await audit(req, me.id, `blog.idea_${action}`, { type: "blog", id: params.id }, null, {});
  return answer({ result: r, ...(await listIdeas()) }, r === "ok" ? 200 : r === "off" ? 409 : r === "limit" ? 429 : 409);
}, doneAgain);
