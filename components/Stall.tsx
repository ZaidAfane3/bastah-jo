"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { HAPPY_ART, STALL_ART } from "./stallArt";
import { CUSTOMER_ART, PLACES_EN, STALL_ART_EN } from "./stallArtEn";
import { startStall, startWord } from "./stallMotion";
import "./stall.css";

/* The website's two drawn headings (owner, 30 Dec 2026; in English too since 1 Jan 2027, stallArtEn.ts):
   the goods standing on the line of «البســـــطة», and «زبونك مبســـــوط» with the rest of its sentence on the line, and in
   English "Bast___ah." and "A happy cust___omer". The goods stand on the industries page too (site/industries.tsx). Without the script both are whole and still. */

/** The industries on the line of the word: each opens its page; the word's own place in the heading is for readers only.
    The order of `items` is the order of the goods in the drawing (stallMotion.js joins them by number). `turns={false}`: it
    stays on the first good until the visitor picks another; `all`: the link to every industry; `top`: its heading is the page's
    title (site/parts.tsx PageHero `drawn`). */
export function StallGoods({ id, before, word, items, all, turns = true, top = false, english = false }: { english?: boolean; id: string; before: string; word: string; items: { name: string; line: string; href: string }[]; all?: { label: string; href: string; icon: ReactNode }; turns?: boolean; top?: boolean }) {
  const Title = top ? "h1" : "h2";
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const s = startStall(ref.current, turns);
    return () => s.stop();
    /* the script reads the texts and the direction once, so another language starts it again */
  }, [turns, english]);
  return (
    <section className="bst-goods" id={id} ref={ref}>
      <Title className="h2">
        {before}
        <span className="bst-sr"> {word}</span>
      </Title>
      <div className="bst-goods__walk">
        <div className="bst-goods__stall">
          <div dangerouslySetInnerHTML={{ __html: english ? STALL_ART_EN : STALL_ART }} />
          {items.map((x, i) => (
            <a key={x.href} className="bst-item" href={x.href} style={{ left: (english ? PLACES_EN : PLACES)[i] }}>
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

/* where each of the seven goods stands in the drawing */
const PLACES = ["72.58%", "62.80%", "53.03%", "43.25%", "33.47%", "23.70%", "13.92%"];

/** The title beside the buying phone, in place of a typed one: «زبونك مبســـــوط» and "A happy cust___omer". The word is whole at
    first, then it opens (owner, 1 Jan 2027). `title`: what it says to readers and search engines */
export function DrawnTitle({ title, english = false }: { title: string; english?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const s = startWord(ref.current);
    return () => s.stop();
  }, [english]);
  return (
    <h2 className="bst-mabsut" ref={ref}>
      <span className="bst-sr">{title}</span>
      <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: english ? CUSTOMER_ART : HAPPY_ART }} />
    </h2>
  );
}
