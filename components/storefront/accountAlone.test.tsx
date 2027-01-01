/* The customer's pages that stand alone (his account, the sign-in and the return page), as he uses them: opened by their
   address in the store itself or by an email's link, and pressed. This project tests without a page, so they are drawn by
   a small stand-in for React (`draw`), with stand-ins for the elements it hands to refs. */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicStoreOpen } from "../publicStore";
import type { CustomerOrder } from "@/server/returns";

/* ---------------- React, for components called by hand ---------------- */
type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const hand = vi.hoisted(() => ({ cells: [] as unknown[], at: 0, stale: false, effects: [] as (() => void)[] }));
vi.mock("react", async (real) => {
  const react = await real<typeof import("react")>();
  const cell = (first: () => object) => (hand.cells[hand.at++] ??= first()) as Cell;
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.every((x, i) => Object.is(x, b[i]));
  const useState = (first: unknown) => {
    const c = cell(() => ({ v: typeof first === "function" ? (first as () => unknown)() : first })) as Cell & { set?: (to: unknown) => void };
    c.set ??= (to) => {
      const v = typeof to === "function" ? (to as (x: unknown) => unknown)(c.v) : to;
      if (Object.is(v, c.v)) return;
      c.v = v;
      hand.stale = true;
    };
    return [c.v, c.set];
  };
  const memo = (make: () => unknown, deps?: unknown[]) => {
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
    useMemo: memo,
    useEffect,
    useLayoutEffect: useEffect,
    useCallback: (f: unknown, deps?: unknown[]) => memo(() => f, deps),
    useRef: (v: unknown) => cell(() => ({ current: v })),
    useId: () => "id",
    useContext: (c: { given?: unknown; _currentValue: unknown }) => c.given ?? c._currentValue,
    useSyncExternalStore: (_listen: unknown, get: () => unknown) => get(),
  };
});
/* the element a ref is given: it has a size, and holds the header's one row whose links may not fit */
class El {
  clientWidth = 1280;
  offsetHeight = 60;
  children = [];
  style = { setProperty() {}, removeProperty() {} };
  constructor(public tagName = "") {}
  querySelectorAll(q: string) { return this.tagName === "header" && q === "[data-fit]" ? [this] : []; }
  querySelector() { return null; }
  closest() { return null; }
  contains() { return false; }
  getBoundingClientRect() { return { left: 0, right: 1280, top: 0, bottom: 60, width: 1280, height: 60 }; }
  addEventListener() {} removeEventListener() {} setAttribute() {} removeAttribute() {} toggleAttribute() {} scrollIntoView() {} focus() {} scrollTo() {}
}
type Drawn = { type: unknown; props: Record<string, unknown> };
type Page = { all: Drawn[]; text: string };
const kept = new Map<string, unknown[]>();
const refs = new Map<string, { ref: unknown; el: El }>();
let root: ReactElement;
let here = new Set<string>();
const give = (ref: unknown, el: El | null) => (typeof ref === "function" ? ref(el) : ref && typeof ref === "object" && Object.assign(ref, { current: el }));
function walk(x: ReactNode, place: string, out: Page) {
  if (typeof x === "string" || typeof x === "number") return void (out.text += `${x} `);
  if (Array.isArray(x)) return x.forEach((y, i) => walk(y as ReactNode, `${place}.${i}`, out));
  if (!isValidElement<Record<string, unknown>>(x)) return;
  const { type, props, key } = x as ReactElement<Record<string, unknown>> & { type: unknown };
  const at = `${place}/${key ?? ""}${typeof type === "function" ? type.name : typeof type === "string" ? type : ""}`;
  here.add(at);
  out.all.push({ type, props });
  if (typeof type !== "function") {
    const c = type as { given?: unknown };
    if (type && typeof type === "object" && "value" in props) c.given = props.value;
    if (typeof type === "string" && props.ref && refs.get(at)?.ref !== props.ref) {
      const el = refs.get(at)?.el ?? new El(type);
      refs.set(at, { ref: props.ref, el });
      give(props.ref, el);
    }
    return walk(props.children as ReactNode, at, out);
  }
  Object.assign(hand, { cells: kept.get(at) ?? [], at: 0 });
  kept.set(at, hand.cells);
  walk((type as (p: object) => ReactNode)(props), at, out);
}
function draw(): Page {
  for (let i = 0; i < 50; i++) {
    const page = { all: [], text: "" };
    hand.stale = false;
    here = new Set();
    walk(root, "", page);
    /* what is no longer drawn starts anew the next time */
    for (const [at, r] of [...refs]) {
      if (here.has(at)) continue;
      refs.delete(at);
      give(r.ref, null);
    }
    for (const [at, cells] of [...kept]) {
      if (here.has(at)) continue;
      kept.delete(at);
      for (const c of cells as Cell[]) if (typeof c.stop === "function") c.stop();
    }
    hand.effects.splice(0).forEach((f) => f());
    if (!hand.stale) return page;
  }
  throw new Error("drawn again without end");
}
const settle = async () => {
  for (let i = 0; i < 12; i++) {
    draw();
    await new Promise((r) => setTimeout(r, 0));
  }
  return draw();
};
const words = (x: unknown): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(words).join("") : isValidElement<{ children?: ReactNode }>(x) ? words(x.props.children) : "");
const press = (says: string, e: object = { stopPropagation() {}, preventDefault() {} }) => {
  const b = draw().all.find((x) => x.type === "button" && words(x.props.children) === says);
  if (!b) throw new Error(`no button "${says}"`);
  return (b.props.onClick as (e: object) => unknown)(e);
};
/* one of what is drawn now (its absence says so) */
const one = (is: (x: Drawn) => boolean, page = draw()) => {
  const x = page.all.find(is);
  if (!x) throw new Error("not drawn");
  return x.props;
};
const has = (page: Page, type: string) => page.all.some((x) => x.type === type);

