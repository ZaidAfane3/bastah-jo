import { merchantHere } from "./accountMarks";
import { isBastahHost } from "./customDomain";
import { CLOSED_PAGE, openSearch } from "./openPage";
import { CART_KEYS, stopNotes } from "./pageStorage";
import { isSitePage, isStoreAddress } from "./safe";

/* A page of the website or a store that the browser kept whole when he left it (components/openPage.ts) comes back as he
   left it, with no load: nothing in it is read again by itself. So as he leaves, the page says whether it may come back
   that way. It may only when all that is on it is the same for everyone: any doubt, and it is not kept and the browser
   asks the server for it on Back, as it did for every page before (openPage.ts openVary). It is also loaded again when anything this browser keeps (his basket,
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

/* What he typed, ticked or picked in a box or a list is his own, and the page may hold it after the box is gone: a report of
   the store he closed with Cancel is still written when it is opened again. So once he did, the page is not kept. Only these
   are no one's: the store's search (StorefrontTheme.tsx looks at its words itself), and what is marked data-stays: the
   filters and the order of a list of products, and the form of the website's /contact. */
const STAYS = '[enterkeyhint="search"],[data-stays]';
const his = (e: Element) => !e.closest(STAYS);
let touched = false;
const onTouch = (e: Event) => void (touched ||= his(e.target as Element));
/* the boxes with words on screen, also those a store put back itself (storefront/keptWords.ts), which no event tells */
type Box = HTMLInputElement | HTMLTextAreaElement;
const written = (): Box[] => [...document.querySelectorAll<Box>("input,textarea")].filter((b) => b.value !== "" && !/^(?:checkbox|radio|hidden|submit|button)$/.test(b.type));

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

/* He may have been signed in as he wrote his words, and sign out on another page; loaded again, the page shows only what it
   may (storefront/keptWords.ts). The website's only form (/contact) keeps nothing by itself and is no customer's: the
   browser gives its words back on Back, kept whole or not, as before. */
function plain(): boolean {
  if (touched || merchantHere() || !openSearch(window.location.search) || written().some(his)) return false;
  return onSite() || (store?.plain() ?? false);
}

const onSite = () => isBastahHost(window.location.hostname) && isSitePage(window.location.pathname);

/* All this browser keeps for the site; null when it can't be read. Each store he opens notes a number for his cart there
   (storefront/visitorCart.ts), also an empty one: a number that was not there as he left this page (`since`: what was) is another
   store's and no change here. This page's own store has noted its own by then, and a new one in its place counts. */
function marks(since?: string): string | null {
  try {
    const local = Object.entries({ ...localStorage } as Record<string, string>).filter(([k]) => !since || !k.startsWith(CART_KEYS) || since.includes(JSON.stringify(k)));
    return JSON.stringify([document.cookie, local, { ...sessionStorage }]);
  } catch {
    return null;
  }
}

let left: { at: number; marks: string | null; words: boolean } | null = null;
function onLeave(e: PageTransitionEvent) {
  if (!e.persisted) return;
  left = { at: Date.now(), marks: plain() ? marks() : null, words: onSite() && written().length > 0 };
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
  /* (a load made here, unlike the browser's own, would empty the website's form: with words in it the page stays as he left it) */
  if (left.marks === null || (!left.words && (left.marks !== marks(left.marks) || Date.now() - left.at > LONGEST))) loadAgain();
  else store?.back();
}

let on = false;
/** Once per load, on every page (components/KeptPage.tsx). A page that was opened private is not touched, nor any with
    PAGES_KEPT_FOR_BACK=off. */
export function watchKeptPage(): void {
  if (on) return;
  on = true;
  const load = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  /* the address the page was loaded at: a page opened inside it since (sign-up, the dashboard) has not changed how the browser keeps it */
  const { hostname, pathname } = new URL(load?.name || window.location.href, window.location.href);
  if (isBastahHost(hostname) && !isSitePage(pathname) && !isStoreAddress(pathname)) return;
  if (load?.serverTiming?.some((t) => `${t.name};desc="${t.description}"` === CLOSED_PAGE["Server-Timing"])) return;
  for (const type of ["input", "change"]) window.addEventListener(type, onTouch, true);
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("pageshow", onShow);
}
