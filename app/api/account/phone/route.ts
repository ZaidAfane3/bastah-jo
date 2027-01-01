import type { NextRequest } from "next/server";
import { answer, currentAccount, guarded, otherAccount, readJson, sameOrigin, signedOut } from "@/server/auth";
import { codeRouteBusy, verifyLang } from "@/server/emailVerify";
import { isLong, typedCode } from "@/server/longCodes";
import { checkPhoneCode, sendPhoneCode, whatsappCodesOn } from "@/server/phoneCheck";

export const dynamic = "force-dynamic";

/* Checking that the account's mobile is its owner's, with a code by WhatsApp (server/phoneCheck.ts): the step after the
   emailed code at sign-up, and the card in Settings. Signed in, for the account's own number only: the page never names one.
   - POST { send: true, lang? }: "ok" with { to } (the number, partly hidden), or { checked: true } when it already is;
     "send-failed" (WhatsApp is down, refused it, or the day's cap is reached), "slow-down", "locked", each with { to }.
   - POST { code }: "ok" with { checked: true }, or "wrong", "expired", "too-many", "locked".
   - "unavailable" while WhatsApp codes are off. Nothing depends on it: the number only stays unchecked. */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (codeRouteBusy(req, "phone")) return answer({ result: "slow-down" }, 429);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (!(await whatsappCodesOn())) return answer({ result: "unavailable" }, 503);
  const body = await readJson(req, 500);
  if (!body) return answer({ result: "invalid" }, 400);

  if (body.send === true) {
    const { sent, to } = await sendPhoneCode(req, a.id, verifyLang(req, body.lang));
    if (sent === "sent") return answer({ result: "ok", to });
    if (sent === "checked") return answer({ result: "ok", checked: true, to });
    if (sent === "slow-down" || sent === "locked") return answer({ result: sent, to }, 429);
    return answer({ result: "send-failed", to }, 502);
  }

  const code = typedCode(body.code);
  if (!code || isLong(code)) return answer({ result: "invalid" }, 400);
  const r = await checkPhoneCode(a.id, code);
  if (r === "ok") return answer({ result: "ok", checked: true });
  return answer({ result: r }, r === "wrong" ? 400 : r === "expired" ? 410 : 429);
});
