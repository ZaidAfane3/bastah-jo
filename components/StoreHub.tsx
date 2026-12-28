"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BastahLogo } from "./BastahLogo";
import { menuIcons } from "./Nav";
import { Headline } from "./Sections";
import { Icon } from "./siteIcon";
import type { HubKind } from "./siteContent";
import { useSite } from "./useSiteContent";

/* Why Bastah, at the top of the landing page (owner's brief and reference video, 28 Dec 2026): Bastah's logo in a glass
   ball and the eight things it gives a merchant around it, with «نجاحك لا يحتاج إلى تعقيد» beside it. The eight are glass
   balls on a tilted ring seen in perspective: the ones in front are larger, the ones at the back smaller and behind the
   middle ball. When it comes on screen they fly out from behind the middle, then the ring turns slowly; it can be dragged
   round, it tilts a little with the mouse, and a button stops it. With reduced motion it stands still.
   From 1000 px the ring carries the names: a thing's sentence opens inside the middle circle while it is pointed at,
   focused or tapped, and the ring waits; a press or the keyboard also brings it to the front; Escape or leaving closes
   it. Narrower, the names and sentences are a list under the ring, all in view. The sentences are always in the page,
   each one the description of its own button. The styles are home.css .hub. */

const icons: Record<HubKind, React.ReactNode> = {
  ai: <path d="M15.4651 9.1794L16.7409 12.4141C16.8933 12.8006 17.1994 13.1067 17.5859 13.2591L20.8206 14.5349C21.0117 14.6102 21.1372 14.7947 21.1372 15C21.1372 15.2053 21.0117 15.3898 20.8206 15.4651L17.5859 16.7409C17.1994 16.8933 16.8933 17.1994 16.7409 17.5859L15.4651 20.8206C15.3898 21.0117 15.2053 21.1372 15 21.1372C14.7947 21.1372 14.6102 21.0117 14.5349 20.8206L13.2591 17.5859C13.1067 17.1994 12.8006 16.8933 12.4141 16.7409L9.1794 15.4651C8.9883 15.3898 8.8628 15.2053 8.8628 15C8.8628 14.7947 8.9883 14.6102 9.1794 14.5349L12.4141 13.2591C12.8006 13.1067 13.1067 12.8006 13.2591 12.4141L14.5349 9.1794C14.6102 8.9883 14.7947 8.8628 15 8.8628C15.2053 8.8628 15.3898 8.9883 15.4651 9.1794ZM6.7151 3.1794L7.2131 4.4419C7.3655 4.8285 7.6715 5.1345 8.0581 5.2869L9.3206 5.7849C9.5117 5.8602 9.6372 6.0447 9.6372 6.25C9.6372 6.4553 9.5117 6.6398 9.3206 6.7151L8.0581 7.2131C7.6715 7.3655 7.3655 7.6715 7.2131 8.0581L6.7151 9.3206C6.6398 9.5117 6.4553 9.6372 6.25 9.6372C6.0447 9.6372 5.8602 9.5117 5.7849 9.3206L5.2869 8.0581C5.1345 7.6715 4.8285 7.3655 4.4419 7.2131L3.1794 6.7151C2.9883 6.6398 2.8628 6.4553 2.8628 6.25C2.8628 6.0447 2.9883 5.8602 3.1794 5.7849L4.4419 5.2869C4.8285 5.1345 5.1345 4.8285 5.2869 4.4419L5.7849 3.1794C5.8602 2.9883 6.0447 2.8628 6.25 2.8628C6.4553 2.8628 6.6398 2.9883 6.7151 3.1794Z" />,
  themes: menuIcons.brush,
  upkeep: <><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3H9.8l-.4 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.7h4.4l.4-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z" /></>,
  help: <path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H5a1 1 0 0 1-1-1v-4ZM20 14h-3v5h2a1 1 0 0 0 1-1v-4ZM18 19c0 1.5-2 2-5 2" />,
  marketing: menuIcons.megaphone,
  reports: <path d="M4 9V22M12 2V22M20 16V22" />,
  trusted: <path d="M8 12L10.667 15L16 9M5.183 5.168C7.83 4.854 9.83 3.532 11.024 2.373C11.537 1.876 12.463 1.876 12.976 2.373C14.17 3.532 16.17 4.854 18.817 5.168C19.467 5.246 20 5.751 20 6.383V12.571C20 14.345 19.711 16.151 18.612 17.573C17.41 19.128 15.503 20.87 12.83 21.852C12.294 22.049 11.706 22.049 11.17 21.852C8.497 20.87 6.59 19.128 5.388 17.573C4.289 16.151 4 14.345 4 12.571V6.383C4 5.751 4.533 5.246 5.183 5.168Z" />,
  custom: <path d="M7 3H17C19.2091 3 21 4.7909 21 7V17C21 19.2091 19.2091 21 17 21H7C4.7909 21 3 19.2091 3 17V7C3 4.7909 4.7909 3 7 3ZM12 8V16M8 12H16" />,
};

