import type { NextRequest } from "next/server";
import { addressBusy, answer, guarded, readJsonOr, sameOrigin, tooManyFor, unreadable } from "@/server/auth";
import { currentShopper, otherShopper } from "@/server/shoppers";
import { rateOrder } from "@/server/storeRatings";

export const dynamic = "force-dynamic";

/* «قيّم طلبك» / "Rate your order": POST /api/shopper/rating { key, stars, text, show } rates one of the signed-in shopper's
   delivered orders, or rates it again (server/storeRatings.ts rateOrder: the order is found among his own, by his
   email's fingerprint). `show`: it may be on the store's page, with his first name and city only (his account page no
   longer asks: 27 Dec 2026). { key, remove: true }
   deletes his rating; an order no longer delivered takes only `show` for the rating he gave (he can always hide it):
   "shown-only". Every answer about his order carries its `status` now and its `rating` as saved (server/storeRatings.ts
   RateAnswer), so his account shows what was really kept. 401 without a session, 404 "none" for an order that is not his,
   409 "not-delivered" for an order not delivered that he never rated, 409 "other-account" when `account` (the page's tag)
   is not the shopper signed in now. */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (addressBusy(req, "shopper-save")) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 4_000);
  if (!("body" in read)) return unreadable(read.why);
  const me = await currentShopper(req);
  if (!me) return answer({ result: "signed-out" }, 401);
  if (tooManyFor(`shopper-save:${me.id}`, 30, 15)) return answer({ result: "slow-down" }, 429);
  if (otherShopper(me, read.body.account)) return answer({ result: "other-account" }, 409);
  const r = await rateOrder(me, read.body);
  return answer(r, r.result === "ok" || r.result === "shown-only" ? 200 : r.result === "invalid" ? 400 : r.result === "none" ? 404 : 409);
});
