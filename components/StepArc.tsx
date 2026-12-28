"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { landingPicture } from "./landingPicture";
import { Arrow, Icon, menuIcons } from "./Nav";
import { Headline } from "./Sections";
import { linkAttrs, type FeatureKind } from "./siteContent";
import { useHomeLink, useSite } from "./useSiteContent";

/* The steps of selling with Bastah («الانطلاق»، «التصميم»…) on the landing page, under the payment logos (owner, 28 Dec 2026): glass cards
   on an arc wider than the screen, so they come in at one side and leave at the other. The one in the middle is the largest
   and shows a real picture of that step's page (public/landing/steps, taken from the demo store); the others are plain glass
   with an icon and a name. The step's words stand under the arc, and the arc turns to the next step by itself. One number,
   `pos`, says which card is in front (it may be between two): the clock, the arrows, the keys, a swipe and pressing a card
   only change where it is going. With reduced motion it changes at once and has no clock. The styles are home.css .arc. */

const icons: Record<FeatureKind, React.ReactNode> = {
  launch: <><path d="M6.8103 13.5269L10.4731 17.1897L10.4731 18.5061C10.4731 19.0584 10.9208 19.5061 11.4731 19.5061C11.5903 19.5061 11.7066 19.4855 11.8167 19.4452L16.0739 17.8877C16.4681 17.7434 16.7303 17.3683 16.7303 16.9486L16.7303 12.7638C19.9046 10.5186 21.8524 6.9232 21.9992 3.0378C21.9997 3.0252 21.9999 3.0126 21.9999 3.0001C21.9999 2.4478 21.5522 2.0001 20.9999 2.0001C20.9874 2.0001 20.9748 2.0003 20.9622 2.0008C17.0768 2.1476 13.4814 4.0954 11.2362 7.2697L7.0514 7.2697C6.6317 7.2697 6.2566 7.5319 6.1123 7.9261L4.5548 12.1833C4.5145 12.2934 4.4939 12.4097 4.4939 12.5269C4.4939 13.0792 4.9416 13.5269 5.4939 13.5269L6.8103 13.5269ZM10.4731 17.1897L16.7303 12.7638M6.8103 13.5269L11.2362 7.2697M6.7324 20.096L4.8284 22.0001M3.1969 17.9747L1.9999 19.1716" /></>,
  design: menuIcons.brush,
  payments: menuIcons.card,
  shipping: menuIcons.truck,
  marketing: menuIcons.megaphone,
  reports: <><path d="M4 9V22M12 2V22M20 16V22" /></>,
  invoices: <><path d="M8 9H12M8 13H16M4 5C4 3.34315 5.34315 2 7 2H17C18.6569 2 20 3.34315 20 5V20L16 22L12 20L8 22L4 20V5Z" /></>,
};

const MOVE = 850;
const STAY = 3800;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mod = (n: number, m: number) => ((n % m) + m) % m;
const away = (i: number, pos: number, n: number) => mod(i - pos + n / 2, n) - n / 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** a card's place `o` steps from the front (home.css .arc__card): --a its steps along the arc, --s the extra room the
    wide front card needs beside it, --f how much it is the front card (1) or a side one (0) */
function place(o: number, rtl: boolean): React.CSSProperties & Record<`--${string}`, string> {
  const far = Math.min(Math.abs(o), 3.5);
  const side = Math.sign(o) * (rtl ? -1 : 1);
  const front = Math.max(0, 1 - far);
  return {
    "--a": (side * far).toFixed(3),
    "--s": (side * Math.min(1, far)).toFixed(3),
    "--f": (front * front * (3 - 2 * front)).toFixed(3),
    opacity: clamp((3.42 - far) * 2.4).toFixed(2),
    zIndex: Math.round(10 - far * 2),
    visibility: far > 3.4 ? "hidden" : "visible",
  };
}

