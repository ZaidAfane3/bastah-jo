"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import type { SiteView } from "../siteContent";
import { calm } from "../playOnce";
import { Good } from "./Goods";
import { CUT, LetterLine, LetterSide } from "./StallWord";

/* The first screen's stall: the word «بسطة» in giant letters, its line the table. Pull the word's end and the line gets
   longer, as a line does in Arabic lettering: the goods come up from behind the table one by one, and each appears at the
   same moment in the store under it. Pulled all the way, the sign on its end turns from «اسحب» to «مفتوح».

   One number, --v, says how many goods are out; everything is placed from it by CSS alone (stall.css .pull), so a drag
   moves nothing through React. The page opens with some of the goods already out and the line growing to them once. The
   sign is a slider: a drag (of it or of the word's last letters), a tap, the arrow keys, Home and End. With less motion
   asked for, it jumps instead of gliding. How many goods there are, and how many are out at first, is set in CSS by the
   screen's width (--n, --rest). */

const GLIDE = 700;
const near = (v: number, n: number) => Math.min(n, Math.max(0, v));

export function PullStall({ words: w, lang }: { words: SiteView["hero"]["stall"]; lang: Lang }) {
  const root = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const drag = useRef<{ x: number; v: number; step: number; moved: boolean } | null>(null);
  /* as drawn on the server: a wide screen's */
  const [max, setMax] = useState(5);
  const [now, setNow] = useState(3);

  const read = useCallback((name: string) => (root.current && parseFloat(getComputedStyle(root.current).getPropertyValue(name))) || 0, []);
  const put = useCallback((v: number) => {
    const el = root.current;
    if (!el) return;
    el.dataset.held = "";
    el.style.setProperty("--v", v.toFixed(3));
    setNow(Math.round(v));
  }, []);
  const glide = useCallback(
    (to: number) => {
      cancelAnimationFrame(raf.current);
      const from = read("--v");
      if (calm() || Math.abs(to - from) < 0.01) return put(to);
      const ms = GLIDE + 180 * Math.abs(to - from);
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / ms);
        put(from + (to - from) * (1 - (1 - p) ** 3));
        if (p < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [put, read],
  );

  /* the screen's own numbers, again when it changes between the wide and the narrow stall */
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 980px)");
    const set = () => {
      const n = read("--n");
      cancelAnimationFrame(raf.current);
      if (root.current) delete root.current.dataset.held;
      root.current?.style.removeProperty("--v");
      setMax(n);
      setNow(read("--rest"));
    };
    set();
    narrow.addEventListener("change", set);
    return () => {
      narrow.removeEventListener("change", set);
      cancelAnimationFrame(raf.current);
    };
  }, [read]);

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    cancelAnimationFrame(raf.current);
    const slot = root.current?.querySelector<HTMLElement>(".pull__slot");
    drag.current = { x: e.clientX, v: read("--v"), step: slot?.offsetWidth || 100, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = d.x - e.clientX;
    if (Math.abs(dx) > 5) d.moved = true;
    if (d.moved) put(near(d.v + dx / d.step, max));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    /* a tap does the whole pull; on an open stall it folds it back to one */
    if (!d.moved) glide(now >= max ? 1 : max);
    else glide(near(Math.round(read("--v")), max));
  };
  const key = (e: React.KeyboardEvent) => {
    /* the word grows to the left in both languages */
    const at = { ArrowLeft: now + 1, ArrowUp: now + 1, ArrowRight: now - 1, ArrowDown: now - 1, Home: 0, End: max, Enter: now >= max ? 1 : max, " ": now >= max ? 1 : max }[e.key];
    if (at === undefined) return;
    e.preventDefault();
    const to = near(at, max);
    setNow(to);
    glide(to);
  };
  const hold = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up };

  const { right, left } = CUT.basta;
  const out = w.goods.slice(0, now).map((g) => g.name);
  const at = (i: number) => ({ "--i": i }) as React.CSSProperties;
  return (
    <div className={`pull${now >= max ? " is-open" : ""}`} ref={root}>
      <p className="pull__root">{w.root}</p>

      <div className="pull__store" aria-hidden="true">
        <div className="pull__bar">
          <b>{w.store}</b>
          <span dir="ltr">{w.address}</span>
        </div>
        {w.goods.map((g, i) => (
          <div key={g.kind} className="pull__item" style={at(i)}>
            <span className="pull__photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.src} srcSet={g.srcSet} sizes="(max-width: 980px) 30vw, 9vw" alt="" width={480} height={600} draggable={false} />
            </span>
            <b>{g.name}</b>
            <span>
              {g.price} {w.currency}
            </span>
          </div>
        ))}
      </div>

      <div className="pull__word" aria-hidden="true">
        {w.goods.map((g, i) => (
          <span key={g.kind} className="pull__slot" style={at(i)}>
            <span className="pull__good">
              <Good kind={g.kind} />
            </span>
          </span>
        ))}
        <span className="pull__first">
          <LetterSide side={right} />
        </span>
        <span className="pull__line">
          <LetterLine />
        </span>
        <span className="pull__last" {...hold}>
          <LetterSide side={left} />
        </span>
        {w.goods.map((g, i) => (
          <span key={g.kind} className="pull__card" style={at(i)}>
            {g.price}
          </span>
        ))}
      </div>

      <div className="pull__sign" role="slider" tabIndex={0} aria-label={w.label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-valuetext={out.length ? w.on + out.join(lang === "ar" ? "، " : ", ") : w.empty} onKeyDown={key} {...hold}>
        <span className="pull__plate">
          <span className="pull__face">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <path d="M21 12H4M10 5L3.5 12L10 19" />
            </svg>
            {w.pull}
          </span>
          <span className="pull__face pull__face--open">{w.open}</span>
        </span>
      </div>
    </div>
  );
}
