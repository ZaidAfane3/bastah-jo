import { phoneCodesByEmail } from "@/server/sendCode";
import { randomInt } from "node:crypto";
import type { NextRequest } from "next/server";
import { answer, guarded, readJson, sameOrigin, tooMany } from "@/server/auth";
import { formOk } from "@/server/forms";
import { whatsappCodesOn } from "@/server/phoneCheck";
import { canSendTo, codeLang, contactOf, requestCode, SEND_PER_IP } from "@/server/passwordReset";

export const dynamic = "force-dynamic";

/* Forgot password, step 1: { contact, lang, by? } (the email or Jordan mobile of the account; the language of the message).
   Answers:
   - by: "whatsapp" asks for it on WhatsApp, where that is on (else it is read as email): it goes there only for an account
     whose number is checked, and to the account's email otherwise. The answer is via: "whatsapp" in every case, and never
     says which; via: "email" when it is a long code, which only goes by email;
   - "sent" (200): the same whether that email or mobile has an account or not ("If this email or number has an account,
     we sent a code"), after about the same wait, so nobody can test which ones have one. long: true when it is a long
     code of letters and digits, sent once an hour at most, because many were asked for (server/passwordReset.ts);
   - "slow-down" (429): 10 requests from this address in an hour. Never because of what other connections asked for, so a
     stranger can't keep the owner's reset closed;
   - "no-sender" (503): nothing can send codes yet (production without an email/SMS provider, server/sendCode.ts);
   - "invalid" (400): neither an email nor a Jordan mobile. */

/* every "sent" takes at least this long, plus a little at random */
const MIN_MS = 450;

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "reset-send", SEND_PER_IP.max, SEND_PER_IP.minutes)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, 1_000);
  if (!formOk("resetRequest", body)) return answer({ result: "invalid" }, 400);
  const c = contactOf(body?.contact);
  if (!c) return answer({ result: "invalid" }, 400);
  /* decided by the kind of contact only, never by the account */
  if (!canSendTo(c)) return answer({ result: "no-sender" }, 503);
  const until = Date.now() + MIN_MS + randomInt(150);
  const byWhatsApp = body?.by === "whatsapp" && (await whatsappCodesOn());
  const { long } = await requestCode(req, c, codeLang(body?.lang), byWhatsApp);
  const left = until - Date.now();
  if (left > 0) await new Promise((r) => setTimeout(r, left));
  if (byWhatsApp) return answer({ result: "sent", long, via: long ? "email" : "whatsapp" });
  /* a mobile typed while codes go by email: the page says to look in the account's email */
  return answer({ result: "sent", long, ...(c.channel === "phone" && phoneCodesByEmail() ? { via: "email" } : {}) });
});
