import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineChart, smooth, stepOf } from "./LineChart";

const draw = (values: number[], more = {}) =>
  renderToStaticMarkup(createElement(LineChart, { label: "Sales", lang: "en", lines: [{ name: "a", values }], dayName: String, show: String, zoom: true, axis: String, ...more }));

/* Owner, 30 Dec 2026, of the sharp thin lines with a dot a day: "see how odd it is" */
describe("the line chart", () => {
  it("is a smooth line that never leaves the amounts of the two days beside it", () => {
    const pts: [number, number][] = [0, 0, 25, 0, 3, 90, 88, 0, 0, 12].map((v, i) => [i * 10, v]);
    const d = smooth(pts);
    expect(d).not.toContain("L");
    const curves = [...d.matchAll(/C([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)/g)];
    expect(curves.length).toBe(pts.length - 1);
    curves.forEach((c, i) => {
      const [lo, hi] = [Math.min(pts[i][1], pts[i + 1][1]), Math.max(pts[i][1], pts[i + 1][1])];
      for (const y of [Number(c[2]), Number(c[4])]) expect(y >= lo - 0.1 && y <= hi + 0.1).toBe(true);
    });
  });
  it("has round amounts at the side, 2 to 5 of them over the floor", () => {
    for (const max of [0.5, 3, 7, 25, 99, 480, 1234, 98765]) {
      const n = Math.ceil(max / stepOf(max) - 1e-9);
      expect(n >= 2 && n <= 5, `${max}: ${n}`).toBe(true);
    }
    expect(draw([0, 25, 7]).match(/lc-mark/g)?.length).toBe(4);
  });
  it("keeps its soft fill at the chart's own height, and thin lines for a year", () => {
    /* a big day outside the strip's window would stretch the fill away */
    expect(draw([1, 2, 3])).toMatch(/gradientUnits="userSpaceOnUse"[^>]*y2="300"/);
    expect([31, 92, 365].map((n) => draw(Array.from({ length: n }, (_, i) => i % 7)).includes("data-dense"))).toEqual([false, false, true]);
  });
  it("shows the strip only for more than about six weeks", () => {
    expect([31, 92].map((n) => draw(Array.from({ length: n }, (_, i) => i % 7)).includes("lc-strip"))).toEqual([false, true]);
  });
  it("one day, no sales, no days: nothing broken", () => {
    for (const v of [[5], [0, 0, 0], []]) expect(draw(v)).not.toMatch(/NaN|Infinity/);
    expect(draw([5])).toContain("data-one");
  });
});
