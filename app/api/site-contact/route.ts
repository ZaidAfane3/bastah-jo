import type { NextRequest } from "next/server";
import { addressBusy, answer, guarded, readJsonOr, reserveTry, sameOrigin, unreadable, visitorIp } from "@/server/auth";
import { formProblems } from "@/server/forms";
import { onceByKey, requestKey } from "@/server/onceKey";
import { readSiteMessage, sendSiteMessage } from "@/server/siteContact";

export const dynamic = "force-dynamic";

/* A visitor writes to Bastah's team from the website's Contact page: POST /api/site-contact
   { name, email, message, lang, website, took }, without a session. server/siteContact.ts emails it to the team.

   Limits: only from Bastah's own pages (sameOrigin), a small body, a few messages an hour from one address, and a ceiling
   for everyone together, so a flood can't use up the emails the sign-in codes need. Only messages really sent count.
   Answers: 200 "ok", 400 "invalid" (with the fields), 403 "forbidden", 413 "too-big", 429 "slow-down", 503 "not-sent"
   (email is off, or Resend did not take it). */

const MAX_BODY = 6_000;
/* messages an hour: from one address, and in all */
const EACH = 5;
const ALL = 30;

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (addressBusy(req, "site-contact", 60)) return answer({ result: "slow-down" }, 429);
  return onceByKey("visitor", req, async () => {
    const read = await readJsonOr(req, MAX_BODY);
    if (!("body" in read)) return unreadable(read.why);
    const wrong = formProblems("siteContact", read.body);
    if (wrong) return answer({ result: "invalid", fields: wrong }, 400);
    const m = readSiteMessage(read.body);
    /* a script is answered as if sent, so it learns nothing */
    if (m === "trap") return answer({ result: "ok" });
    if ("bad" in m) return answer({ result: "invalid", fields: m.bad }, 400);
    const backEach = reserveTry(`site-contact@visitor:${visitorIp(req)}`, EACH, 60);
    const backAll = backEach && reserveTry("site-contact-all", ALL, 60);
    let sent = false;
    try {
      if (!backAll) return answer({ result: "slow-down" }, 429);
      sent = await sendSiteMessage(m.message, requestKey(req));
      return sent ? answer({ result: "ok" }) : answer({ result: "not-sent" }, 503);
    } finally {
      if (!sent) {
        backAll?.();
        backEach?.();
      }
    }
  });
});
