"use client";

import { useEffect, useRef } from "react";

/* The website's soft purple light that follows the mouse (owner, 29 and 30 Dec 2026, after a site they showed us): a wide
   glow that glides slowly behind the cursor and fades when the mouse leaves the page. Only with a mouse and when motion is
   allowed; it never takes a click and nothing runs while the mouse is still. On every page with the website's footer
   (Sections.tsx Footer), styles in home.css. */

/* how long the light takes to catch up (ms, the time constant of its glide) */
const GLIDE = 220;

export function CursorGlow() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let x = 0, y = 0, toX = 0, toY = 0, frame = 0, last = 0;
    let on = false;
    const step = (now: number) => {
      const part = 1 - Math.exp(-Math.min(now - last, 64) / GLIDE);
      last = now;
      x += (toX - x) * part;
      y += (toY - y) * part;
      el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
      frame = Math.hypot(toX - x, toY - y) > 0.2 ? requestAnimationFrame(step) : 0;
    };
    const hide = () => {
      on = false;
      el.classList.remove("is-on");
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
        el.classList.add("is-on");
      }
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    const page = document.documentElement;
    window.addEventListener("pointermove", move, { passive: true });
    page.addEventListener("pointerleave", hide);
    return () => {
      window.removeEventListener("pointermove", move);
      page.removeEventListener("pointerleave", hide);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <span ref={ref} className="cursor-glow" aria-hidden />;
}
