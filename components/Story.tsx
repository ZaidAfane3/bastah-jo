"use client";

import { Fragment, useEffect, useRef } from "react";
import { useSite } from "./useSiteContent";

/** The dark section before "Reliability" on the landing page (owner, 2 Jan 2027): who Bastah is, in large words that turn
    from grey to white as the visitor scrolls. Without scripts, and with reduced motion, every word is white from the start.
    While the page scrolls only the words that change get a new class: nothing around them is drawn again. */
export function Story() {
  const { s } = useSite();
  const { title, text } = s.story;
  const box = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const p = box.current;
    if (!p || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const words = [...p.querySelectorAll("span")];
    let lit = 0, frame = 0;
    const draw = () => {
      frame = 0;
      const r = p.getBoundingClientRect(), h = window.innerHeight;
      /* from the text's top at 85% of the window to its end at 60% */
      const from = h * 0.85, to = h * 0.6 - r.height;
      const now = Math.round(Math.min(1, Math.max(0, (from - r.top) / (from - to))) * words.length);
      for (let i = Math.min(lit, now); i < Math.max(lit, now); i++) words[i].classList.toggle("lit", now > lit);
      lit = now;
    };
    const ask = () => void (frame ||= requestAnimationFrame(draw));
    p.classList.add("is-on");
    draw();
    /* it listens to the scroll only while it is near the window */
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) window.addEventListener("scroll", ask, { passive: true });
      else window.removeEventListener("scroll", ask);
      ask();
    }, { rootMargin: "20% 0px" });
    io.observe(p);
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", ask);
      cancelAnimationFrame(frame);
      p.classList.remove("is-on");
      words.forEach((w) => w.classList.remove("lit"));
    };
  }, [text]);

  return (
    <section className="story on-dark">
      <div className="wrap">
        <h2>{title}</h2>
        <p ref={box} key={text}>
          {text.split(" ").map((w, i) => (
            <Fragment key={i}>
              {i > 0 && " "}
              <span>{w}</span>
            </Fragment>
          ))}
        </p>
      </div>
    </section>
  );
}