/* ---------------- the browser ---------------- */
const w = vi.hoisted(() => ({ lang: "ar", fits: 0, offline: false, answers: {} as Record<string, [number, unknown]>, seen: [] as string[] }));
vi.mock("../Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: w.lang, setLang: (l: string) => void (w.lang = l) }), usePrefsReady: () => true }));
vi.mock("next/navigation", async () => ({ ServerInsertedHTMLContext: (await vi.importActual<typeof import("react")>("react")).createContext(null), useRouter: () => ({ push() {}, replace() {}, refresh() {} }), usePathname: () => "/rose", useSearchParams: () => new URLSearchParams() }));
vi.mock("framer-motion", async (real) => ({ ...(await real<object>()), useReducedMotion: () => true }));
vi.mock("./headerFit", async (real) => ({ ...(await real<object>()), fitHeader: () => void w.fits++ }));
vi.mock("./Cart", async (real) => ({ ...(await real<object>()), CartPanel: () => null }));
vi.mock("./Footer", () => ({ Footer: () => null }));
vi.mock("../FileDrop", () => ({ FileDrop: () => null }));
/* a picture is read while the page goes on being drawn */
vi.mock("../designer/image", async (real) => ({ ...(await real<object>()), pickPicture: async (f: { name: string }) => (draw(), f.name.startsWith("bad") ? { problem: "damaged" } : { url: `data:image/jpeg;base64,${f.name}` }) }));

const storage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
const [local, tab] = [storage(), storage()];
const goto = (address: string) => void (win.location = Object.assign(new URL(address, "https://x.test"), { replace: (to: string) => goto(to) }) as never);
const win = Object.assign(new EventTarget(), {
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, scrollTo() {}, scrollY: 0, innerWidth: 1280, innerHeight: 844, localStorage: local, sessionStorage: tab,
  location: null as unknown as URL, matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  history: { state: null, pushState: (_s: unknown, _t: string, to: string) => goto(to), replaceState: (_s: unknown, _t: string, to: string) => goto(to) },
});
/* the parts of the form asked for by their id: how each was brought into view */
const parts = (id: string) => ({
  offsetHeight: 300,
  querySelector: () => ({ focus: (how?: { preventScroll?: boolean }) => void w.seen.push(`focus ${id}${how?.preventScroll ? "" : " and scroll"}`) }),
  scrollIntoView: () => void w.seen.push(`view ${id}: ${alerts().join(", ")}`),
});
const doc = Object.assign(new EventTarget(), { visibilityState: "visible", activeElement: null, documentElement: new El(), body: { style: {} }, getElementById: parts, querySelector: () => null, querySelectorAll: () => [], title: "" });
Object.assign(globalThis, { HTMLElement: El, Element: El, Node: El, window: win, localStorage: local, sessionStorage: tab, document: doc, ResizeObserver: class { observe() {} disconnect() {} unobserve() {} }, IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} }, requestAnimationFrame: (f: () => void) => setTimeout(f, 0), cancelAnimationFrame: clearTimeout, getComputedStyle: () => ({ getPropertyValue: () => "" }) });
Object.defineProperty(globalThis, "location", { configurable: true, get: () => win.location });
Object.defineProperty(globalThis, "history", { configurable: true, get: () => win.history });
vi.stubGlobal("fetch", async (url: string) => {
  if (w.offline) throw new TypeError("offline");
  const [status, body] = Object.entries(w.answers).find(([k]) => url.endsWith(k))?.[1] ?? [404, {}];
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
});
const alerts = () => draw().all.filter((x) => x.props.role === "alert").map((x) => words(x.props.children));

