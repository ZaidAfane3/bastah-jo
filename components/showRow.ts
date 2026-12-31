/* A row brought into view with a gentle scroll, and put right once as that scroll stops: a row far away can have moved a
   little, the rows on the way having taken their own height (products.css .pp-r). Only our own scroll is put right: a row
   already in view starts none, and the merchant's first wheel, touch, press or key ends it, so the list is never pulled
   back from where he scrolled. Gives the function that stops it. */

const BY_HAND = ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"] as const;
const FIRST = { capture: true, passive: true };

/** Whether all of `row` shows, in its list's box and in the window */
function rowInView(row: Element, list: Element | null): boolean {
  const r = row.getBoundingClientRect();
  const box = list?.getBoundingClientRect();
  return r.height > 0 && r.top >= Math.max(0, box?.top ?? 0) - 1 && r.bottom <= Math.min(window.innerHeight, box?.bottom ?? Infinity) + 1;
}

export function showRow(row: Element | null, list: Element | null): () => void {
  if (!row || rowInView(row, list)) return () => {};
  const show = () => row.scrollIntoView({ block: "nearest", behavior: "smooth" });
  const stop = () => {
    document.removeEventListener("scrollend", again, FIRST);
    BY_HAND.forEach((e) => document.removeEventListener(e, stop, FIRST));
  };
  const again = () => {
    stop();
    show();
  };
  document.addEventListener("scrollend", again, FIRST);
  BY_HAND.forEach((e) => document.addEventListener(e, stop, FIRST));
  show();
  return stop;
}
