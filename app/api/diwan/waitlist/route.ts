import { answer, readJson, tooManyFor } from "@/server/auth";
import { audit, staffRoute } from "@/server/staff";
import { listWaitlist, markTold, removeFromWaitlist, waitlistOn } from "@/server/waitlist";

export const dynamic = "force-dynamic";

/** Diwan > Waitlist (server/waitlist.ts). GET ?q=&told=yes|no: who joined, newest first, with how many there are in all
    and how many were told, and whether Waitlist mode is on. POST { id, told: boolean }: marks one as told that Bastah is
    open, or not. DELETE { id }: takes one off the list for good (in the staff log, without their details). Answers "ok",
    "gone" (no such row), "slow-down" (60 an hour for one member) or "invalid". */
export const GET = staffRoute("shops.read", async (req) => answer({ result: "ok", on: await waitlistOn(), ...(await listWaitlist(req.nextUrl.searchParams)) }));

export const POST = staffRoute("shops.read", async (req) => {
  const body = await readJson(req, 1_000);
  const id = body?.id;
  if (typeof id !== "string" || typeof body?.told !== "boolean") return answer({ result: "invalid" }, 400);
  return (await markTold(id, body.told)) ? answer({ result: "ok" }) : answer({ result: "gone" }, 404);
});

export const DELETE = staffRoute("shops.read", async (req, me) => {
  const body = await readJson(req, 1_000);
  const id = body?.id;
  if (typeof id !== "string") return answer({ result: "invalid" }, 400);
  if (tooManyFor(`waitlist-remove:${me.id}`, 60, 60)) return answer({ result: "slow-down" }, 429);
  if (!(await removeFromWaitlist(id))) return answer({ result: "gone" }, 404);
  await audit(req, me.id, "waitlist.remove", { type: "waitlist", id });
  return answer({ result: "ok" });
});
