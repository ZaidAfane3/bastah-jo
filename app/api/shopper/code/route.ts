import type { NextRequest } from "next/server";
import { inboxKey, visitorEmail } from "@/components/safeOrder";
import { answer, guarded, readJsonOr, reserveTry, sameOrigin, tooMany, tooManyFor, unreadable, visitorIp } from "@/server/auth";
import { shopperCodeEmail } from "@/server/emailWords";
import { CODE_MINUTES, oneAtATime, RESEND_SECONDS, sendCodeOrLong, sendCodeTo, verifyLang } from "@/server/emailVerify";
import { formOk } from "@/server/forms";
import { LONG_LEFT, LONG_MINUTES } from "@/server/longCodes";
import { canSendCode } from "@/server/sendCode";
import { longShopperRef, shopperByEmail, shopperKey, shopperRef } from "@/server/shoppers";
import { untilDone } from "@/server/untilDone";

export const dynamic = "force-dynamic";

/* A shopper asks for his sign-in code: POST /api/shopper/code { email, lang } (server/shoppers.ts). The code goes to his
   email (on the dev server, to its console), and only when that email has an account (an order on a Bastah store). The
   answer never says whether it has one: "sent" either way, at once (the account is always looked up and the email is sent
   without waiting for it, so the time taken says nothing either), and the limits here count every request, account or not.
   Limits: Bastah's own pages only (sameOrigin), a small body, per visitor 60 an hour (many shoppers
   share one carrier's address); per email and visitor 3 in 15
   minutes and 8 an hour ("slow-down": only that visitor's own requests used them). Nothing here refuses the shopper for
   what others asked: one mailbox gets A_DAY 6-digit codes a day at most, A_DAY_EACH of them for one connection, and past
   those a long code goes instead, once an hour at most (server/emailVerify.ts sendCodeOrLong). The mailbox is counted
   however its address is written (safeOrder.ts inboxKey: name+1@gmail.com and n.ame@gmail.com are name@gmail.com), as a
   stranger's orders can make an account for each; the code itself is only for the address asked for. Long codes are held
   per mailbox too, except for an address whose owner signed in before: that one keeps its own, so a stranger's
   made-up ones can't use up his. The page takes either, and the answer never says which. Then server/emailVerify.ts's
   caps on codes really sent, per email AND connection (CODE_LIMITS "shopper-login", SEND_PER_REF), and its one-a-minute
   rule per email and connection.
   Answers: 200 "sent" (with the seconds before a new code can be asked for), 400 "invalid" (not an email),
   403 "forbidden", 413 "too-big", 429 "slow-down", 503 "off" (no way to send codes on this server). */

const A_DAY = 20;
const A_DAY_EACH = 8;

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const read = await readJsonOr(req, 1_000);
  if (!("body" in read)) return unreadable(read.why);
  if (tooMany(req, "shopper-code", 60, 60)) return answer({ result: "slow-down" }, 429);
  if (!formOk("shopperCode", read.body)) return answer({ result: "invalid" }, 400);
  const email = visitorEmail(read.body.email);
  if (!email) return answer({ result: "invalid" }, 400);
  if (!canSendCode("email")) return answer({ result: "off" }, 503);
  const h = shopperKey(email);
  /* each list counted in full on every request (|| would stop counting at the first one over) */
  const mine = [tooManyFor(`shopper-code-mine-15:${h}|${visitorIp(req)}`, 3, 15), tooManyFor(`shopper-code-mine-60:${h}|${visitorIp(req)}`, 8, 60)];
  if (mine.some(Boolean)) return answer({ result: "slow-down" }, 429);
  const account = await shopperByEmail(email);
  if (account) {
    const lang = verifyLang(req, read.body.lang);
    const inbox = shopperKey(inboxKey(email));
    /* one mailbox's presses one after the other: a try is handed back (nothing sent, or the code of the last minute is still
       good) before the next press counts its own */
    untilDone(oneAtATime(`shopper-code:${inbox}`, async () => {
      const each = reserveTry(`shopper-code-each:${inbox}|${visitorIp(req)}`, A_DAY_EACH, 24 * 60);
      const all = each && reserveTry(`shopper-code-day:${inbox}`, A_DAY, 24 * 60);
      const note: { reused?: boolean } = {};
      let hold: (() => void) | null = null;
      const short = async () => {
        const r = all ? await sendCodeTo(req, "shopper-login", shopperRef(email), { by: "email", to: email }, lang, "", shopperCodeEmail(lang, CODE_MINUTES), note) : ("slow-down" as const);
        if (r !== "slow-down" || account.known) return r;
        /* a long one is next: not when this mailbox had its one of the hour ("failed" sends nothing) */
        hold = reserveTry(`shopper-code-long:${inbox}`, 1, LONG_MINUTES - LONG_LEFT);
        return hold ? r : ("failed" as const);
      };
      const { sent, long } = await sendCodeOrLong(req, "shopper-login", short, longShopperRef(email), email, lang, shopperCodeEmail(lang, LONG_MINUTES));
      if (sent !== "sent") (hold as (() => void) | null)?.();
      if (sent !== "sent" || long || note.reused) {
        all?.();
        each?.();
      }
    }).catch((e) => console.error("[shopper] a sign-in code could not be sent:", (e as Error)?.message ?? "error")));
  }
  return answer({ result: "sent", resend: RESEND_SECONDS });
});
