import { availableParallelism } from "node:os";

/* A password check (scrypt, server/auth.ts) keeps one processor core and one thread of Node's thread pool busy for about
   0.1 s, on purpose. The same few threads compress every page and answer before it is sent, and take jobs in the order
   they came: in a rush of sign-ins each page of every store waited, more than once, behind all the passwords. So only a
   few are checked at once and the rest wait here, outside the pool, in the order they came.
   The line changes when a password is checked, never whether:
   - nobody is turned away or timed out, however long it is. The thread pool's own line had no end either, and a try is
     counted as wrong before its check (signInTries): refusing here would let a flood of made-up sign-ins lock out
     someone who types the right password. What bounds the line is the limits on tries, looked at before it;
   - a visitor who closed the page keeps his place, so a right password still clears the try counted for it;
   - every password waits in the same line, for an account that exists or not, so the wait tells nothing. */

/** How many passwords are checked at once: half the cores, and never more than half the pool's threads, so the pages
    keep the rest; at least one */
export const passwordsAtOnce = (cores: number, threads: number) => Math.max(1, Math.floor(Math.min(cores, threads) / 2));

/** A line in which at most `max` works run at once, first come first served */
export function lineOf(max: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (running < max) running++;
    else await new Promise<void>((go) => waiting.push(go));
    try {
      return await work();
    } finally {
      /* its place goes straight to the next one, also after an error: nobody who comes meanwhile gets in before */
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

/* UV_THREADPOOL_SIZE is set in the Dockerfile; Node has 4 threads without it. On globalThis, as the database pool is
   (server/db.ts): one line for all the routes, which are bundled apart. */
const g = globalThis as { __bastahPasswordLine?: ReturnType<typeof lineOf> };
/** Runs one password check when its turn comes */
export const inPasswordLine = (g.__bastahPasswordLine ??= lineOf(passwordsAtOnce(availableParallelism(), Number(process.env.UV_THREADPOOL_SIZE) || 4)));
