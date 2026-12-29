import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ASK_AGAIN_MS, consentKey, keepChoice, keptChoice, toolsAsked, type ConsentSeat } from "./consent";
import { ConsentNotice, consentWords } from "./ConsentNotice";

/* What a visitor allowed (consent.ts): one answer for each store and tool, asked only where there is something to ask */

const seat = (over: Partial<ConsentSeat> = {}): ConsentSeat => ({ choices: { analytics: null }, asking: ["analytics"], again: false, answer: () => {}, close: () => {}, ...over });
const html = (lang: "en" | "ar", s: ConsentSeat) => renderToStaticMarkup(createElement(ConsentNotice, { lang, seat: s, above: false }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the visitor's choice", () => {
  it("is asked once, only for the store's own tools, and again when he opens it himself", () => {
    expect(toolsAsked([], {}, false)).toEqual([]);
    expect(toolsAsked([], {}, true)).toEqual([]);
    /* not read yet: nothing flashes */
    expect(toolsAsked(["analytics"], {}, false)).toEqual([]);
    expect(toolsAsked(["analytics"], { analytics: null }, false)).toEqual(["analytics"]);
    for (const c of ["yes", "no"] as const) {
      expect(toolsAsked(["analytics"], { analytics: c }, false)).toEqual([]);
      expect(toolsAsked(["analytics"], { analytics: c }, true)).toEqual(["analytics"]);
    }
  });

  it("is kept for one store and one tool, and anything else kept there is no answer", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    keepChoice("Shop", "analytics", "yes");
    expect([keptChoice("shop", "analytics"), keptChoice("other", "analytics")]).toEqual(["yes", null]);
    kept.set(consentKey("other", "analytics"), "maybe");
    expect(keptChoice("other", "analytics")).toBeNull();
    vi.stubGlobal("localStorage", undefined);
    expect(keptChoice("shop", "analytics")).toBeNull();
    expect(() => keepChoice("shop", "analytics", "no")).not.toThrow();
  });
});

describe("coming back", () => {
  it("a yes stays; a no holds for the visit and he is asked again a day later", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    let now = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    keepChoice("a", "analytics", "yes");
    keepChoice("b", "analytics", "no");
    const both = () => [keptChoice("a", "analytics"), keptChoice("b", "analytics")];
    expect(both()).toEqual(["yes", "no"]);
    now += ASK_AGAIN_MS - 1;
    expect(both()).toEqual(["yes", "no"]);
    now += 1;
    expect(both()).toEqual(["yes", null]);
    /* refused again: another day */
    keepChoice("b", "analytics", "no");
    expect(both()).toEqual(["yes", "no"]);
    /* a clock put back doesn't hold him to it for ever */
    now -= 5 * ASK_AGAIN_MS;
    expect(both()).toEqual(["yes", null]);
  });
});

describe("the notice", () => {
  it("nothing to ask: nothing is drawn", () => expect(html("en", seat({ asking: [] }))).toBe(""));

  it("Accept and Refuse are the same button, in both languages, with the policy beside them", () => {
    for (const lang of ["en", "ar"] as const) {
      const page = html(lang, seat());
      const w = consentWords[lang];
      const buttons = [...page.matchAll(/<button[^>]*class="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[2], m[1]]);
      expect(buttons.map((b) => b[0])).toEqual([w.yes, w.no]);
      expect(buttons[0][1]).toBe(buttons[1][1]);
      expect(page).toContain(`href="/privacy?lang=${lang}"`);
      expect(page).toContain("Google");
      expect(page).not.toMatch(/[\u2013\u2014]/);
      /* opened again, it says what he chose */
      expect(html(lang, seat({ again: true, choices: { analytics: "yes" } }))).toContain(w.was.yes);
      expect(html(lang, seat({ again: true, choices: { analytics: "no" } }))).toContain(w.was.no);
    }
  });
});
