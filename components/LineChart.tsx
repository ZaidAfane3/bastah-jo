"use client";

import { useId, useRef, useState } from "react";
import type { Lang } from "./content";
import { pointed } from "./reportBits";
import "./lineChart.css";

/* The merchant's line chart, plain SVG in Bastah's colours, so no chart library reaches the merchant's browser (owner,
   29 Dec 2026; made calmer 30 Dec 2026, as the sharp thin lines with a dot a day were hard to read): the line that
   matters is a smooth Purple one over a soft fill, the one it is compared with is pale and dashed, and a few faint lines
   carry their amounts (`axis`). A pointer or a tap shows a day's amounts; a name in the legend, pressed, leaves its line
   strong and pales the other; for more than about six weeks the strip under it (`zoom`) shows a part of the days. Time
   runs left to right in both languages. The look is lineChart.css. */
export type Line = { name: string; values: number[] };

const W = 1000;
const H = 300;
/* the fewest days the strip can show: never so few that its two edges lie on one another on a phone */
const leastOf = (n: number) => Math.max(4, Math.ceil(n / 8));

/* the fewest days that get the strip: a month is read whole */
const STRIP_FROM = 45;

/** The round step between the amounts at the side: 1, 2 or 5 and its tens, with 2 to 4 lines over the floor */
export function stepOf(max: number): number {
  const ten = 10 ** Math.floor(Math.log10(max / 3));
  return ten * ([1, 2, 5].find((k) => max / (ten * k) <= 4) ?? 10);
}

/** A smooth line through the points that never goes over or under two days beside each other (monotone cubic,
    Fritsch and Carlson), so the curve shows no amount that was not there */
export function smooth(p: [number, number][]): string {
  if (!p.length) return "";
  const n = p.length;
  const slope = p.slice(1).map(([x, y], i) => (y - p[i][1]) / (x - p[i][0]));
  const tan = p.map((_, i) => {
    if (i === 0 || i === n - 1) return slope[i === 0 ? 0 : n - 2] ?? 0;
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return `M${at(...p[0])}` + p.slice(1).map(([x, y], i) => {
    const d = (x - p[i][0]) / 3;
    return `C${at(p[i][0] + d, p[i][1] + tan[i] * d)} ${at(x - d, y - tan[i + 1] * d)} ${at(x, y)}`;
  }).join("");
}

export function LineChart({ lines, dayName, shortDay, show, axis, label, lang, legend, zoom, small }: {
  /** the first is the one that matters (Purple); the second, the one it is compared with (Lavender) */
  lines: Line[];
  dayName: (i: number) => string;
  /** the day under the chart; the full name without it */
  shortDay?: (i: number) => string;
  show: (v: number) => string;
  /** an amount at the side of the chart; none without it */
  axis?: (v: number) => string;
  label: string;
  lang: Lang;
  legend?: boolean;
  zoom?: boolean;
  small?: boolean;
}) {
  const clip = useId();
  const n = Math.max(...lines.map((l) => l.values.length));
  const [said, setHover] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  /* the days shown, first and last; kept inside the days there are when another period comes */
  const [range, setRange] = useState<[number, number] | null>(null);
  const [from, to] = range && range[1] < n ? range : [0, n - 1];
  const hover = pointed(said, lines[0].values.length);
  const at = hover !== null && hover >= from && hover <= to ? hover : null;
  const seen = lines.flatMap((l) => l.values.slice(from, to + 1));
  const max = Math.max(...seen, 0);
  const x = (i: number) => (to > from ? ((i - from) * W) / (to - from) : W / 2);
  const step = max > 0 ? stepOf(max) : 0;
  const top = axis && step ? step * Math.ceil(max / step - 1e-9) : max / 0.92;
  const y = (v: number) => H - (max > 0 ? (v / top) * H : 0);
  const marks = axis && step ? Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) : [];
  const path = (v: number[]) => smooth(v.map((a, i) => [x(i), y(a)]));
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = from + Math.round(((e.clientX - box.left) / box.width) * (to - from));
    setHover(Math.max(from, Math.min(to, lines[0].values.length - 1, i)));
  };
  const pale = (k: number) => picked !== null && picked !== k;
  const left = (i: number) => (x(i) / W) * 100;
  /* the days written under the chart: at most 6, the same distance apart */
  const every = Math.max(1, Math.ceil((to - from) / (small ? 1 : 5)));
  const ticks = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((i) => (i - from) % every === 0 && i < lines[0].values.length + (lines[1]?.values.length ?? 0));
  return (
    <div className={`lc${small ? " is-small" : ""}`} data-dense={to - from > 100 || undefined}>
      {legend && (
        <div className="lc-legend">
          {lines.map((l, k) => (
            <button key={l.name} type="button" className={pale(k) ? "is-pale" : ""} aria-pressed={picked === k} onClick={() => setPicked(picked === k ? null : k)}>
              <i data-line={k} aria-hidden />
              {l.name}
            </button>
          ))}
        </div>
      )}
      <div className="lc-plot" data-axis={marks.length > 0 || undefined} dir="ltr">
        <div className="lc-area">
        {marks.map((m) => <span key={m} className="lc-mark" style={{ top: `${(y(m) / H) * 100}%` }} aria-hidden>{axis?.(m)}</span>)}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}>
          {/* a part of the days: what is outside stays outside (with room for the dots at the edges) */}
          <clipPath id={clip}><rect x="-12" y="-20" width={W + 24} height={H + 40} /></clipPath>
          {/* over the chart's own height, not the line's: a big day outside the strip's window would stretch it away */}
          <linearGradient id={`${clip}f`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
            <stop className="lc-fill-0" offset="0" />
            <stop className="lc-fill-1" offset="1" />
          </linearGradient>
          {/* pressed anywhere on the chart, not only on a line */}
          <rect width={W} height={H} fill="transparent" />
          {at !== null && <path className="lc-guide" d={`M${x(at).toFixed(1)} 0V${H}`} />}
          <g className="lc-draw" clipPath={`url(#${clip})`}>
            {[...lines.keys()].reverse().map((k) => (
              <g key={k} data-line={k} className={pale(k) ? "is-pale" : ""}>
                {k === 0 && lines[k].values.length > 1 && <path style={{ fill: `url(#${clip}f)` }} d={`${path(lines[k].values)}L${x(lines[k].values.length - 1).toFixed(1)} ${H}L${x(0).toFixed(1)} ${H}Z`} />}
                <path className="lc-line" d={lines[k].values.length === 1 ? `M${x(0).toFixed(1)} ${y(lines[k].values[0]).toFixed(1)}h0` : path(lines[k].values)} data-one={lines[k].values.length === 1 || undefined} />
              </g>
            ))}
          </g>
        </svg>
        {at !== null && (
          <>
            {lines.map((l, k) => at < l.values.length && <span key={k} data-line={k} className="lc-on" style={{ left: `${left(at)}%`, top: `${(y(l.values[at]) / H) * 100}%` }} aria-hidden />)}
            <div className="lc-tip" dir={lang === "ar" ? "rtl" : "ltr"} data-side={left(at) > 50 ? "before" : "after"} style={{ left: `${left(at)}%` }} aria-hidden>
              <b>{dayName(at)}</b>
              {/* a shorter month before has no such day (31 December beside November): no made-up 0.00 */}
              {lines.map((l, k) => at < l.values.length && (
                <span key={k} className={pale(k) ? "is-pale" : ""}>
                  {lines.length > 1 && <i data-line={k} />}
                  {lines.length > 1 && <em>{l.name}</em>}
                  <strong>{show(l.values[at])}</strong>
                </span>
              ))}
            </div>
          </>
        )}
        </div>
        <div className="lc-days" aria-hidden>
          {ticks.map((i) => <span key={i} dir={lang === "ar" ? "rtl" : "ltr"} style={{ left: `${left(i)}%` }} data-edge={i === from ? "first" : i === to ? "last" : undefined}>{(shortDay ?? dayName)(i)}</span>)}
        </div>
      </div>
      {zoom && n > STRIP_FROM && <Strip lines={lines} n={n} from={from} to={to} dayName={dayName} lang={lang} onChange={(a, b) => { setHover(null); setRange(a === 0 && b === n - 1 ? null : [a, b]); }} />}
    </div>
  );
}

