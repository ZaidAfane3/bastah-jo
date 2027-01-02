/* A page opened whole is drawn in Arabic until the visitor's language is read (Prefs.tsx). What is written once, for him to
   keep, waits for it: the note over a ticket that may not have been sent, and the copy of a theme named for him. This project tests without a
   page, so a page is drawn here by a small stand-in for React (`draw`), with the real PrefsProvider. */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/* ---------------- React, for components called by hand ---------------- */
type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const hand = vi.hoisted(() => ({ cells: [] as unknown[], at: 0, stale: false, later: 0, effects: [] as (() => void)[] }));
vi.mock("react", async (real) => {
  const react = await real<typeof import("react")>();
  const cell = (first: () => object) => (hand.cells[hand.at++] ??= first()) as Cell;
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.every((x, i) => Object.is(x, b[i]));
  const useState = (first: unknown) => {
    const c = cell(() => ({ v: typeof first === "function" ? (first as () => unknown)() : first }));
    return [c.v, (to: unknown) => {
      const v = typeof to === "function" ? (to as (x: unknown) => unknown)(c.v) : to;
      if (Object.is(v, c.v)) return;
      c.v = v;
      hand.stale = true;
    }];
  };
  const useMemo = (make: () => unknown, deps?: unknown[]) => {
    const c = cell(() => ({}));
    if (!same(c.deps, deps)) Object.assign(c, { v: make(), deps });
    return c.v;
  };
  const useEffect = (run: () => unknown, deps?: unknown[]) => {
    const c = cell(() => ({}));
    if (same(c.deps, deps)) return;
    c.deps = deps;
    hand.effects.push(() => {
      if (typeof c.stop === "function") c.stop();
      c.stop = run();
    });
  };
  return {
    ...react,
    useState,
    useMemo,
    useEffect,
    useLayoutEffect: useEffect,
    useCallback: (f: unknown, deps?: unknown[]) => useMemo(() => f, deps),
    useRef: (v: unknown) => cell(() => ({ current: v })),
    useId: () => "id",
    useContext: (c: { given?: unknown; _currentValue: unknown }) => c.given ?? c._currentValue,
    startTransition: (run: () => void) => (hand.later++, run()),
    useSyncExternalStore: (_listen: unknown, get: () => unknown) => get(),
  };
});
/* what a page draws, with each component's state kept by its place */
type Drawn = { type: unknown; props: Record<string, unknown> };
type Page = { all: Drawn[]; text: string };
const kept = new Map<string, unknown[]>();
let root: ReactElement;
function walk(x: ReactNode, place: string, out: Page) {
  if (typeof x === "string" || typeof x === "number") return void (out.text += `${x} `);
  if (Array.isArray(x)) return x.forEach((y, i) => walk(y as ReactNode, `${place}.${i}`, out));
  if (!isValidElement<Record<string, unknown>>(x)) return;
  const { type, props, key } = x as ReactElement<Record<string, unknown>> & { type: unknown };
  const at = `${place}/${key ?? ""}${typeof type === "function" ? type.name : typeof type === "string" ? type : ""}`;
  if (typeof type !== "function") {
    const c = type as { $$typeof?: symbol; given?: unknown };
    if (type && typeof type === "object" && "value" in props) c.given = props.value;
    out.all.push({ type, props });
    return walk(props.children as ReactNode, at, out);
  }
  out.all.push({ type, props });
  Object.assign(hand, { cells: kept.get(at) ?? [], at: 0 });
  kept.set(at, hand.cells);
  walk((type as (p: object) => ReactNode)(props), at, out);
}
function draw(): Page {
  for (let i = 0; i < 50; i++) {
    const page = { all: [], text: "" };
    hand.stale = false;
    walk(root, "", page);
    hand.effects.splice(0).forEach((f) => f());
    if (!hand.stale) return page;
  }
  throw new Error("drawn again without end");
}