/* The drawing, in a box of 640. The ring lies in space: `spin` turns it, `tilt` is how much of it is seen from above
   (0: from its edge, 1: from the top), `roll` leans it sideways, `out` is how far the balls have come out (0 to 1). */
const BOX = 640;
const RING = 250;
const EYE = 760; // how far the eye is: smaller, deeper
const RAISE = 46; // the ring sits higher than the middle ball, so the names at its back clear it
const TURN_MS = 46000; // once round
const PLAY_MS = 2600;
const FULL = Math.PI * 2;
type View = { spin: number; tilt: number; roll: number; out: number };
const REST: View = { spin: 0, tilt: 0.74, roll: 0, out: 1 };
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** a point of the ring at `angle` (a quarter turn is the front), as the eye sees it; `near`: -1 at the back, 1 in front */
function see(angle: number, v: View, out = v.out) {
  const near = Math.sin(angle);
  const size = EYE / (EYE - RING * out * near * Math.sqrt(1 - v.tilt * v.tilt));
  const fx = RING * out * Math.cos(angle) * size;
  const fy = RING * out * near * v.tilt * size - RAISE * out;
  return { x: fx * Math.cos(v.roll) - fy * Math.sin(v.roll), y: fx * Math.sin(v.roll) + fy * Math.cos(v.roll), size, near };
}
const angleOf = (i: number, n: number, spin: number) => Math.PI / 2 + (i * FULL) / n + spin;

function pose(i: number, n: number, v: View) {
  const out = 1 - (1 - clamp((v.out - i * 0.03) / 0.76)) ** 3;
  const { x, y, size, near } = see(angleOf(i, n, v.spin), v, out);
  const k = size * (0.35 + 0.65 * out);
  const c = BOX / 2;
  /* the line swings out of the middle and into the ball, more so at the sides */
  const r = Math.hypot(x, y);
  const dir = Math.atan2(y, x);
  const bend = 0.32 * Math.sin(2 * dir) - 0.7 * (1 - out);
  const p = (q: number, turn: number) => `${(c + r * q * Math.cos(dir + turn)).toFixed(1)} ${(c + r * q * Math.sin(dir + turn)).toFixed(1)}`;
  return {
    /* a ball's frame is as large as the drawing, so its percentages are the drawing's */
    ball: `translate(${((x / BOX) * 100).toFixed(2)}%,${((y / BOX) * 100).toFixed(2)}%) scale(${k.toFixed(3)})`,
    button: `translate(calc(var(--d) * ${(x / BOX).toFixed(4)}),calc(var(--d) * ${(y / BOX).toFixed(4)})) scale(${k.toFixed(3)})`,
    /* the names change size less than the balls, so the far ones can still be read */
    name: (clamp(size, 0.86, 1.08) / k).toFixed(3),
    shade: (0.34 * clamp(-near)).toFixed(3),
    /* behind the middle ball at the back, and until it is clear of it on its way out */
    zIndex: near < 0 || r < 150 ? 10 + Math.round(near * 9) : 22 + Math.round(near * 9),
    line: `M${c} ${c}C${p(0.55, bend)} ${p(0.76, -bend * 0.5)} ${p(1, 0)}`,
  };
}
/** half of the ring's own line: its front or its back */
function track(v: View, front: boolean) {
  return Array.from({ length: 65 }, (_, i) => {
    const { x, y } = see((front ? 0 : Math.PI) + (i * Math.PI) / 64, v);
    return `${i ? "L" : "M"}${(BOX / 2 + x).toFixed(1)} ${(BOX / 2 + y).toFixed(1)}`;
  }).join("");
}
const ballStyle = (p: ReturnType<typeof pose>) => ({ transform: p.ball, zIndex: p.zIndex, ["--shade-b" as string]: p.shade });
const buttonStyle = (p: ReturnType<typeof pose>) => ({ transform: p.button, zIndex: p.zIndex, ["--n" as string]: p.name });

