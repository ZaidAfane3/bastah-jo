/* How the pop-ups of a merchant's page take turns, and never land on something he started. Its own small file: every
   merchant page needs it, and the pop-ups' own code comes only when one shows (MerchantPopup.tsx). */

/** One pop-up open in the whole tab, whatever page draws the bar: Bastah's pop-ups here, the rejected-document one
    (DocumentRejected.tsx) and the 2-step sign-in one after signing in (TwoStepPrompt.tsx, which takes it first) take
    turns through it. `doc`: the rejected-document one has this page first (its answer is coming, or it is waiting or
    open), so Bastah's pop-up waits behind it */
export const popupSlot = { open: false, doc: false };

/* whoever waits for the place on this page tries again when it is freed (or the documents answer is in) */
const waiting = new Set<() => void>();
/** Calls `f` each time the pop-up place may have changed hands; returns the way to stop */
export function onPopupSlot(f: () => void): () => void {
  waiting.add(f);
  return () => void waiting.delete(f);
}
/** Tells the ones waiting to try again. Not called when a page goes away: its waiting ones go with it */
export function popupSlotChanged() {
  for (const f of [...waiting]) f();
}

/** Whether an address is one of these pages, or under one */
export const onPages = (path: string, pages: readonly string[]) => pages.some((p) => path === p || path.startsWith(`${p}/`));

/* A pop-up never lands on something the merchant has started: each one, when its turn comes, checks that nothing was
   started on this page since it opened (watchStarted) and that the page is calm (pageIsCalm); if not, it waits for a
   later page. The pop-ups' own outer layers carry data-bastah-popup: clicks and keys inside them, and the closing one
   still on screen, do not count, so one can follow another on the same page. */

/** Nothing on the page is open or being filled in: no dialog, checkout, drawer or menu over it, the page not held still
    by one, and nothing focused to type in (Bastah's own pop-ups, data-bastah-popup, are not counted) */
export function pageIsCalm(): boolean {
  const ours = (el: Element) => !!el.closest("[data-bastah-popup]");
  for (const el of Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open], [data-theme-preview]'))) {
    if (!ours(el)) return false;
  }
  /* the app's own layers over the whole page (dialogs, the theme checkout, the mobile menu's backdrop) */
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(".fixed.inset-0"))) {
    if (ours(el)) continue;
    const s = getComputedStyle(el);
    if (s.display !== "none" && s.visibility !== "hidden" && s.pointerEvents !== "none" && Number(s.opacity) > 0.05) return false;
  }
  /* the page held still by something else (one of Bastah's pop-ups closing still holds it for a moment) */
  if (document.body.style.overflow === "hidden" && !document.querySelector("[data-bastah-popup]")) return false;
  const a = document.activeElement;
  if (a instanceof HTMLElement && !ours(a) && (a.isContentEditable || a.matches("input, textarea, select"))) return false;
  return true;
}

/** From now on, whether the merchant starts something on this page: a click or tap, a key, typing, the browser's back
    or forward. `busy()`: started, or the page not calm right now. `stop()` when the page goes away or it is decided */
export function watchStarted(): { started: () => boolean; busy: () => boolean; stop: () => void } {
  let on = false;
  const touch = (e: Event) => {
    if (e.target instanceof Element && e.target.closest("[data-bastah-popup]")) return;
    on = true;
  };
  const events = ["pointerdown", "keydown", "input", "popstate"] as const;
  for (const e of events) window.addEventListener(e, touch, true);
  return {
    started: () => on,
    busy: () => on || !pageIsCalm(),
    stop: () => {
      for (const e of events) window.removeEventListener(e, touch, true);
    },
  };
}
