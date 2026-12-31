import { AsyncLocalStorage } from "node:async_hooks";

/* The drawing engine (next/og) asks two outside hosts, Google Fonts and jsDelivr, for the letters and emoji our own font
   lacks, with no time limit and without saying how it went:
   - the host never answers: the drawing never ends
   - it can't be reached: the card comes out without those letters as if nothing were wrong (an emoji: not at all)
   - it answers with an error: the engine remembers the error page as "no such letters", or as the emoji, until a restart
   It takes no fetch of its own, so while a card is drawn the global one is answered by `read` below: all of a drawing's
   outside reads together have LIMIT, an error is a failure and not an answer, and the drawing's owner is told. Only calls
   made from inside such a drawing (AsyncLocalStorage) are touched; any other request's go straight to the fetch that was
   there, with what they were given. */

const LIMIT = 3000;
type Reads = { signal: AbortSignal; missed: boolean };
const drawing = new AsyncLocalStorage<Reads>();

async function read(real: typeof fetch, reads: Reads, ...[input, init]: Parameters<typeof fetch>): Promise<Response> {
  /* its first drawing reads its own layout engine this way, from a data: address */
  if (!/^https?:/.test(input instanceof Request ? input.url : String(input))) return real(input, init);
  try {
    const res = await real(input, { ...init, signal: reads.signal });
    /* 404: this emoji has no picture there, today or tomorrow */
    if (!res.ok && res.status !== 404) throw new Error(`answered ${res.status}`);
    /* read whole here: a host can also stop halfway */
    const body = await res.arrayBuffer();
    return new Response(body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "" } });
  } catch (e) {
    reads.missed = true;
    throw e;
  }
}

let ours: typeof fetch | null = null;
function listen() {
  /* once; again only when something replaced it (the dev server does) */
  if (ours && globalThis.fetch === ours) return;
  const real = globalThis.fetch;
  /* with the marks Next leaves on its own */
  ours = Object.assign(((...args: Parameters<typeof fetch>) => {
    const reads = drawing.getStore();
    return reads ? read(real, reads, ...args) : real(...args);
  }) as typeof fetch, real);
  globalThis.fetch = ours;
}

/** Draws with next/og, its outside reads limited in time. missed: one of them failed, so letters may be missing. */
export async function withOutsideLetters<T>(draw: () => Promise<T>): Promise<{ made: T; missed: boolean }> {
  listen();
  const reads: Reads = { signal: AbortSignal.timeout(LIMIT), missed: false };
  const made = await drawing.run(reads, draw);
  return { made, missed: reads.missed };
}
