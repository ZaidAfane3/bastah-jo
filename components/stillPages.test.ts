import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: "ar", setLang: () => {} }) }));

import { FinalCta } from "./Sections";

const css = (f: string) => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** The declarations inside `@keyframes name` */
const keyframes = (sheet: string, name: string) => {
  const from = sheet.search(new RegExp(`@keyframes ${name}\\s*\\{`));
  expect(from, name).toBeGreaterThan(-1);
  return [...sheet.slice(from, sheet.slice(from).search(/\}\s*\}/) + from).matchAll(/([\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()]);
};

/* Backgrounds that drift for as long as a page is open. Moved with a transform the browser draws them once; moved with
   background-position or a gradient's own numbers, it drew the page again 60 times a second, on screen or not. */
it("the backgrounds that never stop moving move with a transform alone", () => {
  for (const [file, name] of [["home.css", "ctaGlow1"], ["home.css", "ctaGlow2"], ["home.css", "ctaGlow3"], ["../app/globals.css", "sf-hero-drift"]])
    expect(new Set(keyframes(css(file), name).map(([p]) => p)), name).toEqual(new Set(["transform"]));
});

it("they stand still for a visitor who asked for less motion", () => {
  expect(css("home.css")).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\.lp \.cta__glow i\{animation:none!important\}\}/);
  expect(css("../app/globals.css")).toMatch(/\.sf-hero-drift::before, \.sf-orb-a, \.sf-orb-b \{ animation: none; \}/);
});

it("the last banner has its three lights, which say nothing to a screen reader", () => {
  expect(renderToStaticMarkup(createElement(FinalCta))).toContain('<span class="cta__glow" aria-hidden="true"><i></i><i></i><i></i></span>');
});
