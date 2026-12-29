/* The Meta Pixel of a public store (pixel.ts): nothing without Allow, an ID and a public page; only product numbers and
   amounts in an event; Meta's script in its own frame, with the address it is given; an order told once. */
import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Pixel from "./pixel";
import { cookieJar } from "./frameStorage";
import { pixelMayRun } from "./usePixel";

const ID = "123456789012345";
const HOME = "https://bastah.co/rose";
let P: typeof Pixel;
type Call = { args: unknown[]; at: string };
type Fbq = { (...a: unknown[]): void; callMethod?: (...a: unknown[]) => void; queue: unknown[][]; disablePushState?: boolean };
type Script = { src: string; onload: () => void; onerror: () => void };
type Win = { at: string; fbq: Fbq; history: unknown; document: unknown };
type Frame = { src: string; referrerPolicy: string; style: Record<string, string>; on: boolean; win: Win; load: () => void; on_?: Record<string, (e: unknown) => void>; script: Script; remove: () => void };
let frames: Frame[] = [];
let calls: Call[] = [];
let page = { href: HOME };
const kept = new Map<string, string>();
const cookies: string[] = [];

/* a page and its frames, as much of them as pixel.ts touches. `arrive`: Meta's script has loaded, and the Pixel's settings after it. */
function makeFrame() {
  const f = { src: "", referrerPolicy: "", style: {}, on: false } as unknown as Frame;
  let onload = () => {};
  const win = { at: "about:blank", history: { replaceState: (_a: unknown, _b: string, url: string) => (win.at = url) }, document: { createElement: () => ({}), addEventListener: (when: string, fn: (e: unknown) => void) => void ((f.on_ ??= {})[when] = fn), cookie: "shared=1", head: { appendChild: (s: Script) => (f.script = s) } } } as unknown as Win;
  f.win = win;
  f.load = () => onload();
  f.remove = () => void (f.on = false);
  frames.push(f);
  return Object.assign(f, { contentWindow: win, setAttribute: () => {}, addEventListener: (_: string, fn: () => void) => (onload = fn) });
}
const arrive = (f: Frame, settings = true) => {
  const q = f.win.fbq;
  const take = (...args: unknown[]) => void calls.push({ args, at: f.win.at });
  q.callMethod = take;
  for (const args of q.queue.splice(0)) take(...args);
  f.script.onload();
  if (settings) f.on_!.load({ target: { src: `https://connect.facebook.net/signals/config/${ID}` } });
};
const doc = (f: Frame) => f.win.document as { cookie: string };
const sent = () => calls.filter((c) => c.args[0] === "trackSingle").map((c) => ({ name: c.args[2], more: c.args[4] as { eventID: string }, at: c.at }));

beforeEach(async () => {
  vi.resetModules();
  frames = [];
  calls = [];
  kept.clear();
  cookies.length = 0;
  page = { href: HOME };
  vi.stubGlobal("window", { location: { get href() { return page.href; }, hostname: "bastah.co" } });
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("sessionStorage", { getItem: () => null });
  vi.stubGlobal("document", { createElement: makeFrame, body: { appendChild: (f: Frame) => (f.on = true) }, set cookie(v: string) { cookies.push(v); } });
  P = await import("./pixel");
});

