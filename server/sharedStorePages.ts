import { drawnWith, variantQuery, type StoreVariant } from "@/components/storeVariant";
import { STORE_HOST } from "@/components/customDomain";

/* Visitors who open the same store page at the same moment (an ad, a story, a launch) share one drawing of it. Each one had
   a drawing of his own, on the server's one thread: half a second for a store with 2,000 products, so fifty visitors at
   once got nothing, and every other store waited.

   A visitor gets a drawing that began at most SHARED before he asked, never an older one: what he sees was read from the
   database as he came, as before. Nothing is kept beyond that, so there is nothing to clear when a store changes. The page
   is given exactly as the server sent it. It is asked for with nothing of any visitor's (storeVariant.ts drawnWith), and it
   is the page anyone gets at that address.

   The first visit draws for itself, as before; only a second one within the same moment (askedAgain) begins a drawing to
   share. So a store with one visitor at a time never comes further. Whenever there is no page to share the answer is null,
   and the visit goes on to the page itself (middleware.ts). */

/** How long after it began a drawing is still given to those who ask, in ms */
export const SHARED = 1_000;

type Page = { body: Buffer<ArrayBuffer>; headers: string };
type Recent = Map<string, { asked: number; began: number; page: Promise<Page | null> | null }>;
/* the pages asked for in the last moment, the one asked for longest ago first (on globalThis, as two routes use it:
   app/api/store-exists and app/api/store-page) */
const recent = ((globalThis as unknown as { bastahRecentPages?: Recent }).bastahRecentPages ??= new Map()) as Recent;
const nameOf = (slug: string, v: StoreVariant) => `${slug}?${variantQuery(v)}`;

/* a part that failed as it was drawn, as React writes it: before the page was sent, and after */
const FAILED = /<!--\$!--><template data-dgst="[^"B]|\$RX\("/;

async function draw(slug: string, v: StoreVariant): Promise<Page | null> {
  const r = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/${slug}${v.search}`, {
    /* (the mark that middleware.ts lets through to the page: PASSED) */
    headers: { ...drawnWith(v), "x-dukkan-store-checked": "1", ...(v.host ? { [STORE_HOST]: v.host } : {}) },
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(9_000),
  });
  const body = Buffer.from(await r.arrayBuffer());
  const html = body.toString();
  if (r.status !== 200 || !(r.headers.get("content-type") ?? "").startsWith("text/html") || r.headers.has("set-cookie") || !html.endsWith("</html>") || FAILED.test(html)) return null;
  const headers = [...r.headers].filter(([name]) => !/^(?:content-encoding|content-length|transfer-encoding|connection|keep-alive|date|x-middleware-.*)$/i.test(name));
  return { body, headers: JSON.stringify(headers) };
}

/** Notes this visit, and whether another one asked for the same page in the last moment */
export function askedAgain(slug: string, v: StoreVariant): boolean {
  const now = performance.now();
  for (const [old, { asked }] of recent) {
    if (now - asked < SHARED) break;
    recent.delete(old);
  }
  const name = nameOf(slug, v);
  const was = recent.get(name);
  /* (put again at the end: the one asked for last) */
  recent.delete(name);
  recent.set(name, { began: 0, page: null, ...was, asked: now });
  return !!was;
}

/** The page to give this visit (one of several of the same moment), with its headers; null: draw it for him */
export function sharedStorePage(slug: string, v: StoreVariant): Promise<Page | null> {
  const name = nameOf(slug, v);
  const now = performance.now();
  const was = recent.get(name);
  if (was?.page && now - was.began < SHARED) return was.page;
  const page = draw(slug, v).catch((e) => (console.error("[shared store page]", slug, e), null));
  if (was) Object.assign(was, { began: now, page });
  return page;
}
