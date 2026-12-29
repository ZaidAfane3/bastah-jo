"use client";

import { useId, useRef, useState } from "react";
import type { Lang } from "./content";
import { pointed } from "./reportBits";
import "./lineChart.css";

/* The merchant's line chart (owner, 29 Dec 2026: EvilCharts' static line chart, https://evilcharts.com, MIT, redrawn here in
   plain SVG with Bastah's colours, so no chart library reaches the merchant's browser): thin straight lines, a dot on
   every day, no grid. A pointer or a tap shows a day's amounts beside a dashed line; a name in the legend, pressed,
   leaves its line strong and pales the other; the strip under it (`zoom`) shows a part of the days. Time runs left to
   right in both languages. The look is lineChart.css. */
export type Line = { name: string; values: number[] };

const W = 1000;
const H = 300;
/* the fewest days the strip can show: never so few that its two edges lie on one another on a phone */
const leastOf = (n: number) => Math.max(4, Math.ceil(n / 8));

export function LineChart({ lines, dayName, shortDay, show, label, lang, legend, zoom, small }: {
  /** the first is the one that matters (Purple); the second, the one it is compared with (Lavender) */
  lines: Line[];
  dayName: (i: number) => string;
  /** the day under the chart; the full name without it */
  shortDay?: (i: number) => string;
  show: (v: number) => string;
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
  const y = (v: number) => H - (max > 0 ? (v / max) * H * 0.92 : 0);
  const path = (v: number[]) => v.map((a, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(a).toFixed(1)}`).join("");
  /* a dot: a line of no length with round ends, so it stays round while the drawing stretches to its box */
  const dots = (v: number[]) => v.map((a, i) => (i < from || i > to ? "" : `M${x(i).toFixed(1)} ${y(a).toFixed(1)}h0`)).join("");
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
    <div className={`lc${small ? " is-small" : ""}`} data-many={to - from > 14 || undefined} data-dense={to - from > 100 || undefined}>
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
      <div className="lc-plot" dir="ltr">
        <div className="lc-area">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}>
          {/* a part of the days: what is outside stays outside (with room for the dots at the edges) */}
          <clipPath id={clip}><rect x="-12" y="-20" width={W + 24} height={H + 40} /></clipPath>
          {/* pressed anywhere on the chart, not only on a line */}
          <rect width={W} height={H} fill="transparent" />
          {at !== null && <path className="lc-guide" d={`M${x(at).toFixed(1)} 0V${H}`} />}
          <g className="lc-draw" clipPath={`url(#${clip})`}>
            {[...lines.keys()].reverse().map((k) => (
              <g key={k} data-line={k} className={pale(k) ? "is-pale" : ""}>
                <path className="lc-line" d={path(lines[k].values)} />
                <path className="lc-halo" d={dots(lines[k].values)} />
                <path className="lc-dots" d={dots(lines[k].values)} />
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
      {zoom && n > leastOf(n) * 2 && <Strip lines={lines} n={n} from={from} to={to} dayName={dayName} lang={lang} onChange={(a, b) => { setHover(null); setRange(a === 0 && b === n - 1 ? null : [a, b]); }} />}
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
          <path key={k} data-line={k} className="lc-line" d={lines[k].values.map((v, i) => `${i ? "L" : "M"}${((i * W) / (n - 1)).toFixed(1)} ${(90 - (v / max) * 80).toFixed(1)}`).join("")} />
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