describe("when it may run", () => {
  const yes = { id: ID, choice: "yes", open: true, quiet: false } as const;
  it("only with an ID, Allow, and a public page", () => {
    expect(pixelMayRun(yes)).toBe(true);
    for (const no of [{ id: "" }, { choice: "no" }, { choice: null }, { choice: undefined }, { open: false }, { quiet: true }] as const) expect(pixelMayRun({ ...yes, ...no }), JSON.stringify(no)).toBe(false);
  });

  it("nothing is loaded or sent before it is started, whatever happens in the store", () => {
    P.sendPixel(P.pageView());
    P.sendPixel(P.addToCart(1, 2, 5));
    P.sendPurchase(7, [{ id: 1, qty: 1 }], 5);
    expect(frames).toEqual([]);
    expect(kept.size).toBe(0);
  });

  it("not with a wrong ID", () => {
    for (const id of ["", "12345", "12345678901a", "1".repeat(21), "123456789012345');alert(1)//"]) P.startPixel(id, "rose");
    expect(frames).toEqual([]);
  });

  it("one place starts it, one file names Meta's script, and never a theme", () => {
    /* one search of the files for all three */
    const found = execFileSync("git", ["grep", "--untracked", "-E", "startPixel\\(|usePixel\\(|connect\\.facebook\\.net", "--", "app", "components", "public"], { encoding: "utf8" }).split("\n").map((l) => ({ file: l.slice(0, l.indexOf(":")), text: l.slice(l.indexOf(":") + 1) }));
    const having = (re: RegExp) => Array.from(new Set(found.filter((l) => re.test(l.text) && /\.(tsx?|html|js)$/.test(l.file) && !/\.test\./.test(l.file)).map((l) => l.file))).sort();
    expect(having(/\bstartPixel\(/)).toEqual(["components/storefront/pixel.ts", "components/storefront/usePixel.ts"]);
    expect(having(/connect\.facebook\.net/)).toEqual(["components/storefront/pixel.ts"]);
    expect(having(/\busePixel\(/)).toEqual(["components/storefront/StorefrontTheme.tsx", "components/storefront/usePixel.ts"]);
  }, 30_000);
});

describe("the address Meta is given", () => {
  const at = (rest: string, slug = "rose") => P.pixelAddress(`https://bastah.co${rest}`, slug);
  it("the store's public pages, with the ad he came from and nothing he typed", () => {
    expect(at("/rose")).toBe(HOME);
    expect(at("/rose?p=12&lang=en")).toBe(`${HOME}?p=12`);
    expect(at("/rose?q=0791234567")).toBe(HOME);
    expect(at("/rose?page=about&fbclid=IwAR1&utm_source=ig&ref=x")).toBe(`${HOME}?page=about&fbclid=IwAR1&utm_source=ig`);
    /* a label that holds an email, also one encoded twice, or a mobile number */
    for (const v of ["sara@example.com", "sara%2540example.com", "0791234567", "%2B962-79-123-4567"]) expect(at(`/rose?utm_content=${v}`), v).toBe(HOME);
    expect(at("/rose?p=x")).toBe(HOME);
  });
  it("none for a private one, or another page", () => {
    for (const x of ["/rose?cart=12-secret", "/rose?account=orders", "/rose?account=returns", "/rose#r=secret", "/rose?p=1#r=secret", "/return?t=secret", "/invoice?t=secret", "/unsubscribe?t=secret", "/dashboard", "/roses", "/%E0%A4%A"]) expect(at(x), x).toBeNull();
  });
});

describe("what an event holds", () => {
  it("product numbers, amounts and JOD, and nothing else of what it is given", () => {
    const line = { id: 3, qty: 2, name: "Sara", phone: "0791234567", email: "s@example.com", note: "call me", address: "Street 1", size: "M" };
    expect(P.initiateCheckout([line, { id: 4, qty: 1 }, line], 20.12345)).toEqual({
      name: "InitiateCheckout",
      data: { content_type: "product", content_ids: ["3", "4"], contents: [{ id: "3", quantity: 4 }, { id: "4", quantity: 1 }], value: 20.123, currency: "JOD", num_items: 5 },
    });
    expect(P.viewContent(3, 5)).toEqual({ name: "ViewContent", data: { content_type: "product", content_ids: ["3"], contents: [{ id: "3", quantity: 1 }], value: 5, currency: "JOD" } });
    expect(P.addToCart(3, 2, 5).data).toMatchObject({ value: 10, contents: [{ id: "3", quantity: 2 }] });
    /* no price yet: no amount */
    expect(P.viewContent(3, null).data).not.toHaveProperty("value");
    expect(P.pageView()).toEqual({ name: "PageView" });
  });
});

describe("an app's own cookies (frameStorage.ts)", () => {
  it("kept, read back, replaced and ended as in a browser, over a new page too", () => {
    const jar = cookieJar("meta", "rose");
    jar.set("_fbp=fb.1.2=3; Max-Age=60; Domain=.co; Path=/; SameSite=Lax");
    jar.set("here=1");
    jar.set("old=1; expires=Thu, 01 Jan 1970 00:00:00 GMT");
    jar.set("no-name");
    expect(jar.get().split("; ").sort()).toEqual(["_fbp=fb.1.2=3", "here=1"]);
    /* a new page: the ones without an end are gone */
    const next = cookieJar("meta", "Rose");
    expect(next.get()).toBe("_fbp=fb.1.2=3");
    next.set("_fbp=x; max-age=0; expires=Fri, 01 Jan 2100 00:00:00 GMT");
    expect(next.get()).toBe("");
    expect(kept.size).toBe(0);
  });
});

describe("Meta's script", () => {
  const start = () => {
    P.startPixel(ID, "rose");
    return frames[0];
  };

  it("runs in a hidden frame that is not told the page's address, with nothing automatic and no details of the visitor", () => {
    const f = start();
    expect(f).toMatchObject({ src: "/frames/meta-pixel.html", referrerPolicy: "no-referrer", on: true, style: { display: "none" } });
    f.load();
    expect(f.script.src).toBe("https://connect.facebook.net/en_US/fbevents.js");
    expect(f.win.fbq.disablePushState).toBe(true);
    arrive(f);
    expect(calls.map((c) => c.args)).toEqual([["set", "autoConfig", false, ID], ["init", ID]]);
  });

  it("each event goes with the address it happened at, also those from before the script came", () => {
    const f = start();
    P.sendPixel(P.pageView());
    page.href = `${HOME}?p=3&q=0791234567`;
    P.sendPixel(P.viewContent(3, 5));
    f.load();
    expect(calls).toEqual([]);
    arrive(f);
    page.href = `${HOME}?page=about`;
    P.sendPixel(P.pageView());
    expect(sent().map((x) => [x.name, x.at])).toEqual([["PageView", HOME], ["ViewContent", `${HOME}?p=3`], ["PageView", `${HOME}?page=about`]]);
  });

  it("a quick tap before the Pixel's settings came: each event still has its own address; and they never wait for good", () => {
    vi.useFakeTimers();
    try {
      P.startPixel(ID, "rose");
      frames[0].load();
      P.sendPixel(P.pageView());
      arrive(frames[0], false);
      page.href = `${HOME}?p=3`;
      P.sendPixel(P.viewContent(3, 5));
      expect(sent()).toEqual([]);
      frames[0].on_!.load({ target: { src: "https://connect.facebook.net/en_US/other.js" } });
      expect(sent()).toEqual([]);
      frames[0].on_!.load({ target: { src: `https://connect.facebook.net/signals/config/${ID}?v=2` } });
      expect(sent().map((c) => [c.name, c.at])).toEqual([["PageView", HOME], ["ViewContent", `${HOME}?p=3`]]);
      P.stopPixel();
      P.startPixel(ID, "rose");
      frames[1].load();
      P.sendPixel(P.pageView());
      arrive(frames[1], false);
      vi.advanceTimersByTime(8_000);
      expect(sent()).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("nothing from a private page", () => {
    const f = start();
    f.load();
    arrive(f);
    for (const x of ["?cart=1-secret", "?account=orders", "#r=secret"]) {
      page.href = HOME + x;
      P.sendPixel(P.pageView());
    }
    expect(sent()).toEqual([]);
  });

  it("a checkout begun is told once, however often he goes back to the basket; the next one counts again", () => {
    const names = () => sent().map((x) => x.name);
    /* before Allow nothing goes, and it isn't counted as told */
    P.sendCheckout("basket", [{ id: 3, qty: 1 }], 5);
    const f = start();
    f.load();
    arrive(f);
    for (let i = 0; i < 3; i++) P.sendCheckout("basket", [{ id: 3, qty: 1 + i }], 5);
    expect(names()).toEqual(["InitiateCheckout"]);
    /* "Buy it now" is a checkout of its own */
    P.sendCheckout("quick", [{ id: 4, qty: 1 }], 5);
    P.sendCheckout("basket", [{ id: 3, qty: 1 }], 5);
    expect(names()).toHaveLength(2);
    P.checkoutOver("rose", "basket");
    P.sendCheckout("basket", [{ id: 3, qty: 1 }], 5);
    P.sendCheckout("quick", [{ id: 4, qty: 1 }], 5);
    expect(names()).toHaveLength(3);
  });

  it("an order once, with an id that is not its number; not again after a reload", async () => {
    let f = start();
    f.load();
    arrive(f);
    P.sendPurchase(1042, [{ id: 3, qty: 1 }], 9.5);
    P.sendPurchase(1042, [{ id: 3, qty: 1 }], 9.5);
    P.sendPurchase(1043, [{ id: 3, qty: 1 }], 9.5);
    expect(sent().map((x) => x.name)).toEqual(["Purchase", "Purchase"]);
    const [a, b] = sent();
    expect(a.more.eventID).toMatch(/^[0-9a-f]{32}$/);
    expect(a.more.eventID).not.toBe(b.more.eventID);
    /* the ids are random letters and numbers, so 104 can be in one by chance: the rest of what was sent is looked at */
    expect(JSON.stringify(calls).replace(/"eventID":"[0-9a-f]{32}"/g, "")).not.toContain("104");
    /* the page opened again, in the same browser */
    vi.resetModules();
    P = await import("./pixel");
    P.startPixel(ID, "rose");
    f = frames[frames.length - 1];
    f.load();
    arrive(f);
    P.sendPurchase(1042, [{ id: 3, qty: 1 }], 9.5);
    expect(sent()).toHaveLength(2);
  });

  it("a store that changed its link: the same order is still told once, and a refusal clears what was kept under the old link", async () => {
    P.startPixel(ID, "rose", "seat-1");
    let f = frames[frames.length - 1];
    f.load();
    arrive(f);
    doc(f).cookie = "_fbp=rose-1; max-age=999; path=/";
    P.sendPurchase(1042, [{ id: 3, qty: 1 }], 9.5);
    expect(sent()).toHaveLength(1);
    /* opened again at its new link */
    vi.resetModules();
    P = await import("./pixel");
    page.href = "https://bastah.co/rose-new";
    P.startPixel(ID, "rose-new", "seat-1");
    f = frames[frames.length - 1];
    f.load();
    arrive(f);
    P.sendPurchase(1042, [{ id: 3, qty: 1 }], 9.5);
    expect(sent()).toHaveLength(1);
    expect(doc(f).cookie).toContain("_fbp=rose-1");
    P.forgetPixel("seat-1");
    expect(Array.from(kept.keys()).filter((k) => k.startsWith("bastah-app:"))).toEqual([]);
  });

  it("Decline after Allow: the frame and this store's cookies of Meta go, another store's stay, and nothing more is sent", () => {
    const f = start();
    f.load();
    arrive(f);
    doc(f).cookie = "_fbp=rose-1; max-age=999; domain=.bastah.co; path=/";
    kept.set("bastah-app:meta:lily", "x");
    P.forgetPixel("rose");
    P.sendPixel(P.pageView());
    expect(f.on).toBe(false);
    expect(sent()).toEqual([]);
    expect(Array.from(kept.keys())).toEqual(["bastah-app:meta:lily"]);
  });

  it("from one store to another: a new frame, the first one gone, and neither sees the other's events or cookies", () => {
    const a = start();
    a.load();
    arrive(a);
    P.sendPixel(P.pageView());
    doc(a).cookie = "_fbp=rose-1; max-age=999; domain=.bastah.co";
    doc(a).cookie = "_fbc=ad-of-rose; max-age=999";
    page.href = "https://bastah.co/lily?p=9";
    /* the first store's Pixel can't send the second store's page, even before the second one starts */
    P.sendPixel(P.pageView());
    P.startPixel("999999999999999", "lily");
    const b = frames[1];
    b.load();
    arrive(b);
    P.sendPixel(P.viewContent(9, 4));
    expect([a.on, b.on]).toEqual([false, true]);
    expect(calls.filter((c) => c.args[0] === "trackSingle").map((c) => [c.args[1], c.args[2], c.at])).toEqual([[ID, "PageView", HOME], ["999999999999999", "ViewContent", "https://bastah.co/lily?p=9"]]);
    expect(doc(b).cookie).toBe("");
    doc(b).cookie = "_fbp=lily-1; max-age=999";
    expect(doc(a).cookie).toBe("_fbp=rose-1; _fbc=ad-of-rose");
    /* the browser's own cookies were never touched */
    expect(cookies).toEqual([]);
  });

  it("Meta's script finds nothing the browser keeps for Bastah: no drafts, no searches, no cookies", () => {
    kept.set("recent-searches", '["rash cream"]');
    kept.set("bastah-checkout:rose", '{"name":"Sara","phone":"0791234567"}');
    const f = start();
    f.load();
    const w = f.win as unknown as { localStorage: Storage; sessionStorage: Storage; indexedDB: unknown; cookieStore: unknown };
    expect(doc(f).cookie).toBe("");
    for (const s of [w.localStorage, w.sessionStorage]) {
      expect([s.length, s.key(0), s.getItem("recent-searches")]).toEqual([0, null, null]);
      s.setItem("x", "1");
      expect([s.length, s.getItem("x")]).toEqual([1, "1"]);
    }
    expect([w.indexedDB, w.cookieStore]).toEqual([undefined, undefined]);
    expect(kept.has("x")).toBe(false);
  });

  it("a browser that doesn't allow that gets no script at all", () => {
    const f = start();
    Object.defineProperty(f.win.document as object, "cookie", { configurable: false, value: "shared=1" });
    f.load();
    expect(f.script).toBeUndefined();
    expect(f.on).toBe(false);
  });

  it("an error in Meta's script never reaches the cart or the checkout", () => {
    const f = start();
    f.load();
    arrive(f);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    f.win.fbq.callMethod = () => {
      throw new Error("theirs");
    };
    expect(() => P.sendPixel(P.pageView())).not.toThrow();
    expect(() => P.sendCheckout("basket", [{ id: 3, qty: 1 }], 5)).not.toThrow();
    expect(() => P.sendPurchase(7, [{ id: 3, qty: 1 }], 5)).not.toThrow();
    warn.mockRestore();
  });

  it("blocked by the browser: it is taken away and the store goes on", () => {
    const f = start();
    f.load();
    f.script.onerror();
    expect(f.on).toBe(false);
    P.sendPixel(P.pageView());
    expect(sent()).toEqual([]);
  });
});
