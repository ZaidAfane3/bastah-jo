import { after } from "next/server";

/* Work a request starts and doesn't wait for (the email of an order just placed, a sign-in code): on a deploy the
   server stops as soon as its requests are answered, which would cut it off. Given to Next's after(), Next finishes it
   before it lets the server stop (Docker still ends the server 10 s after asking it to). Only for work that nothing
   takes up again after a restart, never for a long line of work (a campaign, a sweep): those carry on from the
   database, and would only hold the deploy up. Changes nothing while the server runs. */

/** Has a stopping server wait for `work`, which already deals with its own failure. Never throws. */
export function untilDone(work: Promise<unknown>): void {
  try {
    after(work.catch(() => {}));
  } catch {
    /* not started by a request (a sweep, a test), or the server is past waiting: it goes on by itself, as it always did */
  }
}
