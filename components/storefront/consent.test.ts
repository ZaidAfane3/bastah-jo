import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ASK_AGAIN_MS, consentKey, keepChoice, keptChoice, toolsAsked, type ConsentSeat } from "./consent";
import { ConsentNotice, consentWords } from "./ConsentNotice";
import { asksFirst } from "./cookieCountries";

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
    expect([keptChoice("shop", "analytics", true), keptChoice("other", "analytics", true)]).toEqual(["yes", null]);
    kept.set(consentKey("other", "analytics"), "maybe");
    expect(keptChoice("other", "analytics", true)).toBeNull();
    vi.stubGlobal("localStorage", undefined);
    expect(keptChoice("shop", "analytics", true)).toBeNull();
    expect(() => keepChoice("shop", "analytics", "no")).not.toThrow();
  });
});

describe("where he is", () => {
  const storage = () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  };
  it("Europe, the UK and a country not known are asked first; everyone else is not", () => {
    for (const c of ["DE", "fr", "GB", "NO", "CH", "RE", "XX", "T1", "", null, undefined, "Jordan"]) expect(asksFirst(c), String(c)).toBe(true);
    for (const c of ["JO", "jo", "SA", "AE", "EG", "US", "TR"]) expect(asksFirst(c), c).toBe(false);
  });
  it("outside Europe it runs unasked, and once he turns it off it stays off for good", () => {
    storage();
    let now = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    expect([keptChoice("shop", "analytics", false), keptChoice("shop", "analytics", true)]).toEqual(["yes", null]);
    keepChoice("shop", "analytics", "no");
    now += 400 * ASK_AGAIN_MS;
    expect([keptChoice("shop", "analytics", false), keptChoice("shop", "analytics", true)]).toEqual(["no", null]);
  });
  it("a browser that keeps nothing could not keep his no, so nothing runs by itself", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(keptChoice("shop", "analytics", false)).toBe("no");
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
    const both = () => [keptChoice("a", "analytics", true), keptChoice("b", "analytics", true)];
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

describe("Meta Pixel, for advertising", () => {
  it("asked in Europe and the UK only, and an answer to Google Analytics is never one to it", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    keepChoice("ads", "analytics", "yes");
    expect([keptChoice("ads", "advertising", true), keptChoice("ads", "advertising", false)]).toEqual([null, "yes"]);
    keepChoice("ads", "advertising", "no");
    expect([keptChoice("ads", "advertising", false), keptChoice("ads", "analytics", false)]).toEqual(["no", "yes"]);
  });
});

describe("the notice", () => {
  it("nothing to ask: nothing is drawn", () => expect(html("en", seat({ asking: [] }))).toBe(""));

  it("one line with Accept and Modify alike, in both languages, with the policy beside them", () => {
    for (const lang of ["en", "ar"] as const) {
      const page = html(lang, seat());
      const w = consentWords[lang];
      const buttons = [...page.matchAll(/<button[^>]*class="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[2], m[1]]);
      expect(buttons.map((b) => b[0])).toEqual([w.yes, w.modify]);
      expect(buttons[0][1]).toBe(buttons[1][1]);
      expect(page).toContain(`href="/privacy?lang=${lang}"`);
      expect(page).toContain("Google Analytics");
      expect(page).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("from the footer it opens on the switches, each as the tool is now", () => {
    for (const lang of ["en", "ar"] as const)
      for (const [c, on] of [["yes", "true"], ["no", "false"]] as const) {
        const page = html(lang, seat({ again: true, choices: { analytics: c } }));
        expect(page).toContain(`role="switch" aria-checked="${on}"`);
        expect(page).toContain(consentWords[lang].tools.analytics.text);
        expect(page).toContain(`>${consentWords[lang].save}<`);
        expect(page).not.toMatch(/[\u2013\u2014]/);
      }
  });
});
