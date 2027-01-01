import { PACE_MS, resendTurn } from "./resendPace";

/* How fast the orders' emails (server/orderMail.ts) go to Resend: one every PACE_MS with all other bulk email
   (server/resendPace.ts), or one every QUICK_MS while Resend itself says there is plenty of room. Each of its answers
   says how many requests Bastah may make in a second, and how many are left of them for everyone (its headers
   ratelimit-limit, ratelimit-remaining and ratelimit-reset), sign-in codes and other servers of Bastah counted too.
   Only the wait changes: each email still goes alone, under its own key, after the one before it was answered.
   On any doubt it is the slow way: no such headers, a smaller limit, one that isn't by the second, a refusal, no answer,
   or nothing heard for a while. And while this server sends emails that wait for no turn (sign-in codes, new orders),
   the orders' emails give way to them: the slow way until CALM_MS after the last one. */

/** The wait between two orders' emails while there is room: two a second, all lines together, so about eight of ENOUGH
    stay for sign-in codes and new orders (owner, 1 Jan 2027) */
export const QUICK_MS = 500;
/* the least requests a second Resend must allow for the quick way */
const ENOUGH = 10;
/* fewer left than this in this second: they are for sign-in codes and new orders, and the next one waits for another */
const SPARE = 4;
/* how long what Resend said is trusted */
const FRESH_MS = 5_000;

/* how long after an email that waited for no turn the quick way starts again */
const CALM_MS = 2_000;

/* on globalThis, as resendPace's: one for the server */
const g = globalThis as typeof globalThis & { dukkanOrderPace?: { last: number; notBefore: number; quickUntil: number; calmAt: number; line: Promise<void> } };
const pace = (g.dukkanOrderPace ??= { last: 0, notBefore: 0, quickUntil: 0, calmAt: 0, line: Promise.resolve() });

/** What Resend's answer to an order's email says of the room there is; null: it was refused, or none came */
export function orderHeard(h: Headers | null): void {
  const said = (name: string) => {
    const v = h?.get(name)?.trim() ?? "";
    return /^\d{1,6}$/.test(v) ? Number(v) : NaN;
  };
  const left = said("ratelimit-remaining");
  if (!(said("ratelimit-limit") >= ENOUGH && said("ratelimit-reset") <= 1 && left >= 0)) return void (pace.quickUntil = 0);
  const now = Date.now();
  pace.quickUntil = now + FRESH_MS;
  if (left < SPARE) pace.notBefore = now + 1_000;
}

/** An email that waits for no turn is going: the orders' emails give way to it */
export const giveWay = (): void => void (pace.calmAt = Date.now() + CALM_MS);

/** Waits for the next order email's turn. Call it right before each. One at a time, all lines together: whether it is
    quick or slow is looked at when it goes, not when it was asked for, so one that waits gives way too. */
export function orderTurn(): Promise<void> {
  const mine = pace.line.then(async () => {
    for (;;) {
      const now = Date.now();
      const quick = now < pace.quickUntil && now >= pace.calmAt;
      const at = quick ? Math.max(pace.last + QUICK_MS, pace.notBefore) : pace.last + PACE_MS;
      if (now < at) await new Promise((r) => setTimeout(r, at - now));
      else if (quick) break;
      else {
        await resendTurn();
        break;
      }
    }
    pace.last = Date.now();
  });
  pace.line = mine;
  return mine;
}
