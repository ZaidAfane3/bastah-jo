import { merchantHere } from "./accountMarks";
import { isBastahHost } from "./customDomain";
import { openSearch } from "./openPage";
import { isSitePage, isStoreAddress } from "./safe";

/* A page of the website or a store that the browser kept whole when he left it (components/openPage.ts) comes back as he
   left it, with no load: nothing in it is read again by itself. So as he leaves, the page says whether it may come back
   that way. It may only when all that is on it is the same for everyone: any doubt, and it is covered before it is kept,
   and loaded again on Back, as every page was before. It is also loaded again when anything this browser keeps (his
   basket, language, sign-in, cookie choice...) was changed on another page meanwhile, or after ten minutes (Chrome's own
   limit; other browsers have longer ones). */
const LONGEST = 10 * 60_000;

/** The store on the page. `plain`: nothing of the visitor's own is open in it. `back`: he came back, and it reads the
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
let ending = false;
const cover = () => {
  ending = true;
  document.documentElement.style.opacity = "0";
};
/** The page is only waiting to be loaded again. The browser may wake it for a moment first, and the answer of an order he
    was sending then arrives where nobody sees it: what the page keeps of that order stays for the new load, which asks
    about it and shows its thank-you (storefront/checkoutAttempt.ts). */
export const pageEnding = (): boolean => ending;
export function loadAgain(): void {
  cover();
  window.location.reload();
}

/* words he wrote in a form (a search is in the address, or gone with nothing lost) */
const typed = () => [...document.querySelectorAll<HTMLInputElement>('input:not([type]), input:is([type="text"], [type="email"], [type="tel"], [type="password"]), textarea')].some((x) => x.value !== "");

function plain(): boolean {
  if (merchantHere() || !openSearch(window.location.search) || typed()) return false;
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
  if (left.marks === null) cover();
}
function onShow(e: PageTransitionEvent) {
  if (!e.persisted || !left) return;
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
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("pageshow", onShow);
  /* Back drew it from the copy saved on the disk without asking the server (openPage.ts diskCopyScript, for browsers that say so only now) */
  if (load?.type === "back_forward" && load.transferSize === 0 && load.decodedBodySize > 0) loadAgain();
}
