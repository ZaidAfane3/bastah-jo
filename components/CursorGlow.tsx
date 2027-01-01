"use client";

import { useEffect } from "react";

/* The website's soft purple light that follows the mouse (owner, 29 and 30 Dec 2026, after a site they showed us): a wide
   glow that glides slowly behind the cursor and fades when the mouse leaves the page. It draws nothing itself: it tells the
   page's backgrounds where the light is, so it is always behind the cards, pictures and words (home.css, "the soft light").
   Only with a mouse and when motion is allowed, and nothing runs while the mouse and the page are still. On every page with
   the website's footer (Sections.tsx Footer). */

/* how long the light takes to catch up (ms, the time constant of its glide), and how far it reaches (px) */
const GLIDE = 220;
const REACH = 280;
/* the backgrounds that can hold it: the page, its coloured sections and the footer */
const GROUNDS = ".lp:not(.lp--part), .lp :is(.lgl, .lgl-open, .lgl-short, .sec--soft, .sec.on-dark, .ftr, .pr-sky, .bst-happy), .soft-light";

/** Tells the backgrounds where the light is, and takes it back with `end`. The two numbers are held by an animation that stands
    still, not written in the element's style attribute: the app's CSS has rules that look into that attribute ([style*=...] in
    globals.css), so for every frame the mouse moved the browser worked out the look of the whole page again. A browser that
    can't animate them still gets them in the style attribute. */
export function lightPlaces() {
  const held = new Map<HTMLElement, Animation>();
  /* whether this browser can: seen on the first one */
  let can: boolean | undefined;
  return {
    move(el: HTMLElement, x: string, y: string) {
      const at = { "--light-x": x, "--light-y": y };
      const now = held.get(el);
      if (now) return (now.effect as KeyframeEffect).setKeyframes([at, at]);
      if (can !== false && typeof el.animate === "function") {
        const still = el.animate([at, at], { duration: 1000, fill: "both" });
        still.pause();
        can ??= parseFloat(getComputedStyle(el).getPropertyValue("--light-x")) === parseFloat(x);
        if (can) return void held.set(el, still);
        still.cancel();
      }
      el.style.setProperty("--light-x", x);
      el.style.setProperty("--light-y", y);
    },
    end() {
      for (const still of held.values()) still.cancel();
      held.clear();
    },
  };
}

export function CursorGlow() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let x = 0, y = 0, toX = 0, toY = 0, frame = 0, last = 0;
    let on = false;
    const places = lightPlaces();
    /* the backgrounds lit now (data-soft-lit: home.css) */
    const lit = new Set<HTMLElement>();
    const draw = () => {
      const near: [HTMLElement, DOMRect][] = [];
      for (const el of document.querySelectorAll<HTMLElement>(GROUNDS)) {
        const r = el.getBoundingClientRect();
        if (x > r.left - REACH && x < r.right + REACH && y > r.top - REACH && y < r.bottom + REACH) near.push([el, r]);
        else if (lit.delete(el)) el.removeAttribute("data-soft-lit");
      }
      for (const [el, r] of near) {
        places.move(el, `${(x - r.left).toFixed(1)}px`, `${(y - r.top).toFixed(1)}px`);
        if (lit.has(el)) continue;
        lit.add(el);
        el.setAttribute("data-soft-lit", "");
      }
    };
    const step = (now: number) => {
      const part = 1 - Math.exp(-Math.min(now - last, 64) / GLIDE);
      last = now;
      x += (toX - x) * part;
      y += (toY - y) * part;
      draw();
      frame = Math.hypot(toX - x, toY - y) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    const go = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    const hide = () => {
      on = false;
      cancelAnimationFrame(frame);
      frame = 0;
      for (const el of lit) el.removeAttribute("data-soft-lit");
      lit.clear();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      toX = e.clientX;
      toY = e.clientY;
      /* it starts where the mouse is, never from where it faded */
      if (!on) {
        on = true;
        x = toX;
        y = toY;
      }
      go();
    };
    /* the page moves under a still mouse */
    const scroll = () => {
      if (on) go();
    };
    const page = document.documentElement;
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    page.addEventListener("pointerleave", hide);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
      page.removeEventListener("pointerleave", hide);
      hide();
      places.end();
    };
  }, []);
  return null;
}
