import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Opening, openingScript } from "./Opening";

/* the script as a browser runs it: what it leaves on <html>, now and once the opening has ended */
function open({ hash = "", calm = false, kept = {} as Record<string, string> } = {}) {
  vi.useFakeTimers();
  const html = { dataset: {} as Record<string, string> };
  const store = { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) };
  new Function("document", "location", "matchMedia", "sessionStorage", "setTimeout", openingScript)({ documentElement: html }, { hash }, () => ({ matches: calm }), store, setTimeout);
  const now = html.dataset.open;
  vi.advanceTimersByTime(5000);
  return [now, html.dataset.open];
}
afterEach(() => void vi.useRealTimers());

describe("how the home page opens", () => {
  it("plays once in a visit and leaves nothing behind", () => {
    const kept = {};
    expect(open({ kept })).toEqual(["1", undefined]);
    expect(open({ kept })).toEqual([undefined, undefined]);
  });
  it("not for an address of a part of the page, nor for who asked for less motion", () => {
    expect(open({ hash: "#faq" })).toEqual([undefined, undefined]);
    expect(open({ calm: true })).toEqual([undefined, undefined]);
  });
  it("a browser that keeps nothing shows the page at once", () => {
    expect(() => new Function("document", "location", "matchMedia", openingScript)({ documentElement: { dataset: {} } }, { hash: "" }, () => { throw new Error("no"); })).not.toThrow();
  });
  it("a screen reader never meets it, and CSS alone takes it away", () => {
    expect(renderToStaticMarkup(<Opening />)).toContain('class="bst-open" aria-hidden="true"');
    const css = readFileSync("components/opening.css", "utf8");
    expect(css).toMatch(/^\.bst-open\{display:none\}$/m);
    expect(css).toMatch(/bst-open-up\{.*to\{transform:translateY\(-100%\);visibility:hidden\}/);
  });
});
