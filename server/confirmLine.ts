/* New orders of one store confirmed at the same moment (the merchant selects many on the Orders page: one request each).
   They were always done one at a time, under the store's lock, and each read, opened, changed and saved all of the store's
   products again. Now the first goes at once, alone, and the ones that come while it runs wait here and go together, in the
   order they came (server/storeOrders.ts confirmTogether). Whatever that does not answer, all of them when it fails, is done
   alone as before: a failed transaction has changed nothing, and an order that is no longer new is refused ("changed"), so
   none is confirmed twice. */

/** How many go together at most: a customer placing an order in this store waits for them */
export const CONFIRM_AT_ONCE = 25;

type Waiting<T> = { id: string; alone: () => Promise<T>; together: (ids: string[]) => Promise<Map<string, T>>; answer: (r: T | PromiseLike<T>) => void };
const lines = new Map<string, Waiting<unknown>[]>();

export function confirmInLine<T>(store: string, id: string, alone: () => Promise<T>, together: (ids: string[]) => Promise<Map<string, T>>): Promise<T> {
  const line = lines.get(store) as Waiting<T>[] | undefined;
  if (line) return new Promise((answer) => line.push({ id, alone, together, answer }));
  const waiting: Waiting<T>[] = [];
  lines.set(store, waiting as Waiting<unknown>[]);
  const first = alone();
  const next = () => goOn(store, waiting);
  first.then(next, next);
  return first;
}

async function goOn<T>(store: string, waiting: Waiting<T>[]): Promise<void> {
  while (waiting.length) {
    const part = waiting.splice(0, CONFIRM_AT_ONCE);
    let done = new Map<string, T>();
    if (part.length > 1)
      try {
        done = await part[0].together(part.map((w) => w.id));
      } catch (e) {
        console.error("[orders] confirming together failed, each is done alone:", (e as Error)?.message ?? e);
      }
    await Promise.allSettled(
      part.map((w) => {
        const r = done.get(w.id);
        /* the same order asked twice: the second is told what it finds now */
        done.delete(w.id);
        const answer = r === undefined ? w.alone() : Promise.resolve(r);
        w.answer(answer);
        return answer;
      }),
    );
  }
  lines.delete(store);
}
