import { startTransition, useEffect, useState, useSyncExternalStore } from "react";

/* Opening a category (or a search) of 1,400 products inside the store drew every card at once and held an old phone for 7
   seconds. The first ones are drawn at once and all the rest follow by themselves a moment later, worked out in the
   background (a press comes first): nothing to press, and the page is then the same as if drawn whole. In one go, not a
   few at a time: each addition makes the browser style every card again, which took an old phone 30 seconds.
   The page the server sends always has them all (search engines, no JavaScript, a shared link), so its first drawing in
   the browser does too. */

/** How many are drawn at once */
export const FIRST_CARDS = 48;
/* no card is lower than this with the room under it, so what this gives always reaches past the place asked for */
const LOWEST_CARD = 100;
/** How many products must be drawn for the page to be scrolled to `y`: the first ones, or more on the way Back to a place
    far down the list (`view`: the height of the screen) */
export const cardsTo = (y: number, view: number, cols: number) => {
  const least = Math.max(1, cols || 1);
  return y > 0 ? Math.max(FIRST_CARDS, Math.ceil((y + 2 * view) / LOWEST_CARD) * least) : FIRST_CARDS;
};

/* where the page is about to be: the place kept in the address's own history entry (StorefrontTheme moveTo: 0 for a page
   just opened, his place on the way Back), or `here`, where the page is now */
const cardsFor = (cols: number, here: boolean) => {
  const y = here ? window.scrollY : (window.history.state as { sfY?: unknown } | null)?.sfY;
  return cardsTo(typeof y === "number" ? y : 0, window.innerHeight, cols);
};

/* the address the browser loaded. A category or a search loaded from its own address (a shared link, a reload) is drawn
   whole whenever it is drawn there: React sometimes draws again what the server sent, and a shorter page for a moment would
   lose the place the browser goes back to after a reload. */
const loadedAt = (typeof window === "undefined" ? undefined : (window.location as Location | undefined | null)?.href) ?? "";
const loadedList = () => /[?&](?:category|q)=/.test(loadedAt) && window.location.href === loadedAt;

const never = () => () => {};
/** How many of `total` products to draw now. `of`: what the list is of (its page, filters and sorting); another one starts
    again. `gradual`: where the store has addresses of its own; elsewhere (the designer) all at once. */
export function useFill(total: number, of: string, cols: number, gradual: boolean): number {
  /* drawn by the server, or the browser's first drawing of what it sent */
  const sent = useSyncExternalStore(never, () => false, () => true);
  const [fill, setFill] = useState(() => ({ of, n: sent || !gradual || loadedList() ? Infinity : cardsFor(cols, false) }));
  let n = fill.n;
  if (fill.of !== of) {
    n = gradual ? cardsFor(cols, true) : Infinity;
    setFill({ of, n });
  }
  const more = n < total;
  useEffect(() => {
    if (!more) return;
    const add = () => startTransition(() => setFill((f) => ({ ...f, n: Infinity })));
    /* (Safari has no requestIdleCallback) */
    if (typeof window.requestIdleCallback !== "function") {
      const t = setTimeout(add, 50);
      return () => clearTimeout(t);
    }
    const t = window.requestIdleCallback(add, { timeout: 1000 });
    return () => window.cancelIdleCallback(t);
  }, [more, of]);
  return n;
}
