import type { NextRequest } from "next/server";
import { PASSWORD } from "@/components/safe";
import { answer, checkPassword, currentAccount, guarded, otherAccount, readJson, sameOrigin, signedOut, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { codeRouteBusy, verifyLang } from "@/server/emailVerify";
import { isLong, typedCode } from "@/server/longCodes";
import { checkPhoneCode, sendPhoneCode, whatsappCodesOn } from "@/server/phoneCheck";

export const dynamic = "force-dynamic";

/* Checking that the account's mobile is its owner's, with a code by WhatsApp (server/phoneCheck.ts): the step after the
   emailed code at sign-up, and the card in Settings. Signed in, for the account's own number only: the page never names one.
   - POST { send: true, password?, lang? }: "ok" with { to } (the number, partly hidden), or { checked: true } when it
     already is; "send-failed" (WhatsApp is down, refused it, or the day's cap is reached), "slow-down", "locked", each with
     { to }. The account's password comes first: "password-needed", "wrong-password", or "slow-down" without { to } after too
     many tries (one count with the other checks of it in a session). Only an account made within the last hour may leave it
     out: that is the sign-up's own step, which has just asked for it. The database's clock says so, never the page. No
     code exists without this, so typing one asks for nothing more.
   - POST { code }: "ok" with { checked: true }, or "wrong", "expired", "too-many", "locked".
   - "unavailable" while WhatsApp codes are off. Nothing depends on it: the number only stays unchecked. */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (codeRouteBusy(req, "phone")) return answer({ result: "slow-down" }, 429);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (!(await whatsappCodesOn())) return answer({ result: "unavailable" }, 503);
  const body = await readJson(req, 1_000);
  if (!body) return answer({ result: "invalid" }, 400);

  if (body.send === true) {
    const refused = await passwordFirst(a.id, body.password);
    if (refused) return refused;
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

/* the refusal, or null: the password is right, or needn't be asked */
async function passwordFirst(id: string, password: unknown) {
  const { rows } = await (await db()).query(`SELECT password_hash, created_at > now() - interval '1 hour' AS fresh FROM accounts WHERE id = $1`, [id]);
  const typed = typeof password === "string" && password !== "";
  if (!typed && rows[0]?.fresh === true) return null;
  if (!typed) return answer({ result: "password-needed" }, 403);
  if (tooManyFor(`account-password:${id}`, 10, 15)) return answer({ result: "slow-down" }, 429);
  return rows[0] && password.length <= PASSWORD.max && (await checkPassword(password, rows[0].password_hash)) ? null : answer({ result: "wrong-password" }, 403);
}