/** Turns the ring. `held`: a sentence is open, so it waits; `stopped`: the visitor's own choice (the button) */
function useRing(n: number, held: boolean, stopped: boolean, onGrab: () => void) {
  const fig = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const wait = useRef(false);
  const front = useRef<(i: number) => void>(() => {});
  const grab = useRef(onGrab);
  useEffect(() => {
    wait.current = held || stopped;
    grab.current = onGrab;
  });
  useEffect(() => {
    const box = fig.current;
    const el = stage.current;
    if (!box || !el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window);
    const balls = [...el.querySelectorAll<HTMLElement>(".hub__orb")];
    const lines = [...el.querySelectorAll<SVGPathElement>(".hub__spoke")];
    const [back, fore] = el.querySelectorAll<SVGPathElement>(".hub__track");
    const v: View = { ...REST };
    const lean = { tilt: 0, roll: 0, toTilt: 0, toRoll: 0 };
    let frame = 0;
    let last = 0;
    let seen = false;
    let ready = !calm; // the opening has still to be played
    let opening = 0; // when it began
    let target: number | null = null; // the spin that brings a pressed ball to the front
    let push = 0; // a drag's own speed, radians a ms, that dies away
    let drag: { x: number; id: number; on: boolean; spin: number; t: number } | null = null;

    const draw = () => {
      const view = { ...v, tilt: v.tilt + lean.tilt, roll: v.roll + lean.roll };
      /* the buttons come and go with the screen's width, so they are looked up as they are now */
      const buttons = box.querySelectorAll<HTMLElement>("button.hub__node");
      balls.forEach((ball, i) => {
        const p = pose(i, n, view);
        ball.style.transform = p.ball;
        ball.style.zIndex = String(p.zIndex);
        ball.style.setProperty("--shade-b", p.shade);
        lines[i]?.setAttribute("d", p.line);
        const button = buttons[i];
        if (!button) return;
        button.style.transform = p.button;
        button.style.zIndex = String(p.zIndex);
        button.style.setProperty("--n", p.name);
      });
      back?.setAttribute("d", track(view, false));
      fore?.setAttribute("d", track(view, true));
    };
    const settle = () => {
      opening = 0;
      Object.assign(v, { tilt: REST.tilt, out: 1 });
      delete box.dataset.moving;
    };
    const step = (now: number) => {
      const dt = Math.min(50, now - (last || now));
      last = now;
      if (opening) {
        const t = clamp((now - opening) / PLAY_MS);
        const slow = (1 - t) ** 3;
        v.out = clamp(t / 0.62);
        v.tilt = REST.tilt - 0.5 * slow;
        v.spin += dt * (FULL / TURN_MS) * (1 + 26 * slow);
        if (t > 0.7) delete box.dataset.moving;
        if (t === 1) settle();
      } else if (target !== null) {
        const by = target - v.spin;
        v.spin += by * (1 - Math.exp(-dt / 130));
        if (Math.abs(by) < 0.002) {
          v.spin = target;
          target = null;
        }
      } else if (!drag) {
        push *= Math.exp(-dt / 420);
        v.spin += dt * push + (wait.current ? 0 : dt * (FULL / TURN_MS));
      }
      const soft = 1 - Math.exp(-dt / 160);
      lean.tilt += (lean.toTilt - lean.tilt) * soft;
      lean.roll += (lean.toRoll - lean.roll) * soft;
      draw();
      frame = seen && !document.hidden ? requestAnimationFrame(step) : 0;
    };
    const run = () => {
      if (frame || !seen || document.hidden || calm) return;
      last = 0;
      frame = requestAnimationFrame(step);
    };
    front.current = (i) => {
      if (opening) settle();
      ready = false;
      push = 0;
      const to = -(i * FULL) / n;
      const by = ((((to - v.spin) % FULL) + FULL * 1.5) % FULL) - Math.PI;
      if (calm) {
        v.spin += by;
        draw();
      } else {
        target = v.spin + by;
        run();
      }
    };
    if (calm) {
      draw();
      return () => void (front.current = () => {});
    }

    /* waits off screen, folded behind the middle ball, and opens each time it comes into view */
    const fold = () => {
      if (box.contains(document.activeElement)) return;
      ready = true;
      opening = push = 0;
      target = null;
      v.out = 0;
      box.dataset.moving = "";
      draw();
    };
    fold();
    const io = new IntersectionObserver(
      ([x]) => {
        seen = x.isIntersecting;
        if (!seen) fold();
        else if (ready && x.intersectionRatio >= 0.35) {
          ready = false;
          opening = performance.now();
        }
        if (seen && !ready) run();
      },
      { threshold: [0, 0.35] },
    );
    io.observe(el);

    const down = (e: PointerEvent) => {
      if (e.button === 0 && !opening) drag = { x: e.clientX, id: e.pointerId, on: false, spin: v.spin, t: performance.now() };
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (e.pointerType === "mouse" && !wait.current) {
        lean.toTilt = clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5) * -0.14;
        lean.toRoll = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5) * 0.16;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      if (!drag.on) {
        if (Math.abs(dx) < 8) return;
        drag.on = true;
        target = null;
        grab.current();
        box.dataset.drag = "";
        el.setPointerCapture?.(e.pointerId);
      }
      /* the front goes with the hand */
      const now = performance.now();
      const by = (-dx / r.width) * 2.6;
      push = clamp((by * 0.5) / Math.max(8, now - drag.t), -0.006, 0.006);
      v.spin += by;
      drag.x = e.clientX;
      drag.t = now;
    };
    const up = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.on) {
        if (performance.now() - drag.t > 90) push = 0;
        /* the press that ends a drag is not a press on a ball */
        window.setTimeout(() => delete box.dataset.drag, 0);
      }
      drag = null;
    };
    const leave = () => {
      lean.toTilt = lean.toRoll = 0;
    };
    const print = () => {
      settle();
      draw();
    };
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointerleave", leave);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("beforeprint", print);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("beforeprint", print);
      front.current = () => {};
      print();
    };
  }, [n]);
  return { fig, stage, front };
}

