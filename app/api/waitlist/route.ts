import type { NextRequest } from "next/server";
import { addressBusy, answer, guarded, readJsonOr, reserveTry, sameOrigin, unreadable, visitorIp } from "@/server/auth";
import { formProblems } from "@/server/forms";
import { joinWaitlist, readWaitlistEntry, waitlistOn } from "@/server/waitlist";

export const dynamic = "force-dynamic";

/* A visitor joins the waitlist from the sign-up page while Waitlist mode is on (server/waitlist.ts): POST /api/waitlist
   { name, email, phone?, sells, lang, website, took }, without a session.

   Limits: only from Bastah's own pages, a small body, a few joins an hour from one address and a ceiling for everyone
   together, so a script can't fill the list. Answers: 200 "ok" (also when the email was already on the list, and to a
   script caught by the hidden box, so neither learns anything), 400 "invalid" (with the fields), 403 "forbidden",
   409 "open" (Waitlist mode is off: sign-up is open, the page offers it), 413 "too-big", 429 "slow-down". */

const MAX_BODY = 4_000;
/* joins an hour: from one address, and in all */
const EACH = 5;
const ALL = 300;

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (addressBusy(req, "waitlist", 60)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, MAX_BODY);
  if (!("body" in read)) return unreadable(read.why);
  const wrong = formProblems("waitlist", read.body);
  if (wrong) return answer({ result: "invalid", fields: wrong }, 400);
  if (!(await waitlistOn())) return answer({ result: "open" }, 409);
  const w = readWaitlistEntry(read.body);
  if (w === "trap") return answer({ result: "ok", already: false });
  if ("bad" in w) return answer({ result: "invalid", fields: w.bad }, 400);
  const backEach = reserveTry(`waitlist@visitor:${visitorIp(req)}`, EACH, 60);
  const backAll = backEach && reserveTry("waitlist-all", ALL, 60);
  if (!backAll) {
    backEach?.();
    return answer({ result: "slow-down" }, 429);
  }
  const { already } = await joinWaitlist(w.entry).catch((e: unknown) => {
    backAll();
    backEach?.();
    throw e;
  });
  /* `already`: the email was on the list before (it is updated with what was sent now) */
  return answer({ result: "ok", already });
});