/** The strip: every day in small, and a window over the ones shown. Drag an edge to show fewer or more days, or the window
    to move it; from the keyboard, the arrows on an edge. */
function Strip({ lines, n, from, to, dayName, lang, onChange }: { lines: Line[]; n: number; from: number; to: number; dayName: (i: number) => string; lang: Lang; onChange: (from: number, to: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ what: "from" | "to" | "all"; x: number; from: number; to: number } | null>(null);
  const max = Math.max(...lines.flatMap((l) => l.values), 1);
  const least = leastOf(n);
  const pc = (i: number) => (i / (n - 1)) * 100;
  const move = (what: "from" | "to" | "all", a: number, b: number, by: number) => {
    if (what === "from") onChange(Math.max(0, Math.min(b - least, a + by)), b);
    else if (what === "to") onChange(a, Math.min(n - 1, Math.max(a + least, b + by)));
    else {
      const d = Math.max(-a, Math.min(n - 1 - b, by));
      onChange(a + d, b + d);
    }
  };
  const down = (what: "from" | "to" | "all") => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { what, x: e.clientX, from, to };
  };
  const go = (e: React.PointerEvent) => {
    const d = drag.current;
    const wide = box.current?.clientWidth;
    if (d && wide) move(d.what, d.from, d.to, Math.round(((e.clientX - d.x) / wide) * (n - 1)));
  };
  const up = () => (drag.current = null);
  const edge = (what: "from" | "to", at: number, name: string) => (
    <span
      role="slider"
      tabIndex={0}
      aria-label={name}
      aria-valuemin={1}
      aria-valuemax={n}
      aria-valuenow={at + 1}
      aria-valuetext={dayName(at)}
      className="lc-edge"
      style={{ left: `${pc(at)}%` }}
      onPointerDown={down(what)}
      onPointerMove={go}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={(e) => {
        const by = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
        if (!by) return;
        e.preventDefault();
        move(what, from, to, by);
      }}
    />
  );
  return (
    <div ref={box} className="lc-strip" dir="ltr">
      <svg viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" aria-hidden>
        {[...lines.keys()].reverse().map((k) => (
          <path key={k} data-line={k} className="lc-line" d={smooth(lines[k].values.map((v, i) => [(i * W) / (n - 1), 90 - (v / max) * 80]))} />
        ))}
      </svg>
      <span className="lc-out" style={{ left: 0, width: `${pc(from)}%` }} />
      <span className="lc-out" style={{ left: `${pc(to)}%`, right: 0 }} />
      <span className="lc-window" style={{ left: `${pc(from)}%`, width: `${pc(to) - pc(from)}%` }} onPointerDown={down("all")} onPointerMove={go} onPointerUp={up} onPointerCancel={up} />
      {edge("from", from, lang === "ar" ? "أول يوم ظاهر" : "First day shown")}
      {edge("to", to, lang === "ar" ? "آخر يوم ظاهر" : "Last day shown")}
    </div>
  );
}