export function StoreHub() {
  const { s } = useSite();
  const { say, hub } = s.hero;
  const { play, pause } = s.features.carousel;
  const n = hub.items.length;
  const uid = useId();
  const [open, setOpen] = useState<number | null>(null);
  const [stopped, setStopped] = useState(false);
  const { fig, stage, front } = useRing(n, open !== null, stopped, () => setOpen(null));
  /* the wheel has buttons, the list has none; the server draws the buttons, which look the same in both */
  const [wheel, setWheel] = useState(true);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1000px)");
    const set = () => {
      setWheel(wide.matches);
      setOpen(null);
    };
    set();
    wide.addEventListener("change", set);
    return () => wide.removeEventListener("change", set);
  }, []);
  const poses = hub.items.map((_, i) => pose(i, n, REST));

  return (
    <div className="hub">
      <p className="hub__say" data-rv="">
        <Headline h={say} />
      </p>
      <div
        ref={fig}
        className="hub__fig"
        role="group"
        aria-label={hub.label}
        data-rv=""
        data-open={open === null ? undefined : ""}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(null)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(null)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(null)}
      >
        <div ref={stage} className="hub__stage" aria-hidden="true">
          <svg className="hub__lines" viewBox={`0 0 ${BOX} ${BOX}`} focusable="false">
            <path className="hub__track" d={track(REST, false)} />
            <path className="hub__track hub__track--front" d={track(REST, true)} />
            {hub.items.map((t, i) => (
              <path key={t.kind} d={poses[i].line} className={`hub__spoke${open === i ? " on" : ""}`} />
            ))}
          </svg>
          <div className="hub__core">
            <BastahLogo height="calc(var(--d) * .142)" hidden />
          </div>
          {hub.items.map((t, i) => (
            <div key={t.kind} className={`hub__orb${open === i ? " on" : ""}`} style={ballStyle(poses[i])}>
              <span>
                <Icon>{icons[t.kind]}</Icon>
              </span>
            </div>
          ))}
        </div>
        <ul>
          {hub.items.map((t, i) => {
            const Node = wheel ? "button" : "span";
            const press = wheel
              ? {
                  type: "button" as const,
                  "aria-describedby": `${uid}-${i}`,
                  style: buttonStyle(poses[i]),
                  /* only a mouse that really moves opens a sentence, not a ball that passes under a resting one */
                  onPointerMove: (e: React.PointerEvent) => e.pointerType === "mouse" && !e.buttons && (e.movementX || e.movementY) && setOpen(i),
                  onFocus: (e: React.FocusEvent) => {
                    if (!e.target.matches(":focus-visible")) return;
                    front.current(i);
                    setOpen(i);
                  },
                  onClick: () => {
                    if (fig.current?.dataset.drag !== undefined) return;
                    front.current(i);
                    setOpen(i);
                  },
                }
              : {};
            return (
              <li key={t.kind} className={open === i ? "on" : undefined}>
                <Node {...press} className="hub__node">
                  <span className="hub__ic">
                    <Icon>{icons[t.kind]}</Icon>
                  </span>
                  <span className="hub__name">{t.title}</span>
                </Node>
                <p id={`${uid}-${i}`} className="hub__more">
                  {t.body}
                </p>
              </li>
            );
          })}
        </ul>
        <button type="button" className="hub__stop" aria-label={stopped ? play : pause} onClick={() => setStopped((x) => !x)}>
          <Icon>
            <path d={stopped ? "M8 5.5V18.5L18.5 12L8 5.5Z" : "M9 6V18M15 6V18"} />
          </Icon>
        </button>
      </div>
    </div>
  );
}
