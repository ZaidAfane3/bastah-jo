import { merchantHere } from "./accountMarks";
import { isBastahHost } from "./customDomain";
import { BOXES, openSearch, TYPED } from "./openPage";
import { stopNotes } from "./pageStorage";
import { isSitePage, isStoreAddress } from "./safe";

/* A page of the website or a store that the browser kept whole when he left it (components/openPage.ts) comes back as he
   left it, with no load: nothing in it is read again by itself. So as he leaves, the page says whether it may come back
   that way. It may only when all that is on it is the same for everyone, but for words he typed in a plain form (a
   message, his email for news), which the browser gave back on Back before too: any doubt, and it is not kept and is loaded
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

/* What he typed on the page is carried over a load made here (openPage.ts: both are set by the page's first script), only on
   an address anyone can open */
type Box = HTMLInputElement | HTMLTextAreaElement;
type FirstScript = { bastahFromDisk?: { (): void; on?: 1 }; bastahTyped?: () => void; bastahBoxes?: () => [name: string, box: Box][] };
function mayCarry(): boolean {
  const { hostname, pathname, search } = window.location;
  return !merchantHere() && openSearch(search) && (!isBastahHost(hostname) || isSitePage(pathname) || isStoreAddress(pathname));
}
/* What is in the boxes now, in this visit's own entry of the tab's history. By the browser's own function: Next's would
   take it for a move to another page */
function saveTyped(): void {
  try {
    const { bastahText: before, ...state } = (window.history.state ?? {}) as { bastahText?: unknown };
    const text = mayCarry() ? ((window as FirstScript).bastahBoxes?.() ?? []).filter(([, box]) => box.value).map(([name, box]) => [name, box.value]) : [];
    if (before || text.length) History.prototype.replaceState.call(window.history, text.length ? { ...state, bastahText: text } : state, "");
  } catch {
    /* too many at once for the browser: the next one saves it */
  }
}
/* A moment after he typed, and at once as he goes from the box to anything else (a link): a browser takes no more once he
   is leaving for another site, and not one for every letter. What he sent is not kept */
let saving: ReturnType<typeof setTimeout> | undefined;
function onTyped(e: Event): void {
  const at = window.location.href;
  clearTimeout(saving);
  if (e.type === "change") return saveTyped();
  saving = setTimeout(() => window.location.href === at && saveTyped(), e.type === "submit" ? 3000 : 300);
}
function carryTyped(): void {
  if (!mayCarry()) return;
  (window as FirstScript).bastahTyped?.();
}
function putTypedBack(): void {
  try {
    const kept = JSON.parse(sessionStorage.getItem(TYPED) ?? "null") as { at: string; text: [name: string, value: string][] } | null;
    if (!kept) return;
    sessionStorage.removeItem(TYPED);
    if (kept.at !== window.location.href) return;
    /* for five seconds: a form can come a moment after the page, and one drawn again just then is empty again. It ends
       at his first press: what he clears or sends is not filled again */
    let tries = 0;
    for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, () => (tries = 20), { once: true, capture: true });
    const put = () => {
      if (tries++ >= 20) return;
      const boxes = new Map((window as FirstScript).bastahBoxes?.());
      for (const [name, value] of kept.text) {
        const box = boxes.get(name);
        if (!box || box.value) continue;
        /* as if typed, so React hears it */
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")?.set?.call(box, value);
        box.dispatchEvent(new Event("input", { bubbles: true }));
      }
      setTimeout(put, 250);
    };
    put();
  } catch {
    /* no storage, or not what was written */
  }
}

/* covered: nobody sees what was on it, also in the moment the browser shows it before it is loaded again */
const cover = () => void (document.documentElement.style.opacity = "0");
export function loadAgain(): void {
  carryTyped();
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

function plain(): boolean {
  if (merchantHere() || !openSearch(window.location.search)) return false;
  /* words in a window over the page, or a password: gone on Back before, so not shown now either */
  if ([...document.querySelectorAll<Box>(`${BOXES},input[type="password"]`)].some((b) => b.value !== "" && (b.type === "password" || b.closest('[role="dialog"]')))) return false;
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
  /* being loaded again already: what it carries is for the page that comes, not for this one */
  if ((window as FirstScript).bastahFromDisk?.on) return;
  for (const e of ["input", "change", "submit"]) document.addEventListener(e, onTyped, true);
  putTypedBack();
  if (load?.type !== "back_forward") saveTyped();
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("pageshow", onShow);
  /* Back drew it from the copy saved on the disk without asking the server (openPage.ts bastahFromDisk, for browsers that say so only now) */
  if (load?.type === "back_forward" && load.transferSize === 0 && load.decodedBodySize > 0) (window as FirstScript).bastahFromDisk?.();
}