const { StorefrontTheme } = await import("./StorefrontTheme");
const { VisitorStoreContext } = await import("./visitorStore");
const { PausedReturns } = await import("./PausedReturns");
const { ReturnLink } = await import("../ReturnLink");
const { NOBODY, setMe } = await import("./ShopperAccount");
const { defaultConfig } = await import("./config");
/* (loaded when one opens them; here at once) */
await Promise.all([import("./ShopperPages"), import("./ReturnRequest"), import("./themeStyles/mawja")]);
const { mawjaConfig } = await import("./mawjaTheme");

const TOKEN = "t".repeat(43);
const store: PublicStoreOpen = {
  status: "open", design: {}, template: null, products: [], pages: null, freeDelivery: { on: false, min: 0 }, returns: true,
  setup: { name: "Rose shop", description: "", color: "#ae72ff", phone: "", slug: "rose", logo: "", pickup: false, shipping: null },
};
const open = async (address: string, more: Partial<PublicStoreOpen> = {}, config: unknown = { ...defaultConfig, sections: [] }) => {
  goto(address);
  const it = { ...store, ...more };
  root = <VisitorStoreContext.Provider value={it}><StorefrontTheme config={config as typeof defaultConfig} onlyLang={it.onlyLang} /></VisitorStoreContext.Provider>;
  return settle();
};
/* one line of three pieces at 10 JOD, sold for less when the order had a discount */
const line = (i: number, net = 30_000) => ({ i, name: `Oud ${i}`, qty: 3, left: 3, price: 10, paid: { qty: 3, left: 3, net, netLeft: net }, ok: true });
const order = (x: Partial<CustomerOrder> = {}): CustomerOrder => ({ number: 1042, until: Date.now() + 86_400_000, today: Math.floor(Date.now() / 86_400_000), days: 7, mail: true, state: "ok", lines: [line(0)], returns: [], ...x });
const RETURN = `/rose?account=returns#r=${TOKEN}`;

beforeEach(() => {
  kept.clear();
  refs.clear();
  hand.effects.length = 0;
  local.clear();
  tab.clear();
  Object.assign(w, { lang: "ar", fits: 0, offline: false, answers: { "/me": [200, { signedIn: false }], "/return/open": [200, { result: "ok", order: order() }] }, seen: [] });
  setMe(NOBODY);
});

describe("the store's header", () => {
  it("is not there at all while his account stands alone, so no theme can show it (Mawja did), and comes back after", async () => {
    const page = await open("/rose?account=signin", {}, { ...mawjaConfig("ar", { samples: false }), sections: [] });
    expect(page.text).toContain("العودة إلى المتجر");
    expect(has(page, "header")).toBe(false);
    press("العودة إلى المتجر");
    expect(has(await settle(), "header")).toBe(true);
  });
  it("is measured again when it comes back, as the screen may have been turned meanwhile", async () => {
    await open("/rose?account=signin");
    const before = w.fits;
    press("العودة إلى المتجر");
    await settle();
    expect(w.fits).toBeGreaterThan(before);
  });
});

describe("the language button", () => {
  const signedIn = { "/me": [200, { signedIn: true, name: "Sara", account: "a" }], "/orders": [200, { result: "ok", account: "a", orders: [] }] } as typeof w.answers;
  it.each([["the sign-in", "/rose?account=signin", {}, "Sign in"], ["the account", "/rose?account=orders", signedIn, "No orders yet"], ["the return page", RETURN, {}, "What do you want to return?"]] as const)("%s has it, and it switches the page", async (_, address, answers, says) => {
    Object.assign(w.answers, answers);
    const page = await open(address);
    expect(page.text).not.toContain(says);
    press("English");
    expect((await settle()).text).toContain(says);
    press("العربية");
    expect((await settle()).text).not.toContain(says);
    expect(win.location.href).toContain(address);
  });
  it("a store in one language has none", async () => {
    for (const onlyLang of ["ar", "en"] as const) {
      const all = (await open("/rose?account=signin", { onlyLang })).all.filter((x) => x.type === "button").map((x) => words(x.props.children));
      expect(all.filter((x) => x === "English" || x === "العربية")).toEqual([]);
    }
  });
});

describe("the emailed link", () => {
  it("opens the return page in the email's language; an older or Arabic one names none", async () => {
    w.answers["/api/public/return"] = [200, { result: "ok", slug: "rose" }];
    for (const [hash, to] of [[`#r=${TOKEN}&lang=en`, `/rose?lang=en&account=returns#r=${TOKEN}`], [`#r=${TOKEN}`, RETURN]]) {
      kept.clear();
      goto(`/return${hash}`);
      root = <ReturnLink />;
      await settle();
      expect(win.location.href).toBe(`https://x.test${to}`);
    }
  });
});

