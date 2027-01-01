import { PHONE } from "./scrollLock";

/** On a phone, keeps what he just pressed where it is while something open above it closes (0.4 s): the page would slide
    up and take it off the screen. His own finger on the page ends it. */
export function stayPut(el: HTMLElement) {
  if (!window.matchMedia?.(PHONE).matches) return;
  const top = el.getBoundingClientRect().top;
  const until = performance.now() + 450;
  let mine = true;
  const his = () => (mine = false);
  window.addEventListener("touchmove", his, { once: true, passive: true });
  window.addEventListener("wheel", his, { once: true, passive: true });
  const step = () => {
    const by = el.getBoundingClientRect().top - top;
    if (mine && by) window.scrollBy({ top: by, behavior: "instant" });
    if (mine && performance.now() < until) return requestAnimationFrame(step);
    window.removeEventListener("touchmove", his);
    window.removeEventListener("wheel", his);
  };
  requestAnimationFrame(step);
}