export function StepArc() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const f = s.features;
  const n = f.items.length;
  const rtl = lang !== "en";
  const uid = useId();
  const [at, setAt] = useState(0);
  const [running, setRunning] = useState(true);
  const [held, setHeld] = useState(false);
  const [clock, setClock] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const fan = useRef<HTMLDivElement>(null);
  const pos = useRef(0);
  const frame = useRef(0);
  const drag = useRef<{ x: number; y: number; from: number; id: number; on: boolean } | null>(null);
  const dragged = useRef(false);

  const draw = useCallback(
    (p: number) => {
      pos.current = p;
      [...(fan.current?.children ?? [])].forEach((c, i) => {
        const card = c as HTMLElement;
        for (const [k, v] of Object.entries(place(away(i, p, n), rtl))) card.style.setProperty(k === "zIndex" ? "z-index" : k, String(v));
      });
    },
    [n, rtl],
  );
  const go = useCallback(
    (to: number) => {
      cancelAnimationFrame(frame.current);
      const target = mod(Math.round(to), n);
      setAt(target);
      const from = pos.current;
      const by = away(target, from, n);
      if (calm() || Math.abs(by) < 0.001) return draw(target);
      const ms = MOVE * Math.min(1.4, Math.max(0.6, Math.sqrt(Math.abs(by))));
      const start = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, Math.max(0, (now - start) / ms));
        draw(k < 1 ? from + by * ease(k) : target);
        if (k < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [draw, n],
  );

  useEffect(() => {
    draw(pos.current);
    return () => cancelAnimationFrame(frame.current);
  }, [draw]);
  useEffect(() => {
    const el = root.current;
    if (!el || !("IntersectionObserver" in window)) return;
    let seen = false;
    const set = () => setClock(seen && !calm() && !document.hidden);
    const io = new IntersectionObserver(([x]) => { seen = x.isIntersecting; set(); }, { threshold: 0.4 });
    io.observe(el);
    document.addEventListener("visibilitychange", set);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", set);
    };
  }, []);
  const ticking = clock && running && !held;
  useEffect(() => {
    if (!ticking) return;
    const t = window.setTimeout(() => go(at + 1), STAY);
    return () => window.clearTimeout(t);
  }, [ticking, at, go]);

  /* a swipe turns the arc: one card for each card's width */
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      d.on = dragged.current = true;
      cancelAnimationFrame(frame.current);
      d.from = pos.current;
      d.x = e.clientX;
      fan.current?.setPointerCapture(e.pointerId);
      return;
    }
    draw(d.from + ((rtl ? 1 : -1) * dx) / ((fan.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 220));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    const by = pos.current - d.from;
    go(Math.abs(by) > 0.18 ? Math.round(d.from) + Math.sign(by) * Math.max(1, Math.round(Math.abs(by))) : d.from);
  };

  const now = f.items[at];
  /* it waits under the mouse on the words and the arrows only: the arc is as wide as the screen, so a mouse resting
     anywhere else would keep it from ever moving */
  const hold = {
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setHeld(true),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && setHeld(false),
  };
  return (
    <div
      ref={root}
      className="arc"
      role="group"
      aria-roledescription={f.carousel.role}
      aria-label={f.carousel.label}
      data-rv=""
      onFocus={(e) => e.target.matches(":focus-visible") && setHeld(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setHeld(false)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        go(at + step);
      }}
    >
      <h2 className="arc__say">
        <Headline h={f.title} />
      </h2>
      <div
        ref={fan}
        className="arc__fan"
        onPointerDown={(e) => {
          dragged.current = false;
          if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, from: pos.current, id: e.pointerId, on: false };
        }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (!dragged.current) return;
          dragged.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {f.items.map((t, i) => {
          const pic =
            t.kind === "design"
              ? landingPicture(`/landing/themes/mada-designer/designer-${lang}`, [800, 1200, 2160], "(max-width: 700px) 70vw, 560px")
              : landingPicture(`/landing/steps/${t.kind}-${lang}`, [800, 1200, 1800], "(max-width: 700px) 70vw, 560px");
          return (
            <button key={t.kind} type="button" className={`arc__card arc__card--${t.kind}`} aria-current={i === at ? "step" : undefined} aria-controls={`${uid}-w`} style={place(away(i, 0, n), rtl)} onClick={() => go(i)}>
              <span className="arc__pic">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...pic} alt="" decoding="async" draggable={false} />
              </span>
              <span className="arc__name">
                <Icon>{icons[t.kind]}</Icon>
                {t.title}
              </span>
            </button>
          );
        })}
      </div>
      <div className="arc__words" {...hold} id={`${uid}-w`} aria-live={ticking ? "off" : "polite"}>
        <div key={at}>
          <h3>{now.title}</h3>
          <p>{now.body}</p>
          {now.more && now.href && (
            <a className="arc__go" {...linkAttrs(homeLink(now.href))}>
              {now.more}
              <Arrow />
            </a>
          )}
        </div>
      </div>
      <div className="arc__nav" {...hold}>
        <button type="button" aria-label={f.carousel.prev} onClick={() => go(at - 1)}>
          <Icon><path d={rtl ? "M5 12H19M13 6L19 12L13 18" : "M19 12H5M11 6L5 12L11 18"} /></Icon>
        </button>
        <span className="arc__dots" aria-hidden="true">
          {f.items.map((t, i) => (
            <i key={t.kind} className={i === at ? "on" : undefined} />
          ))}
        </span>
        <button type="button" className="arc__play" aria-label={running ? f.carousel.pause : f.carousel.play} onClick={() => setRunning((r) => !r)}>
          <Icon><path d={running ? "M9 6V18M15 6V18" : "M8 5.5V18.5L18.5 12L8 5.5Z"} /></Icon>
        </button>
        <button type="button" aria-label={f.carousel.next} onClick={() => go(at + 1)}>
          <Icon><path d={rtl ? "M19 12H5M11 6L5 12L11 18" : "M5 12H19M13 6L19 12L13 18"} /></Icon>
        </button>
      </div>
    </div>
  );
}