describe("a paused store's return page", () => {
  it("its name, its notice and the form are of one width", async () => {
    goto(RETURN);
    root = <PausedReturns store={store} />;
    const page = await settle();
    expect(page.text).toContain("ماذا تريد أن ترجع؟");
    const widths = page.all.flatMap((x) => String(x.props.className ?? "").match(/(?<![\w-])(?:has-\[\.rqf-box\]:)?max-w-\S+/g) ?? []);
    expect(new Set(widths)).toEqual(new Set(["max-w-xl", "has-[.rqf-box]:max-w-[740px]"]));
  });
});

describe("the return form", () => {
  const form = async (lang: "ar" | "en", o = order()) => {
    w.lang = lang;
    w.answers["/return/open"] = [200, { result: "ok", order: o }];
    await open(RETURN);
    for (let i = 0; i < 2; i++) (one((x) => x.props["aria-label"] === (lang === "ar" ? "أكثر" : "More")).onClick as () => void)();
    return draw();
  };
  const submit = async () => {
    (one((x) => x.type === "form").onSubmit as (e: object) => void)({ preventDefault() {} });
    return settle();
  };
  const fill = (what: "reason" | "note") =>
    what === "note"
      ? (one((x) => x.type === "textarea").onChange as (e: object) => void)({ target: { value: "It leaks" } })
      : (one((x) => x.type === "input" && x.props.type === "radio").onChange as () => void)();

  it("a picture that could not be read is said, wherever it was among the good ones", async () => {
    for (const files of [["bad", "good"], ["good", "bad"], ["bad", "good", "good2"], ["bad"]]) {
      kept.clear();
      await form("en");
      (one((x) => typeof x.props.onFiles === "function").onFiles as (f: object[]) => void)(files.map((name) => ({ name })));
      await settle();
      expect(alerts(), files.join()).toEqual(["This picture couldn't be read. Try another one."]);
      expect(draw().text).toContain(`${files.length - 1} / 3`);
    }
  });
  it.each([["ar", "اختر السبب.", "اكتب للمتجر تفاصيل المشكلة.", "تعذّر الاتصال. حاول مرة أخرى."], ["en", "Choose why.", "Tell the store what the problem is.", "Couldn't connect. Try again."]] as const)("not sent, in %s: the question or the button is brought into view with its message", async (lang, why, note, net) => {
    await form(lang);
    fill("note");
    await submit();
    expect(w.seen).toEqual(["focus id-why", `view id-why: ${why}`]);
    w.seen = [];
    fill("reason");
    (one((x) => x.type === "textarea").onChange as (e: object) => void)({ target: { value: "" } });
    await submit();
    expect(w.seen).toEqual(["focus id-note", `view id-note: ${note}`]);
    w.seen = [];
    fill("note");
    w.offline = true;
    const page = await submit();
    expect(w.seen).toEqual([`view id-send: ${net}`]);
    /* the message is above the button */
    const at = (f: (x: Drawn) => boolean) => page.all.findIndex(f);
    expect(at((x) => x.props.role === "alert")).toBeLessThan(at((x) => x.type === "button" && x.props.type === "submit"));
  });
  it.each([["ar", "المجموع بعد الخصم", "المجموع "], ["en", "Total after the discount", "Total "]] as const)("in %s, the total is what the pieces were sold for, and says when a discount is in it", async (lang, after, plain) => {
    const total = (p: Page) => one((x) => x.props.className === "rqf-total", p).children;
    const said = (x: unknown) => { const page: Page = { all: [], text: "" }; walk(x as ReactNode, "total", page); return page.text; };
    expect(said(total(await form(lang, order({ lines: [line(0, 15_000)] }))))).toMatch(new RegExp(`^${after} 10 `));
    kept.clear();
    tab.clear();
    const whole = said(total(await form(lang)));
    expect(whole).toMatch(new RegExp(`^${plain}20 `));
  });
});

describe("his mobile", () => {
  it("shows with its 0, and the 0 he types stays, as the box's own error tells him to write it", async () => {
    Object.assign(w.answers, { "/me": [200, { signedIn: true, name: "Sara", account: "a" }], "/profile": [200, { result: "ok", account: "a", profile: { name: "Sara", firstName: "Sara", lastName: "", phone: "795550100", email: "s@example.test", promo: true } }] });
    await open("/rose?account=profile");
    const box = () => one((x) => x.props.id === "sh-phone") as { value: string; onChange: (e: object) => void };
    expect(box().value).toBe("0795550100");
    box().onChange({ target: { value: "" } });
    for (const k of "0612345") box().onChange({ target: { value: box().value + k } });
    expect(box().value).toBe("0612345");
  });
});