/* ---------------- the browser: a page just opened, by a merchant who chose English ---------------- */
const left = vi.hoisted(() => vi.fn(async (_lang: string) => null));
vi.mock("./themes", () => ({ leaveUnboughtTheme: left, findTheme: () => null, themeAddress: (id: string) => id }));
/* a store on a paid theme it did not buy, once the test says so */
const paid = vi.hoisted(() => ({ on: false }));
vi.mock("./merchantApi", async (real) => ({ ...(await real<object>()), onServer: () => paid.on }));
vi.mock("./themeAccess", () => ({ refreshThemeAccess: async () => true, themeAccess: () => ({ paid: new Set(["zz-paid"]), bought: new Set() }) }));
vi.mock("./store/memory", async (real) => ({ ...(await real<object>()), ready: async () => true, kindNow: () => ({ owned: [], custom: [], names: {}, active: "zz-paid" }) }));
vi.mock("./lateCode", () => ({ lateCode: (load: () => unknown) => load() }));
/* a drawer draws in its place */
vi.mock("react-dom", async (real) => ({ ...(await real<object>()), createPortal: (x: ReactNode) => x }));
vi.mock("next/navigation", async (real) => ({ ...(await real<object>()), usePathname: () => location.pathname, useServerInsertedHTML: () => {} }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
vi.mock("./FileDrop", () => ({ FileDrop: () => null }));
const location = new URL("https://x.test/support");
const storage = (kept: Record<string, string>) => ({ getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: (k: string) => void delete kept[k], key: () => null, length: 0 });
const [localStorage, sessionStorage] = [storage({ "seen-lang": "en" }), storage({})];
const win = Object.assign(new EventTarget(), { location, localStorage, sessionStorage, history: { state: null, replaceState: () => {} }, setTimeout, clearTimeout, matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }) });
const doc = Object.assign(new EventTarget(), { documentElement: { lang: "", dir: "", dataset: {} }, body: { style: {} }, cookie: "", visibilityState: "visible", querySelector: () => null, querySelectorAll: () => [], getElementById: () => null });
Object.assign(globalThis, { window: win, document: doc, localStorage, sessionStorage, location });
Object.assign(globalThis, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
vi.stubGlobal("fetch", async () => new Response("{}"));

const { PrefsProvider } = await import("./Prefs");
const { Support } = await import("./Support");
const { ThemeAccessNotice } = await import("./ThemeAccessNotice");

beforeEach(() => kept.clear());

describe("a page opened whole by a merchant who chose English", () => {
  it("opens Support with the ticket that may not have been sent, and says so in English", () => {
    sessionStorage.setItem("seen-ticket-draft:", JSON.stringify({ owner: "", subject: "My order", message: "It did not arrive yet.", category: 0, pictures: [] }));
    root = createElement(PrefsProvider, null, createElement(Support));
    const page = draw();
    const written = page.all.flatMap((x) => (x.type === "input" || x.type === "textarea" ? [x.props.value] : []));
    expect(written).toEqual(expect.arrayContaining(["My order", "It did not arrive yet."]));
    expect(page.text).toContain("This ticket may not have been sent when you left the page.");
  });
  it("opens Support with no ticket written for a link that once wrote one for a plan", () => {
    location.search = "?plan=growth&about=start";
    root = createElement(PrefsProvider, null, createElement(Support));
    const written = draw().all.flatMap((x) => (x.type === "input" || x.type === "textarea" ? [x.props.value] : []));
    location.search = "";
    expect(written.join(" ")).not.toMatch(/plan/i);
  });
  it("asks once for the free theme's words and his copy's name in English", async () => {
    paid.on = true;
    root = createElement(PrefsProvider, null, createElement(ThemeAccessNotice));
    draw();
    await vi.waitFor(() => expect(left).toHaveBeenCalled());
    paid.on = false;
    expect(left.mock.calls).toEqual([["en"]]);
  });
  /* told at once, React takes a page in view off again until the rest of its code comes */
  it("says the language is read without taking a page in view off, and at once for a hidden one", () => {
    const opened = (dataset: Record<string, string>) => {
      Object.assign(document.documentElement, { dataset });
      hand.later = 0;
      kept.clear();
      root = createElement(PrefsProvider, null, null);
      draw();
      return [hand.later, document.documentElement.dataset.boot];
    };
    expect([opened({}), opened({ boot: "1" })]).toEqual([[1, undefined], [0, undefined]]);
  });
  /* told while a store waits for its theme's file, or to be put in its place, React throws it away and draws it again
     (pagePlaced.ts); a page without such a file is told at once, whatever else waits in it */
  const part = { querySelector: () => ({}) };
  it.each([
    ["a store's theme file is on its way", { querySelectorAll: () => [{ sheet: null }] }, false],
    ["a store with its theme file is not in its place yet", { ...part, querySelectorAll: () => [{ sheet: {} }] }, false],
    ["a part of a page without a theme's file is not in its place yet", part, true],
  ])("while %s, the language waits only for a theme's file", (_, waiting, atOnce) => {
    vi.useFakeTimers();
    const calm = { querySelector: doc.querySelector, querySelectorAll: doc.querySelectorAll };
    try {
      Object.assign(document.documentElement, { dataset: {} });
      Object.assign(doc, waiting);
      hand.later = 0;
      root = createElement(PrefsProvider, null, null);
      draw();
      vi.advanceTimersByTime(3000);
      expect(hand.later).toBe(atOnce ? 1 : 0);
      Object.assign(doc, calm);
      vi.advanceTimersByTime(20);
      expect(hand.later).toBe(1);
      vi.advanceTimersByTime(3000);
      expect(hand.later).toBe(1);
    } finally {
      Object.assign(doc, calm);
      vi.useRealTimers();
    }
  });
  it("a theme's file that never comes is waited for ten seconds, no longer", () => {
    vi.useFakeTimers();
    const calm = doc.querySelectorAll;
    try {
      Object.assign(document.documentElement, { dataset: { boot: "1" } });
      Object.assign(doc, { querySelectorAll: () => [{ sheet: null }] });
      kept.clear();
      root = createElement(PrefsProvider, null, null);
      draw();
      vi.advanceTimersByTime(9900);
      expect(document.documentElement.dataset.boot).toBe("1");
      vi.advanceTimersByTime(200);
      expect(document.documentElement.dataset.boot).toBeUndefined();
    } finally {
      doc.querySelectorAll = calm;
      vi.useRealTimers();
    }
  });
});

/* The switch of the language, pressed on a page already open. Each of these kept something of the old one (language check,
   1 Jan 2027). */
describe("a switch of the language", () => {
  const at = (address: string) => {
    location.href = `https://x.test${address}`;
    Object.assign(win.history, { replaceState: (_: unknown, __: string, to: string) => void (location.href = new URL(to, location.href).href) });
    Object.assign(document.documentElement, { dataset: {} });
    return () => location.pathname + location.search + location.hash;
  };
  const press = (page: Page, which: (x: Drawn) => boolean) => {
    const button = page.all.find(which);
    expect(button).toBeTruthy();
    (button!.props.onClick as (e: object) => void)({ button: 0, preventDefault: () => {} });
    return draw();
  };
  const theSwitch = (x: Drawn) => x.type === "button" && "data-nav-item" in x.props;
  const theLink = (x: Drawn) => x.type === "a" && x.props.className === "lang";
  beforeEach(() => localStorage.setItem("seen-lang", "en"));
  afterAll(() => void (at("/support"), localStorage.setItem("seen-lang", "en")));

  it("on the website keeps the rest of the address, both ways", async () => {
    const { Nav } = await import("./Nav");
    const address = at("/en/pricing?utm_source=mail&x=1#growth");
    root = createElement(PrefsProvider, null, createElement(Nav));
    let page = press(draw(), theLink);
    expect(address()).toBe("/pricing?utm_source=mail&x=1#growth");
    page = press(page, theLink);
    expect(address()).toBe("/en/pricing?utm_source=mail&x=1#growth");
    /* and the link itself, opened in a new tab */
    (page.all.find(theLink)!.props.onPointerDown as () => void)();
    expect(draw().all.find(theLink)!.props.href).toBe("/pricing?lang=ar&utm_source=mail&x=1#growth");
  });

  it("is there on a page that doesn't exist, and a reload keeps the language chosen", async () => {
    const { MissingPage } = await import("./StoreNotice");
    const address = at("/en/nothing/here?a=1");
    root = createElement(PrefsProvider, null, createElement(MissingPage));
    let page = draw();
    expect(page.text).toContain("This page doesn't exist!");
    page = press(page, theSwitch);
    expect(page.text).toContain("الصفحة غير موجودة!");
    expect(address()).toBe("/nothing/here?a=1");
    page = press(page, theSwitch);
    expect(page.text).toContain("This page doesn't exist!");
    /* no store at an address of one part: the page with the magnifying glass has it too */
    at("/no-such-store");
    kept.clear();
    page = press(draw(), theSwitch);
    expect(page.text).toContain("المتجر غير موجود!");
  });

  it("on Bastah's unsubscribe page is kept in the address, and the link's own parts stay", async () => {
    const { BastahUnsubscribe } = await import("./BastahUnsubscribe");
    const open = (linkLang: "ar" | "en") => {
      kept.clear();
      root = createElement(PrefsProvider, null, createElement(BastahUnsubscribe, { token: "abc.1", linkLang, text: { ar: "نص", en: "Text" } }));
      return draw();
    };
    const address = at("/unsubscribe/bastah?t=abc.1");
    let page = open("ar");
    expect(address()).toBe("/unsubscribe/bastah?t=abc.1");
    page = press(page, theSwitch);
    expect(page.text).toContain("Bastah's marketing emails");
    expect(address()).toBe("/unsubscribe/bastah?t=abc.1&l=en");
    /* the same page loaded again: app/unsubscribe/bastah/page.tsx gives the address's language */
    expect(open("en").text).toContain("Bastah's marketing emails");
    press(draw(), theSwitch);
    expect(address()).toBe("/unsubscribe/bastah?t=abc.1&l=ar");
  });

  it("changes a message already on the screen: the forgotten password's", async () => {
    const { ForgotPassword } = await import("./ForgotPassword");
    const { LangSwitch } = await import("./Prefs");
    at("/signup?tab=login");
    root = createElement(PrefsProvider, null, [createElement(LangSwitch, { key: 1 }), createElement(ForgotPassword, { key: 2, initial: "sara", onBack: () => {}, onDone: () => {} })]);
    const form = draw().all.find((x) => x.type === "form")!;
    await (form.props.onSubmit as (e: object) => Promise<void>)({ preventDefault: () => {} });
    const error = (page: Page) => page.all.find((x) => x.props.role === "alert")?.props.children;
    const before = draw();
    expect(error(before)).toMatch(/^[A-Z][a-z]/);
    expect(error(press(before, theSwitch))).toMatch(/^[\u0600-\u06ff]/);
  });
});

/* (app/layout.tsx says it to every page; the not-found page then hides itself, as it is sent in Arabic) */
describe("an /en address", () => {
  const run = async (address: string, saved: string, missing: boolean) => {
    const { missingBootScript } = await import("./StoreNotice");
    const layout = readFileSync(path.join(__dirname, "../app/layout.tsx"), "utf8");
    const code = /const initScript = `\$\{langAddressScript\};([^`]+)`/.exec(layout)![1];
    const d = { lang: "ar", dir: "rtl", dataset: {} as Record<string, string> };
    const later: (() => void)[] = [];
    const told: Record<string, () => void> = {};
    const page = { documentElement: d };
    const go = new Function("document", "location", "localStorage", "addEventListener", "setTimeout", `${code};${missing ? missingBootScript : ""}`);
    go(page, new URL(`https://x.test${address}`), { getItem: () => saved }, (k: string, f: () => void) => void (told[k] = f), (f: () => void) => later.push(f));
    return { d, loaded: () => (told.load?.(), later.forEach((f) => f())) };
  };
  it("with no page is hidden until it is in English; a real one is never hidden", async () => {
    expect((await run("/en/nothing", "ar", true)).d).toEqual({ lang: "en", dir: "ltr", dataset: { boot: "1" } });
    expect((await run("/en/pricing", "ar", false)).d).toEqual({ lang: "en", dir: "ltr", dataset: {} });
    expect((await run("/nothing", "ar", true)).d).toEqual({ lang: "ar", dir: "rtl", dataset: {} });
  });
  it("is shown again when the page's code never runs", async () => {
    const { d, loaded } = await run("/en/nothing", "ar", true);
    loaded();
    expect(d.dataset).toEqual({});
  });
});
