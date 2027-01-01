/* The landing page is readable as soon as it is styled: nothing drawn over it, or hiding its words, waits for the page's
   code. Only a page hidden while it switches to a saved English shows its loading shapes. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const at = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));
const { SkeletonOverlay } = await import("./Skeleton");
const { PrefsProvider } = await import("./Prefs");

const read = (file: string) => readFileSync(path.resolve(__dirname, "..", file), "utf8");
const sent = (address: string) => {
  at.path = address;
  return renderToStaticMarkup(createElement(PrefsProvider, null, createElement(SkeletonOverlay)));
};

describe("the landing page's first moments", () => {
  it("draws the loading shapes over the page only while the page is hidden (a saved English at /)", () => {
    expect(read("app/globals.css")).toMatch(/^html:not\(\[data-boot\]\) \[data-skeleton-overlay\] \{ display: none; \}$/m);
    expect(sent("/")).toContain("data-skeleton-overlay");
  });
  it("sends no loading shapes with /en (already in English) or any other page", () => {
    for (const address of ["/en", "/pricing", "/smallstore"]) expect(sent(address)).toBe("");
  });
  it("brings the first screen in by its styles alone, and simply shows it with reduced motion", () => {
    const css = read("components/home.css");
    for (const part of [String.raw`\.hero__copy>\*`, String.raw`\.stage`]) expect(css).toMatch(new RegExp(String.raw`^\.lp\.is-home ${part}\{opacity:0;animation:heroIn [^}]*forwards\}$`, "m"));
    expect(css).toContain("@media(prefers-reduced-motion:reduce){.lp.is-home .hero__copy>*,.lp.is-home .stage{animation:none;opacity:1}}");
    /* the parts further down hide themselves to rise in only once the page's code runs */
    expect(css.match(/^.*\[data-rv\]\{opacity:0/gm)).toEqual(["html[data-rv-on] .lp [data-rv]{opacity:0"]);
  });
});
