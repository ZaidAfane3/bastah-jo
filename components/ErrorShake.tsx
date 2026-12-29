"use client";

import { useEffect } from "react";

/* A form's mistake is felt, on every page (owner, 29 Dec 2026, after transitions.dev's "Error state shake"): a field that
   turns out wrong (aria-invalid, which every form of Bastah and FieldCheck.tsx set) shakes once, and again each time the
   form is sent with it still wrong. A message with no field of its own ("wrong email or password") shakes itself. Nothing
   shakes while someone types, or for people who ask for less motion. */

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** One shake: 6px one way, 6px the other, 4px back, still. `translate`, so a field placed by a transform stays there. */
export const SHAKE_MS = 280;
export const SHAKE: Keyframe[] = [
  { translate: "0", easing: EASE, offset: 0 },
  { translate: "6px", easing: EASE, offset: 80 / SHAKE_MS },
  { translate: "-6px", easing: EASE, offset: 160 / SHAKE_MS },
  { translate: "4px", easing: EASE, offset: 220 / SHAKE_MS },
  { translate: "0", offset: 1 },
];
const WRONG = '[aria-invalid="true"]';
/* how long after a letter a field counts as being typed in */
const TYPING_MS = 400;

/* the box people see as the field: itself, or what draws its border when the input inside has none (a link's box with
   bastah.jo/ before it, a mobile's with its country) */
function boxOf(field: Element): Element {
  let el = field;
  for (let i = 0; i < 4 && el.parentElement; i++, el = el.parentElement) {
    const s = getComputedStyle(el);
    if (s.position !== "absolute" && (parseFloat(s.borderBlockEndWidth) > 0 || s.boxShadow !== "none") && el.clientWidth > 1) return el;
  }
  return field;
}

export function ErrorShake() {
  useEffect(() => {
    let typed = 0;
    const moving = new WeakSet<Element>();
    const shake = (el: Element) => {
      if (moving.has(el) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      moving.add(el);
      const over = () => moving.delete(el);
      el.animate(SHAKE, { duration: SHAKE_MS }).finished.then(over, over);
    };
    const wrong = (field: Element) => {
      if (field.matches(WRONG) && performance.now() - typed > TYPING_MS) shake(boxOf(field));
    };
    const seen = new MutationObserver((changes) => {
      for (const c of changes) {
        if (c.type === "attributes") {
          if (c.oldValue !== "true" && c.target instanceof Element) wrong(c.target);
          continue;
        }
        for (const n of c.addedNodes) {
          if (!(n instanceof Element)) continue;
          const said = n.matches('[role="alert"]') ? n : n.querySelector('[role="alert"]');
          const form = said?.closest("form, [role=dialog]");
          if (said && form && !form.querySelector(WRONG) && performance.now() - typed > TYPING_MS) shake(said);
        }
      }
    });
    seen.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-invalid"], attributeOldValue: true });
    /* sent again with the same mistake: nothing on the page changes, so the press itself is what tells */
    let timer = 0;
    const again = (e: Event) => {
      const button = e.target instanceof Element ? e.target.closest("button") : null;
      if (!button) return;
      const form = button.closest("form, [role=dialog]") ?? document.body;
      const were = [...form.querySelectorAll(WRONG)];
      if (!were.length) return;
      window.clearTimeout(timer);
      /* a form that found the mistake again puts the cursor in the first wrong field, or is still showing it */
      timer = window.setTimeout(() => {
        if (button.type === "submit" && button.form) were.forEach(wrong);
        else if (document.activeElement && were.includes(document.activeElement)) wrong(document.activeElement);
      }, 60);
    };
    const letter = () => (typed = performance.now());
    document.addEventListener("click", again, true);
    document.addEventListener("input", letter, true);
    return () => {
      seen.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener("click", again, true);
      document.removeEventListener("input", letter, true);
    };
  }, []);
  return null;
}
