/* The name that changes by itself on the page about the AI apps (AppTurn.tsx, appTurns.ts): its order and times, when it
   waits, that it leaves nothing behind, and what a screen reader, a search engine and a visitor who asked for less motion get. */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar" }));
vi.mock("@/components/useSiteContent", () => ({ useSiteLang: () => page.lang }));

import { AI_APP_IDS, AI_APPS } from "@/components/aiApps";
import { AppTitle } from "./AppTurn";
import { startAppTurns } from "./appTurns";
import { CLAUDE_PAGE_WORDS } from "./claudeContent";

/* a page of our own: a tab that can be hidden, a screen the name can leave, and the visitor's wish for less motion */
function world() {
  const heard = { tab: new Set<() => void>(), less: new Set<() => void>() };
  const doc = { hidden: false, addEventListener: (_: string, f: () => void) => heard.tab.add(f), removeEventListener: (_: string, f: () => void) => heard.tab.delete(f) };
  const less = { matches: false, addEventListener: (_: string, f: () => void) => heard.less.add(f), removeEventListener: (_: string, f: () => void) => heard.less.delete(f) };
  let tell: (seen: { isIntersecting: boolean }[]) => void = () => {};
  const off = vi.fn();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { matchMedia: () => less });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(f: typeof tell) {
      tell = f;
    }
    observe() {}
    disconnect = off;
  });
  return {
    heard,
    off,
    screen: (on: boolean) => tell([{ isIntersecting: on }]),
    tab: (hidden: boolean) => ((doc.hidden = hidden), heard.tab.forEach((f) => f())),
    less: (asked: boolean) => ((less.matches = asked), heard.less.forEach((f) => f())),
  };
}
const start = () => {
  const shown: string[] = [];
  const stop = startAppTurns({} as Element, (at) => shown.push(AI_APP_IDS[at]));
  return { shown, stop };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the turns", () => {
  it("Claude 5 seconds, ChatGPT 5, Perplexity 3, and round again", () => {
    const w = world();
    const { shown } = start();
    w.screen(true);
    for (const [wait, then] of [[5000, "chatgpt"], [5000, "perplexity"], [3000, "claude"], [5000, "chatgpt"]] as const) {
      const before = shown.length;
      vi.advanceTimersByTime(wait - 1);
      expect(shown.length).toBe(before);
      vi.advanceTimersByTime(1);
      expect(shown.slice(before)).toEqual([then]);
    }
  });

  it("wait while the tab is hidden, and go on after it", () => {
    const w = world();
    const { shown } = start();
    w.screen(true);
    vi.advanceTimersByTime(4000);
    w.tab(true);
    vi.advanceTimersByTime(60_000);
    expect([shown, vi.getTimerCount()]).toEqual([[], 0]);
    w.tab(false);
    vi.advanceTimersByTime(5000);
    expect(shown).toEqual(["chatgpt"]);
  });

  it("wait while the name is off the screen, also before it was ever on it", () => {
    const w = world();
    const { shown } = start();
    vi.advanceTimersByTime(60_000);
    expect(shown).toEqual([]);
    w.screen(true);
    vi.advanceTimersByTime(5000);
    w.screen(false);
    vi.advanceTimersByTime(60_000);
    expect([shown, vi.getTimerCount()]).toEqual([["chatgpt"], 0]);
  });

  it("stand still with less motion asked for, also when it is asked for later", () => {
    const w = world();
    const { shown } = start();
    w.less(true);
    w.screen(true);
    vi.advanceTimersByTime(60_000);
    expect(shown).toEqual([]);
    w.less(false);
    vi.advanceTimersByTime(5000);
    w.less(true);
    vi.advanceTimersByTime(60_000);
    expect([shown, vi.getTimerCount()]).toEqual([["chatgpt"], 0]);
  });

  it("leave nothing behind", () => {
    const w = world();
    const { shown, stop } = start();
    w.screen(true);
    stop();
    expect([vi.getTimerCount(), w.heard.tab.size, w.heard.less.size, w.off.mock.calls.length]).toEqual([0, 0, 0, 1]);
    vi.advanceTimersByTime(60_000);
    expect(shown).toEqual([]);
  });
});

describe("the title", () => {
  const html = (lang: "en" | "ar") => {
    page.lang = lang;
    return renderToStaticMarkup(createElement(AppTitle, { title: CLAUDE_PAGE_WORDS.hero.title }));
  };
  const read = (s: string) => s.replace(/<span class="turn" aria-hidden="true">.*$/, "").replace(/<[^>]+>/g, "");

  it.each([["en", "Bastah in Claude, ChatGPT and Perplexity"], ["ar", "بسطة في Claude وChatGPT وPerplexity"]] as const)("%s: is read as one steady sentence with the three names, once", (lang, sentence) => {
    expect(read(html(lang))).toBe(sentence);
  });

  it("the server sends the three names with their marks, and Claude's shows", () => {
    const out = html("en");
    const turn = out.slice(out.indexOf('class="turn"'));
    for (const id of AI_APP_IDS) expect(turn).toContain(`<bdi>${AI_APPS[id].name}</bdi>`);
    expect(turn.match(/data-turn="on"/g)).toHaveLength(1);
    expect(turn.indexOf('data-turn="on"')).toBeLessThan(turn.indexOf("Claude</bdi>"));
  });

  it("moves with transform and opacity only, and gives its place to the steady sentence with less motion", () => {
    const css = readFileSync("components/site/appTurn.css", "utf8");
    const moved = [...css.matchAll(/transition:([^;}]+)/g)].flatMap((m) => m[1].replace(/\([^)]*\)/g, "").split(",").map((t) => t.trim().split(" ")[0]));
    expect([...new Set(moved)].sort()).toEqual(["opacity", "transform"]);
    const less = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(less).toMatch(/\.turn\{display:none\}/);
    expect(less).toMatch(/\.turn-all\{position:static/);
  });
});
