import type { NextRequest } from "next/server";
import { visitorEmail } from "@/components/safeOrder";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, tooManyFor, unreadable, visitorIp } from "@/server/auth";
import { formOk } from "@/server/forms";
import { checkCodeOrLong } from "@/server/emailVerify";
import { typedCode } from "@/server/longCodes";
import { longShopperRef, shopperByEmail, shopperKey, shopperRef, startShopperSession } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* A shopper types his code: POST /api/shopper/verify { email, code }. The right code signs this browser in to his account
   (server/shoppers.ts startShopperSession: an http-only cookie for the whole site).
   Every wrong answer is the same "wrong", whatever the reason (a wrong code, one that ran out, no code sent, no account,
   the code's tries used up, locked): a stranger trying addresses learns nothing about which emails have an account.
   Limits, counted on every try: per visitor 200 an hour (many
   shoppers share one carrier's address); per email and visitor 8 in 15 minutes; and server/emailVerify.ts's
   own (10 wrong an hour per email and visitor, then locked; each code 5 tries per connection, and 10 for all the
   connections that didn't ask for it together). Nothing counts an email's tries from everyone in a way that reaches the
   shopper: the connection that asked for the code keeps its 5 tries on it whatever strangers type. Guessing stays out
   of reach: a code takes 15 guesses at most (1 in about 67,000), and each code also goes to the shopper's own mailbox. A long code
   (server/longCodes.ts) can't be guessed.
   Answers: 200 "ok", 400 "invalid", 401 "wrong", 403 "forbidden", 413 "too-big", 429 "slow-down". */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const read = await readJsonOr(req, 1_000);
  if (!("body" in read)) return unreadable(read.why);
  if (tooMany(req, "shopper-verify", 200, 60)) return answer({ result: "slow-down" }, 429);
  if (!formOk("shopperVerify", read.body)) return answer({ result: "invalid" }, 400);
  const email = visitorEmail(read.body.email);
  const code = typedCode(read.body.code);
  if (!email || !code) return answer({ result: "invalid" }, 400);
  if (tooManyFor(`shopper-verify:${shopperKey(email)}|${visitorIp(req)}`, 8, 15)) return answer({ result: "slow-down" }, 429);
  const checked = await checkCodeOrLong(shopperRef(email), longShopperRef(email), code);
  if (checked.result !== "ok") return answer({ result: "wrong" }, 401);
  const account = await shopperByEmail(email);
  if (!account) return answer({ result: "wrong" }, 401);
  const res = answer({ result: "ok" });
  await startShopperSession(res, req, account.id);
  return res;
});
