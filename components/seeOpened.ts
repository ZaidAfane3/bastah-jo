import { PHONE } from "./scrollLock";

/** On a phone, brings what he just opened (a fold, a question on a card) into sight, no further than needed: on so short a
    screen it opens under the edge, and nothing seems to happen */
export function seeOpened(el: Element | null | undefined) {
  if (!window.matchMedia?.(PHONE).matches) return;
  el?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
