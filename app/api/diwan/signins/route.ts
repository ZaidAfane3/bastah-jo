import { answer, readJson, tooManyFor } from "@/server/auth";
import { blockedSignIns, liftBlock } from "@/server/signinBlocks";
import { audit, staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** Diwan > Blocked sign-ins (server/signinBlocks.ts). GET: the merchants, staff and addresses that must wait because of
    wrong passwords. POST { type: "shop" | "staff" | "address", id }: lets that one try again at once. Answers "ok",
    "gone" (it no longer waits), "slow-down" (30 an hour for one member) or "invalid". Every lift is in the staff log. */
export const GET = staffRoute("shops.status", async () => answer({ result: "ok", ...(await blockedSignIns()) }));

export const POST = staffRoute("shops.status", async (req, me) => {
  const body = await readJson(req, 1_000);
  const type = body?.type;
  const id = body?.id;
  if ((type !== "shop" && type !== "staff" && type !== "address") || typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) return answer({ result: "invalid" }, 400);
  if (tooManyFor(`signin-lift:${me.id}`, 30, 60)) return answer({ result: "slow-down" }, 429);
  const lifted = await liftBlock(type, id, (l) =>
    audit(req, me.id, "signin.lift", l.target ?? undefined, null, l.target?.type === "shop" ? { store: l.name } : l.target ? { name: l.name } : { address: true }),
  );
  return lifted ? answer({ result: "ok" }) : answer({ result: "gone" }, 409);
});
