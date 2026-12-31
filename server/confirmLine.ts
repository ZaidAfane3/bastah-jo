/* New orders of one store confirmed at the same moment (the merchant selects many on the Orders page: one request each).
   They were always done one at a time, under the store's lock, and each read, opened, changed and saved all of the store's
   products again. Now the first goes at once, alone, and the ones that come while it runs wait here and go together, in the
   order they came (server/storeOrders.ts confirmTogether). Whatever that does not answer, all of them when it fails, is done
   alone as before: a failed transaction has changed nothing, and an order that is no longer new is refused ("changed"), so
   none is confirmed twice.
   Nobody waits here without an end. A database connection can go silent (no answer, no error), and what waits on it is
   never answered: the line goes on without it after LINE_WAIT_MS, and one that has waited that long gets an error with
   nothing done, as it did when each waited for the store's lock. Going on early is safe: that lock still lets one
   change in at a time. */

/** How many go together at most: a customer placing an order in this store waits for them */
export const CONFIRM_AT_ONCE = 25;

/** How long the line waits for the ones in front, and one of them for its turn (as server/storeLine.ts) */
export const LINE_WAIT_MS = 30_000;

/** What `p` gives, or an error when that takes longer than `ms` */
export function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error("no answer in time")), ms)));
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/* `together` answers or fails in a limited time by itself (confirmTogether) */
type Waiting<T> = { id: string; alone: () => Promise<T>; together: (ids: string[]) => Promise<Map<string, T>>; answer: (r: T | PromiseLike<T>) => void; taken: () => void };
const lines = new Map<string, Waiting<unknown>[]>();

export function confirmInLine<T>(store: string, id: string, alone: () => Promise<T>, together: (ids: string[]) => Promise<Map<string, T>>): Promise<T> {
  const line = lines.get(store) as Waiting<T>[] | undefined;
  if (line)
    return new Promise((resolve, reject) => {
      const me: Waiting<T> = { id, alone, together, answer: resolve, taken: () => clearTimeout(timer) };
      const timer = setTimeout(() => {
        line.splice(line.indexOf(me), 1);
        reject(new Error("waited too long for this store's other orders"));
      }, LINE_WAIT_MS);
      line.push(me);
    });
  const waiting: Waiting<T>[] = [];
  lines.set(store, waiting as Waiting<unknown>[]);
  const first = alone();
  const next = () => goOn(store, waiting);
  within(first, LINE_WAIT_MS).then(next, next);
  return first;
}

async function goOn<T>(store: string, waiting: Waiting<T>[]): Promise<void> {
  while (waiting.length) {
    const part = waiting.splice(0, CONFIRM_AT_ONCE);
    for (const w of part) w.taken();
    let done = new Map<string, T>();
    if (part.length > 1)
      try {
        done = await part[0].together(part.map((w) => w.id));
      } catch (e) {
        console.error("[orders] confirming together failed, each is done alone:", (e as Error)?.message ?? e);
      }
    const answers = Promise.allSettled(
      part.map((w) => {
        const r = done.get(w.id);
        /* the same order asked twice: the second is told what it finds now */
        done.delete(w.id);
        const answer = r === undefined ? w.alone() : Promise.resolve(r);
        w.answer(answer);
        return answer;
      }),
    );
    await within(answers, LINE_WAIT_MS).catch(() => {});
  }
  lines.delete(store);
}
