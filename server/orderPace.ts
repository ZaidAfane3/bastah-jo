import { resendTurn } from "./resendPace";

/* How fast the orders' emails (server/orderMail.ts) go to Resend: one every PACE_MS with all other bulk email
   (server/resendPace.ts), or one every QUICK_MS while Resend itself says there is plenty of room. Each of its answers
   says how many requests Bastah may make in a second, and how many are left of them for everyone (its headers
   ratelimit-limit, ratelimit-remaining and ratelimit-reset), sign-in codes and other servers of Bastah counted too.
   Only the wait changes: each email still goes alone, under its own key, after the one before it was answered.
   On any doubt it is the slow way: no such headers, a smaller limit, one that isn't by the second, a refusal, no answer,
   or nothing heard for a while. */

/** The wait between two orders' emails while there is room: at most half of ENOUGH, all lines together */
export const QUICK_MS = 200;
/* the least requests a second Resend must allow for the quick way */
const ENOUGH = 10;
/* fewer left than this in this second: they are for sign-in codes and new orders, and the next one waits for another */
const SPARE = 4;
/* how long what Resend said is trusted */
const FRESH_MS = 5_000;

/* on globalThis, as resendPace's: one for the server */
const g = globalThis as typeof globalThis & { dukkanOrderPace?: { next: number; quickUntil: number } };
const pace = (g.dukkanOrderPace ??= { next: 0, quickUntil: 0 });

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
  if (left < SPARE) pace.next = Math.max(pace.next, now + 1_000);
}

/** Waits for the next order email's turn. Call it right before each. */
export async function orderTurn(): Promise<void> {
  const now = Date.now();
  if (now >= pace.quickUntil) return resendTurn();
  const at = Math.max(now, pace.next);
  pace.next = at + QUICK_MS;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}
