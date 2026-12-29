"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { HAPPY_ART, STALL_ART } from "./stallArt";
import { startMabsut, startStall } from "./stallMotion";
import "./stall.css";

/* The landing page's two drawn sections, in Arabic only, as a stretched word needs Arabic letters (owner, 30 Dec 2026):
   the goods standing on the line of «البســـــطة», and «زبونك مبســـــوط» with the rest of its sentence on the line. English keeps
   its own sections (Sections.tsx Industries and Experience). Without the script both are whole and still. */

/** The industries on the line of the word: each opens its page; the word's own place in the heading is for readers only.
    The order of `items` is the order of the goods in the drawing (stallMotion.js joins them by number). */
export function StallGoods({ id, before, word, items, all }: { id: string; before: string; word: string; items: { name: string; line: string; href: string }[]; all: { label: string; href: string; icon: ReactNode } }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const s = startStall(ref.current);
    return () => s.stop();
  }, []);
  return (
    <section className="bst-goods" id={id} ref={ref}>
      <h2 className="h2">
        {before}
        <span className="bst-sr"> {word}</span>
      </h2>
      <div className="bst-goods__walk">
        <div className="bst-goods__stall">
          <div dangerouslySetInnerHTML={{ __html: STALL_ART }} />
          {items.map((x, i) => (
            <a key={x.href} className="bst-item" href={x.href} style={{ left: PLACES[i] }}>
              <span>{x.name}</span>
              <span className="bst-sr">{x.line}</span>
            </a>
          ))}
        </div>
      </div>
      <div className="bst-goods__foot">
        <p className="bst-goods__line" aria-hidden="true" />
        <a className="bst-goods__all" href={all.href}>
          {all.label}
          {all.icon}
        </a>
      </div>
    </section>
  );
}

/* where each of the seven goods stands in the drawing */
const PLACES = ["72.58%", "62.80%", "53.03%", "43.25%", "33.47%", "23.70%", "13.92%"];

/** «زبونك مبســـــوط»: the heading of the buying section, drawn */
export function HappyWord({ id, title }: { id: string; title: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const s = startMabsut(ref.current);
    return () => s.stop();
  }, []);
  return (
    <section className="bst-happy" id={id}>
      <h2 className="bst-mabsut" ref={ref}>
        <span className="bst-sr">{title}</span>
        <span dangerouslySetInnerHTML={{ __html: HAPPY_ART }} />
      </h2>
    </section>
  );
}
