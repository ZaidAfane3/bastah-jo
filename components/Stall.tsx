"use client";

import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { HAPPY_ART, STALL_ART } from "./stallArt";
import { startMabsut, startStall } from "./stallMotion";
import "./stall.css";

/* The website's two drawn sections, in Arabic only, as a stretched word needs Arabic letters (owner, 30 Dec 2026):
   the goods standing on the line of «البســـــطة», and «زبونك مبســـــوط» with the rest of its sentence on the line. English keeps
   its own sections (Sections.tsx Industries and Experience). The goods stand on the industries page too (site/industries.tsx). Without the script both are whole and still. */

/** The industries on the line of the word: each opens its page; the word's own place in the heading is for readers only.
    The order of `items` is the order of the goods in the drawing (stallMotion.js joins them by number). `turns={false}`: it
    stays on the first good until the visitor picks another; `all`: the link to every industry; `top`: its heading is the page's
    title (site/parts.tsx PageHero `drawn`). `pick`: a press on a good picks it on this page (`now`: the one picked) in place of
    opening its page; its address stays on it for search engines, a new tab, and a page whose script didn't come. */
export function StallGoods({ id, before, word, items, all, turns = true, top = false, pick }: { id: string; before: string; word: string; items: { name: string; line: string; href: string }[]; all?: { label: string; href: string; icon: ReactNode }; turns?: boolean; top?: boolean; pick?: { now: number | null; set: (i: number) => void } }) {
  const Title = top ? "h1" : "h2";
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const s = startStall(ref.current, turns);
    return () => s.stop();
  }, [turns]);
  return (
    <section className="bst-goods" id={id} ref={ref}>
      <Title className="h2">
        {before}
        <span className="bst-sr"> {word}</span>
      </Title>
      <div className="bst-goods__walk">
        <div className="bst-goods__stall">
          <div dangerouslySetInnerHTML={{ __html: STALL_ART }} />
          {items.map((x, i) => (
            <a key={x.href} className="bst-item" href={x.href} style={{ left: PLACES[i] }} {...(pick && picks(() => pick.set(i), pick.now === i))}>
              <span>{x.name}</span>
              <span className="bst-sr">{x.line}</span>
            </a>
          ))}
        </div>
      </div>
      <div className="bst-goods__foot">
        <p className="bst-goods__line" aria-hidden="true" />
        {all && (
          <a className="bst-goods__all" href={all.href}>
            {all.label}
            {all.icon}
          </a>
        )}
      </div>
    </section>
  );
}

/** A good that picks instead of opening its page: a button to readers and the keyboard. A press that asks for a new tab or
    window still opens its page. */
const picks = (set: () => void, on: boolean) => ({
  role: "button",
  "aria-pressed": on,
  onClick: (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    set();
  },
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key !== " ") return;
    e.preventDefault();
    set();
  },
});

/* where each of the seven goods stands in the drawing */
const PLACES = ["72.58%", "62.80%", "53.03%", "43.25%", "33.47%", "23.70%", "13.92%"];

/** «زبونك مبســـــوط»: the heading of the buying row, drawn, above the row's words (Sections.tsx RowText) */
export function HappyWord({ title }: { title: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const s = startMabsut(ref.current);
    return () => s.stop();
  }, []);
  return (
    <h2 className="bst-mabsut" ref={ref}>
      <span className="bst-sr">{title}</span>
      <span dangerouslySetInnerHTML={{ __html: HAPPY_ART }} />
    </h2>
  );
}
