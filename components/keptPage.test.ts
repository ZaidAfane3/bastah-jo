/* Back to a page the browser kept whole (components/keptPage.ts): as he left it when it is the same for everyone and
   nothing changed since; anything else is covered as he leaves and loaded again. (A stand-in for the browser: this project
   tests without a page.) */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let merchant = false;
vi.mock("./accountMarks", () => ({ merchantHere: () => merchant }));

let reload = vi.fn();
let style: { opacity: string };
/* a box he writes in: `over`: in a window over the page */
class Box {
  static heard: string[] = [];
  tagName = "INPUT";
  id = "";
  readOnly = false;
  #value = "";
  constructor(public name: string, value = "", public type = "text", public over = false) { this.#value = value; }
  get value() { return this.#value; }
  set value(v: string) { this.#value = v; }
  closest(q: string) { return q === '[role="dialog"]' && this.over ? {} : null; }
  dispatchEvent(e: Event) { Box.heard.push(`${this.name} ${e.type} ${this.#value}`); return true; }
}
let doc: { cookie: string; fields: Box[] };
let win: EventTarget & { location: { reload: () => void; href: string; hostname: string; pathname: string; search: string } };
let fetched = vi.fn();
let beacon = vi.fn();
/* the browser's storage: its keys are its own */
class Kept {
  get length() { return Object.keys(this).length; }
  key(i: number) { return Object.keys(this)[i] ?? null; }
  getItem(k: string) { return (this as unknown as Record<string, string>)[k] ?? null; }
  setItem(k: string, v: string) { (this as unknown as Record<string, string>)[k] = v; }
  removeItem(k: string) { Reflect.deleteProperty(this, k); }
}
/* the messages a page passes to itself, `sent` in all; each is handed over by hand */
let sent = 0;
let handOver: (() => void) | null = null;
class Channel {
  static all: Channel[] = [];
  onmessage: (() => void) | null = null;
  open = true;
  constructor(public name: string) { Channel.all.push(this); }
  postMessage() {
    sent++;
    handOver = () => Channel.all.forEach((c) => c !== this && c.open && c.name === this.name && c.onmessage?.());
  }
  close() { this.open = false; }
}
let nav: Record<string, unknown> = {};
/* this visit's entry in the tab's history: it stays over a load, and is there again on Back */
class Entry {
  state: Record<string, unknown> | null = { next: 1 };
  replaceState(state: Record<string, unknown>) { this.state = state; }
}
let entry = new Entry();
/* what the page hears of his typing */
let heard: Record<string, (e: Event) => void> = {};
/* what waits for the page to be read whole */
let parsed: (() => void) | null = null;
let whole = true;
const go = (type: "pagehide" | "pageshow", persisted = true) => win.dispatchEvent(Object.assign(new Event(type), { persisted }));
const covered = () => style.opacity === "0";
const moveTo = (url: string) => {
  const u = new URL(url, "https://bastah.co");
  win.location = { reload, href: u.href, hostname: u.hostname, pathname: u.pathname, search: u.search };
};
/* a page loaded at this address */
async function at(url: string, fields: Box[] = [], tab: object = new Kept()) {
  vi.resetModules();
  merchant = false;
  reload = vi.fn();
  style = { opacity: "" };
  doc = { cookie: "seen-lang=ar", fields };
  win = new EventTarget() as typeof win;
  moveTo(url);
  fetched = vi.fn(() => Promise.resolve());
  beacon = vi.fn(() => true);
  Object.assign(win, { fetch: fetched });
  parsed = null;
  sent = 0;
  handOver = null;
  Channel.all = [];
  vi.stubGlobal("BroadcastChannel", Channel);
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", { sendBeacon: beacon });
  vi.stubGlobal("document", { get cookie() { return doc.cookie; }, documentElement: { style }, get readyState() { return whole ? "complete" : "loading"; }, querySelectorAll: (q: string) => doc.fields.filter((b) => q.includes('"password"') || b.type !== "password"), addEventListener: (t: string, f: () => void) => { if (t === "DOMContentLoaded") parsed = f; else heard[t] = f; } });
  vi.stubGlobal("History", Entry);
  vi.stubGlobal("history", entry);
  Object.assign(win, { history: entry });
  heard = {};
  vi.stubGlobal("localStorage", new Kept());
  vi.stubGlobal("sessionStorage", tab);
  vi.stubGlobal("performance", { getEntriesByType: () => [{ type: "navigate", transferSize: 900, decodedBodySize: 4000, ...nav, name: win.location.href }] });
  /* the page's first script (app/layout.tsx) */
  const { diskCopyScript } = await import("./openPage");
  new Function("window", "document", diskCopyScript)(win, document);
  const m = await import("./keptPage");
  m.watchKeptPage();
  return m;
}
beforeEach(() => void ([nav, entry] = [{}, new Entry()]));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const loadsAgain = (change?: () => void) => {
  go("pagehide");
  change?.();
  go("pageshow");
  return reload.mock.calls.length > 0 && covered();
};

it("a website page comes back as it was; a page not kept is left alone", async () => {
  await at("/pricing?utm_source=ig");
  go("pagehide", false);
  expect(covered()).toBe(false);
  expect(loadsAgain()).toBe(false);
  expect([covered(), reload.mock.calls.length]).toEqual([false, 0]);
});

it("anything this browser keeps changed meanwhile: loaded again", async () => {
  for (const change of [
    () => void ((localStorage as unknown as Record<string, string>)["bastah-cart:yasmin"] = "1"),
    () => void ((sessionStorage as unknown as Record<string, string>)["bastah-lang-tab"] = "en"),
    () => void (doc.cookie = "seen-lang=en"),
  ]) {
    await at("/pricing");
    expect(loadsAgain(change)).toBe(true);
  }
});

it("a browser that keeps nothing for the site (storage blocked): loaded again, as before", async () => {
  await at("/pricing");
  vi.stubGlobal("localStorage", new Proxy({}, { ownKeys: () => { throw new Error("blocked"); } }));
  expect(loadsAgain()).toBe(true);
});

it("after ten minutes: loaded again", async () => {
  await at("/pricing");
  vi.useFakeTimers({ now: Date.now() });
  expect(loadsAgain(() => vi.setSystemTime(Date.now() + 10 * 60_000 + 1))).toBe(true);
});

it("his own things are covered as he leaves, before the page is kept", async () => {
  const cases: [string, () => void][] = [
    ["/pricing", () => void (merchant = true)],
    /* opened inside the page since it was loaded */
    ["/", () => moveTo("/dashboard")],
    ["/", () => moveTo("/signup")],
    ["/pricing", () => moveTo("/pricing?token=x")],
    /* words in a window over the page (a report of the store), or a password */
    ["/pricing", () => void (doc.fields = [new Box("a"), new Box("report", "my number", "text", true)])],
    ["/pricing", () => void (doc.fields = [new Box("p", "secret", "password")])],
    /* a store that says nothing: closed, or still opening. The same at a merchant's own domain, whose top is no page of Bastah's */
    ["/yasmin", () => {}],
    ["https://www.my-shop.com/", () => {}],
  ];
  for (const [url, then] of cases) {
    await at(url);
    then();
    go("pagehide");
    expect(covered(), url).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    go("pageshow");
    expect(reload, url).toHaveBeenCalledTimes(1);
  }
});

it("a store says so itself, and reads itself again as he comes back", async () => {
  for (const url of ["/yasmin?p=3", "https://www.my-shop.com/?p=3"]) {
    const m = await at(url);
    let bare = true;
    const back = vi.fn();
    const gone = m.storeHere({ plain: () => bare, back });
    expect(loadsAgain()).toBe(false);
    expect(back).toHaveBeenCalledTimes(1);
    for (const change of [() => moveTo("/yasmin?account=orders"), () => void (moveTo(url), (bare = false)), () => void ((bare = true), gone())]) {
      style.opacity = "";
      reload.mockClear();
      change();
      expect(loadsAgain()).toBe(true);
    }
    expect(back).toHaveBeenCalledTimes(1);
  }
});

it("a page opened private is not touched", async () => {
  await at("/dashboard");
  loadsAgain();
  expect([covered(), reload.mock.calls.length]).toEqual([false, 0]);
});

const afterDisk = () => new Promise((r) => setTimeout(r, 200));
it("Back drawn from the disk with no question to the server: loaded again, once", async () => {
  nav = { type: "back_forward", transferSize: 0 };
  await at("/pricing");
  expect(covered()).toBe(true);
  await afterDisk();
  expect(reload).toHaveBeenCalledTimes(1);
  for (nav of [{ type: "back_forward", transferSize: 300 }, { type: "reload", transferSize: 0 }, { type: "navigate", transferSize: 0 }]) {
    await at("/pricing");
    await afterDisk();
    expect([covered(), reload.mock.calls.length]).toEqual([false, 0]);
  }
});

/* what a store keeps in this tab while an order has no answer: the real one (storefront/checkoutAttempt.ts) */
const KEY = "11111111-1111-1111-1111-111111111111";
async function sending(url: string) {
  const m = await at(url);
  const { keepAttempt, keptAttempt } = await import("./storefront/checkoutAttempt");
  keepAttempt("yasmin", "basket", { key: KEY, of: "", fp: "{}" });
  return { m, keyLeft: () => keptAttempt("yasmin", "basket")?.key, answerCame: () => keepAttempt("yasmin", "basket", null) };
}
const later = () => new Promise((r) => setTimeout(r));

it("an order's answer that comes once the page is left changes nothing: the new load still has its key to ask about", async () => {
  /* as soon as he has left, and as the browser wakes the page */
  for (const wake of [false, true]) {
    const x = await sending("/yasmin");
    go("pagehide");
    if (wake) go("pageshow");
    else await later();
    x.answerCame();
    expect(x.keyLeft()).toBe(KEY);
    /* nor is it sent again, nor counted */
    const sent = window.fetch("/api/public/store/yasmin/orders", { method: "POST" });
    expect(await Promise.race([sent.then(() => "answered"), later().then(() => "never")])).toBe("never");
    expect(navigator.sendBeacon("/x")).toBe(true);
    expect([fetched.mock.calls.length, beacon.mock.calls.length]).toEqual([0, 0]);
  }
});

it("a page that may not come back makes the browser throw it away: it passes itself a message until it is gone", async () => {
  await at("/yasmin");
  go("pagehide", false);
  expect(sent).toBe(0);
  go("pagehide");
  for (let i = 1; i < 5; i++) {
    expect(sent).toBe(i);
    handOver?.();
  }
  /* it was kept all the same: no more of it */
  go("pageshow");
  handOver?.();
  expect(sent).toBe(5);
  expect(reload).toHaveBeenCalledTimes(1);
  /* one that may is left in peace */
  await at("/pricing");
  expect(loadsAgain()).toBe(false);
  expect(sent).toBe(0);
});

it("what the page saves as he leaves is still saved (the basket)", async () => {
  await at("/yasmin");
  const { pageLocal } = await import("./pageStorage");
  win.addEventListener("pagehide", () => pageLocal.setItem("basket", "1"));
  win.addEventListener("visibilitychange", () => pageLocal.setItem("basket", `${pageLocal.getItem("basket")}2`));
  go("pagehide");
  win.dispatchEvent(new Event("visibilitychange"));
  expect(pageLocal.getItem("basket")).toBe("12");
  await later();
  pageLocal.setItem("basket", "3");
  pageLocal.removeItem("basket");
  expect(localStorage.getItem("basket")).toBe("12");
});

it("a page that comes back as it was goes on noting and asking", async () => {
  await at("/pricing");
  const { pageTab } = await import("./pageStorage");
  expect(loadsAgain()).toBe(false);
  await later();
  pageTab.setItem("a", "1");
  expect(sessionStorage.getItem("a")).toBe("1");
  void window.fetch("/x");
  expect(fetched).toHaveBeenCalledTimes(1);
});

it("a page with words in a plain form comes back as it was, words and all, with no load", async () => {
  for (const [url, box] of [["/contact", new Box("message", "Hello")], ["/en/contact", new Box("email", "a@b.jo", "email")], ["/pricing", new Box("q", "oud", "search")]] as const) {
    await at(url, [box]);
    expect(loadsAgain(), url).toBe(false);
    expect([sent, covered(), box.value]).toEqual([0, false, box.value]);
  }
});

it("a load made here gives back the words he typed, once, to their own boxes, as if typed; never a password or what was in a window", async () => {
  const page = () => [new Box("name"), new Box("name"), new Box("message"), new Box("report", "", "text", true), new Box("pass", "", "password")];
  const wrote = () => [new Box("name"), new Box("name", "Rana"), new Box("message", "Hello"), new Box("report", "private", "text", true), new Box("pass", "secret", "password")];
  /* kept, then changed meanwhile; drawn from the disk */
  for (const disk of [false, true]) {
    Box.heard = [];
    nav = disk ? { type: "back_forward", transferSize: 0 } : {};
    const tab = new Kept();
    await at("/contact", disk ? wrote() : wrote().slice(0, 3), tab);
    if (disk) await afterDisk();
    else loadsAgain(() => void (doc.cookie = "seen-lang=en"));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(tab)).not.toMatch(/secret|private/);
    nav = { type: "reload" };
    const fields = page();
    await at("/contact", fields, tab);
    expect(fields.map((b) => b.value)).toEqual(["", "Rana", "Hello", "", ""]);
    expect(Box.heard).toEqual(["name input Rana", "message input Hello"]);
    expect(tab.length).toBe(0);
  }
  /* not on another page, nor over what he wrote since */
  for (const [url, has, want] of [["/pricing", "", ""], ["/contact", "New", "New"]]) {
    const tab = new Kept();
    tab.setItem("bastah-typed", JSON.stringify({ at: "https://bastah.co/contact", text: [["INPUT  message 1", "Old"]] }));
    const box = new Box("message", has);
    await at(url, [box], tab);
    expect([box.value, tab.length]).toEqual([want, 0]);
  }
});

it("a page Chrome drew from its disk is covered at once, and loaded again once the browser has given back what he typed", async () => {
  nav = { type: "back_forward", deliveryType: "cache", transferSize: 300 };
  const tab = new Kept();
  const box = new Box("message");
  whole = false;
  await at("/contact", [box], tab);
  whole = true;
  expect([covered(), reload.mock.calls.length]).toEqual([true, 0]);
  parsed?.();
  await later();
  /* the browser gives it back only now, whenever that is */
  expect(reload).not.toHaveBeenCalled();
  box.value = "Hello";
  await afterDisk();
  expect(reload).toHaveBeenCalledTimes(1);
  nav = { type: "reload", deliveryType: "cache" };
  const empty = new Box("message");
  await at("/contact", [empty], tab);
  expect([empty.value, covered(), parsed]).toEqual(["Hello", false, null]);
});

it("what he typed is in this visit's own entry of the history: a page drawn from the disk needs no waiting for the browser, which may never give it back", async () => {
  vi.useFakeTimers();
  const tab = new Kept();
  await at("/contact", [new Box("message", "Hello"), new Box("pass", "secret", "password")], tab);
  entry.state = { next: 1 };
  heard.input(new Event("input"));
  vi.advanceTimersByTime(300);
  expect(entry.state).toEqual({ next: 1, bastahText: [["INPUT  message 1", "Hello"]] });
  /* straight from the box to a link: at once */
  entry.state = { next: 1 };
  heard.change(new Event("change"));
  expect(entry.state).toHaveProperty("bastahText");
  /* he left, and is back: the page is ready before the browser gave anything back, and its own start takes nothing away */
  nav = { type: "back_forward", deliveryType: "cache", transferSize: 300 };
  await at("/contact", [new Box("message")], tab);
  expect([covered(), reload.mock.calls.length, tab.length]).toEqual([true, 1, 1]);
  nav = { type: "reload" };
  const box = new Box("message");
  await at("/contact", [box], tab);
  expect([box.value, tab.length]).toEqual(["Hello", 0]);
  /* loaded again by himself: empty, as always */
  const own = new Box("message");
  await at("/contact", [own], tab);
  expect([own.value, entry.state]).toEqual(["", { next: 1 }]);
});

it("what he sent is not in the history's entry, nor what he typed on an address of his own or as he moved on", async () => {
  vi.useFakeTimers();
  const box = new Box("message", "Hello");
  await at("/contact", [box]);
  expect(entry.state).toHaveProperty("bastahText");
  heard.submit(new Event("submit"));
  box.value = "";
  vi.advanceTimersByTime(3000);
  expect(entry.state).toEqual({ next: 1 });
  for (const own of [true, false]) {
    await at("/yasmin", []);
    if (own) moveTo("/yasmin?account=profile");
    doc.fields = [new Box("name", "Rana")];
    heard.input(new Event("input"));
    if (!own) moveTo("/yasmin?p=3");
    vi.advanceTimersByTime(300);
    expect(entry.state).toEqual({ next: 1 });
  }
});

it("a form drawn again just after is filled again, but never once he has pressed anything", async () => {
  vi.useFakeTimers();
  const tab = new Kept();
  tab.setItem("bastah-typed", JSON.stringify({ at: "https://bastah.co/contact", text: [["INPUT  message 1", "Hello"]] }));
  const box = new Box("message");
  await at("/contact", [box], tab);
  expect(box.value).toBe("Hello");
  box.value = "";
  vi.advanceTimersByTime(300);
  expect(box.value).toBe("Hello");
  win.dispatchEvent(new Event("pointerdown"));
  box.value = "";
  vi.advanceTimersByTime(9000);
  expect(box.value).toBe("");
});

it("nothing typed on an address of his own is carried over", async () => {
  const tab = new Kept();
  await at("/yasmin", [new Box("q")], tab);
  moveTo("/yasmin?account=profile");
  doc.fields = [new Box("name", "Rana")];
  expect(loadsAgain()).toBe(true);
  expect(tab.length).toBe(0);
});

it("a store's page where the cart, a checkout or his account was opened once, or an order has no answer, is never kept", () => {
  const src = readFileSync("components/storefront/StorefrontTheme.tsx", "utf8");
  expect(src).toContain("opened.current ||= !!acct || cartOpen || !!quick;");
  /* never taken back */
  expect(src.match(/opened\.current/g)).toHaveLength(2);
  expect(src).toContain('plain: () => ready.current && !opened.current && meNow().status === "out" && !keptAttempt(visitSlug, "basket") && !keptAttempt(visitSlug, "quick"),');
});

it("an order that is in: the basket is kept without it in the same step that forgets its key", () => {
  const src = readFileSync("components/storefront/Cart.tsx", "utf8");
  const placed = src.match(/if \(done === "basket" && orderTo\) basketBought\(orderTo, [^]*?keepAttempt\(orderTo \?\? "", done, memory/)?.[0] ?? "await";
  /* nothing waits in between */
  expect(placed).not.toMatch(/\bawait\b|\.then\(|setTimeout/);
});
