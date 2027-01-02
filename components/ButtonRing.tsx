"use client";

import { useEffect, useRef } from "react";

/* Over one of Bastah's buttons (.gb) the mouse becomes a see-through circle with a dot, which opens where the mouse came in and
   follows it (owner, 2 Jan 2027, after a site they showed us). Everywhere else the mouse stays as it is. Only with a real mouse and
   when motion is allowed; nothing runs while the mouse is not on such a button. Its look: globals.css .gb-ring. */

/* how long the circle takes to catch up with the dot (ms, the time constant of its glide) */
const GLIDE = 55;

export function ButtonRing() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const [ring, dot] = el.children as unknown as HTMLElement[];
    let over: HTMLElement | null = null;
    let x = 0, y = 0, toX = 0, toY = 0, frame = 0, last = 0;
    const put = (part: HTMLElement, px: number, py: number) => (part.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`);
    const step = (now: number) => {
      const part = 1 - Math.exp(-Math.min(now - last, 64) / GLIDE);
      last = now;
      x += (toX - x) * part;
      y += (toY - y) * part;
      put(ring, x, y);
      frame = Math.hypot(toX - x, toY - y) > 0.3 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => {
      toX = e.clientX;
      toY = e.clientY;
      put(dot, toX, toY);
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    const leave = () => {
      if (!over) return;
      over.style.cursor = "";
      over = null;
      el.classList.remove("is-on");
      document.removeEventListener("pointermove", move);
    };
    const enter = (e: PointerEvent) => {
      const at = e.pointerType === "mouse" && e.target instanceof Element ? e.target.closest<HTMLElement>(".gb") : null;
      /* a button that can't be pressed keeps the mouse that says so; an open <dialog> lies above everything, the circle too */
      const next = at && !at.matches(":disabled, [aria-disabled=true]") && !at.closest("dialog") ? at : null;
      if (next === over) return;
      const wasOn = !!over;
      leave();
      if (!next) return;
      over = next;
      /* the mouse's own arrow goes only now, when the circle is there in its place */
      next.style.cursor = "none";
      if (!wasOn) {
        x = e.clientX;
        y = e.clientY;
        put(ring, x, y);
      }
      move(e);
      el.classList.add("is-on");
      document.addEventListener("pointermove", move, { passive: true });
    };
    document.addEventListener("pointerover", enter, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => {
      leave();
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerover", enter);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
    };
  }, []);
  return (
    <div ref={box} className="gb-ring" aria-hidden="true">
      <span>
        <i />
      </span>
      <span>
        <b />
      </span>
    </div>
  );
}
