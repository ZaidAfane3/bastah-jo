import { merchantHere } from "./accountMarks";
import { isBastahHost } from "./customDomain";
import { openSearch } from "./openPage";
import { stopNotes } from "./pageStorage";
import { isSitePage, isStoreAddress } from "./safe";

/* A page of the website or a store that the browser kept whole when he left it (components/openPage.ts) comes back as he
   left it, with no load: nothing in it is read again by itself. So as he leaves, the page says whether it may come back
   that way. It may only when all that is on it is the same for everyone: any doubt, and it is not kept and is loaded
   again on Back, as every page was before. It is also loaded again when anything this browser keeps (his basket,
   language, sign-in, cookie choice...) was changed on another page meanwhile, or after ten minutes (Chrome's own limit;
   other browsers have longer ones). */
const LONGEST = 10 * 60_000;

/** The store on the page. `plain`: nothing of the visitor's own was open in it. `back`: he came back, and it reads the
    store again. */
type StoreHere = { plain: () => boolean; back: () => void };
let store: StoreHere | null = null;
export function storeHere(s: StoreHere): () => void {
  store = s;
  return () => {
    if (store === s) store = null;
  };
}

/* covered: nobody sees what was on it, also in the moment the browser shows it before it is loaded again */
const cover = () => void (document.documentElement.style.opacity = "0");
export function loadAgain(): void {
  cover();
  window.location.reload();
}

/* The browser is made to throw the page away, as it did with every page before: it does so when a message reaches a page it
   has put aside (Chrome, Firefox). So the page passes one to itself until that happens. Covering it alone was not enough:
   Chrome first shows the last picture it had of a page, so his account could be seen for a moment by the next person at the
   same computer. Not kept, a page can't be woken either. */
let passing: BroadcastChannel[] = [];
function throwAway(): void {
  try {
    const name = `bastah-left-${Math.random()}`;
    const [from, to] = (passing = [new BroadcastChannel(name), new BroadcastChannel(name)]);
    to.onmessage = () => from.postMessage(0);
    from.postMessage(0);
  } catch {
    /* no such thing in this browser: the page is covered, ended and loaded again (below) */
  }
}

/* Should a browser keep it all the same: from here on the page is as good as gone, which is what leaving it did before
   browsers kept pages. It notes nothing in this browser (pageLocal, pageTab) and sends nothing. The browser may wake it
   for a moment before it is loaded again, and the answer of an order he was sending can arrive just then: without this
   the page forgot the order's key and nobody saw its thank-you, so pressing Place again made a second order. Now the key
   stays, and the new load asks about that order (Cart.tsx). */
let gone = false;
function endPage(): void {
  if (gone) return;
  gone = true;
  const nothing = () => {};
  stopNotes();
  window.fetch = () => new Promise<never>(nothing);
  navigator.sendBeacon = () => true;
}

/* he wrote or chose something in a form since the page was loaded (a search is in the address, or gone with nothing lost).
   Once is enough, also when the form is closed since: what it brought (an order he looked up, a request he sent) may
   still be on the page. `typed`: words the browser filled in by itself */
let wrote = false;
const onInput = (e: Event) => {
  if ((e.target as Partial<HTMLInputElement> | null)?.type !== "search") wrote = true;
};
const typed = () => [...document.querySelectorAll<HTMLInputElement>('input:not([type]), input:is([type="text"], [type="email"], [type="tel"], [type="password"]), textarea')].some((x) => x.value !== "");

function plain(): boolean {
  if (wrote || merchantHere() || !openSearch(window.location.search) || typed()) return false;
  if (isBastahHost(window.location.hostname) && isSitePage(window.location.pathname)) return true;
  return store?.plain() ?? false;
}

/* all this browser keeps for the site; null when it can't be read */
function marks(): string | null {
  try {
    return JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }]);
  } catch {
    return null;
  }
}

let left: { at: number; marks: string | null } | null = null;
function onLeave(e: PageTransitionEvent) {
  if (!e.persisted) return;
  left = { at: Date.now(), marks: plain() ? marks() : null };
  if (left.marks !== null) return;
  cover();
  throwAway();
  /* after what the page itself still saves as he leaves (the basket: visitorCart.ts), on this same event and the next */
  window.addEventListener("visibilitychange", endPage, { once: true });
  setTimeout(endPage);
}
function onShow(e: PageTransitionEvent) {
  if (!e.persisted || !left) return;
  passing.forEach((c) => c.close());
  if (left.marks === null) endPage();
  if (left.marks === null || left.marks !== marks() || Date.now() - left.at > LONGEST) loadAgain();
  else store?.back();
}

let on = false;
/** Once per load, on every page (components/KeptPage.tsx). A page that was opened private is not touched. */
export function watchKeptPage(): void {
  if (on) return;
  on = true;
  const load = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  /* the address the page was loaded at: a page opened inside it since (sign-up, the dashboard) has not changed how the browser keeps it */
  const { hostname, pathname } = new URL(load?.name || window.location.href, window.location.href);
  if (isBastahHost(hostname) && !isSitePage(pathname) && !isStoreAddress(pathname)) return;
  document.addEventListener("input", onInput, true);
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("pageshow", onShow);
  /* Back drew it from the copy saved on the disk without asking the server (openPage.ts diskCopyScript, for browsers that say so only now) */
  if (load?.type === "back_forward" && load.transferSize === 0 && load.decodedBodySize > 0) loadAgain();
}
