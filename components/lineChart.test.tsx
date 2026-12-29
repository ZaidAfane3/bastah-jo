import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineChart } from "./LineChart";

/* A year has a point a day: its dots would cover the line, so they are drawn only up to about a quarter */
describe("the line chart's dots", () => {
  const draw = (days: number) =>
    renderToStaticMarkup(createElement(LineChart, { label: "Sales", lang: "en", lines: [{ name: "a", values: Array.from({ length: days }, (_, i) => i % 7) }], dayName: String, show: String }));
  it("are hidden for a year, and there for a month and a quarter", () => {
    expect([30, 92, 365].map((n) => draw(n).includes("data-dense"))).toEqual([false, false, true]);
    expect(fs.readFileSync(path.join(__dirname, "lineChart.css"), "utf8")).toMatch(/\.lc\[data-dense\] :is\(\.lc-halo, \.lc-dots\) \{ display: none; \}/);
  });
});
