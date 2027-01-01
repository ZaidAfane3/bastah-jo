/* Back to a page the browser kept whole (components/keptPage.ts): as he left it when it is the same for everyone and
   nothing changed since; anything else is covered as he leaves and loaded again. (A stand-in for the browser: this project
   tests without a page.) */
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let merchant = false;
vi.mock("./accountMarks", () => ({ merchantHere: () => merchant }));

let reload = vi.fn();
let style: { opacity: string };
/* a box he writes in; `is`: what it, or what holds it, is marked with */
class Box {
  constructor(public value: string, public type = "text", public is = "") {}
  closest(q: string) { return q.split(",").includes(this.is) ? this : null; }
}
const SEARCH = '[enterkeyhint="search"]';
const STAYS = "[data-stays]";
/* he types, ticks or picks in it */
const touch = (type: "input" | "change", box: Box) => win.dispatchEvent(Object.defineProperty(new Event(type), "target", { value: box }));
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
const later = () => new Promise((r) => setTimeout(r));
const go = (type: "pagehide" | "pageshow", persisted = true) => win.dispatchEvent(Object.assign(new Event(type), { persisted }));
const covered = () => style.opacity === "0";
const moveTo = (url: string) => {
  const u = new URL(url, "https://bastah.co");
  win.location = { reload, href: u.href, hostname: u.hostname, pathname: u.pathname, search: u.search };
};
/* a page loaded at this address */
async function at(url: string, fields: Box[] = []) {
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
  sent = 0;
  handOver = null;
  Channel.all = [];
  vi.stubGlobal("BroadcastChannel", Channel);
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", { sendBeacon: beacon });
  vi.stubGlobal("document", { get cookie() { return doc.cookie; }, documentElement: { style }, querySelectorAll: () => doc.fields });
  vi.stubGlobal("localStorage", new Kept());
  vi.stubGlobal("sessionStorage", new Kept());
  vi.stubGlobal("performance", { getEntriesByType: () => [{ type: "navigate", ...nav, name: win.location.href }] });
  const m = await import("./keptPage");
  m.watchKeptPage();
  return m;
}
beforeEach(() => void (nav = {}));
afterEach(async () => {
  vi.useRealTimers();
  /* what a page left in the last step still does */
  await later();
  vi.unstubAllGlobals();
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

it("another store opened meanwhile, which notes a cart number there, is no change; this store's own new number is", async () => {
  const note = (slug: string, v: string) => localStorage.setItem(`bastah-cart-key:${slug}`, v);
  for (const url of ["/", "/yasmin"]) {
    const m = await at(url);
    m.storeHere({ plain: () => true, back: vi.fn() });
    note("yasmin", "1");
    expect(loadsAgain(() => note("rose", "1")), url).toBe(false);
    expect(loadsAgain(() => note("rose", "2")), url).toBe(true);
    reload.mockClear();
    style.opacity = "";
    expect(loadsAgain(() => note("yasmin", "2")), url).toBe(true);
    /* he signed out: every number is forgotten */
    reload.mockClear();
    style.opacity = "";
    expect(loadsAgain(() => localStorage.removeItem("bastah-cart-key:rose")), url).toBe(true);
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
    /* words in any box but the form of /contact, or a password */
    ["/pricing", () => void (doc.fields = [new Box(""), new Box("my number")])],
    ["/pricing", () => void (doc.fields = [new Box("secret", "password")])],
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

it("a page that was not given the open header does nothing: signed in, his own address, PAGES_KEPT_FOR_BACK=off", async () => {
  for (const url of ["/pricing", "/yasmin", "https://www.my-shop.com/"]) {
    nav = { serverTiming: [{ name: "cfL4", description: "x" }, { name: "back", description: "off" }] };
    await at(url, [new Box("Hello")]);
    expect(loadsAgain(() => void (doc.cookie = "seen-lang=en")), url).toBe(false);
    expect([covered(), sent], url).toEqual([false, 0]);
    /* a proxy took the word away: it guards itself */
    nav = { serverTiming: [] };
    await at(url);
    expect(loadsAgain(() => void (doc.cookie = "seen-lang=en")), url).toBe(true);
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

it("words typed on a store's page: it is not kept, and they are noted nowhere (he may sign out on another page)", async () => {
  for (const url of ["/yasmin", "https://www.my-shop.com/"]) {
    for (const box of [new Box("Rana"), new Box("rana@example.test", "email"), new Box("0791234567", "tel"), new Box("secret", "password")]) {
      const m = await at(url, [new Box(""), box]);
      m.storeHere({ plain: () => true, back: vi.fn() });
      const before = JSON.stringify([localStorage, sessionStorage]);
      go("pagehide");
      expect([covered(), sent], box.value).toEqual([true, 1]);
      expect(JSON.stringify([localStorage, sessionStorage])).toBe(before);
    }
    /* a search or a price to filter by is no word of his; a tick box says nothing by being there */
    const m = await at(url, [new Box("oud", "search", SEARCH), new Box("5", "text", STAYS), new Box("on", "checkbox"), new Box("scam", "radio")]);
    m.storeHere({ plain: () => true, back: vi.fn() });
    expect(loadsAgain()).toBe(false);
  }
});

it("what he typed, ticked or picked in a window he closed again (a report of the store): the page is not kept", async () => {
  for (const url of ["/yasmin", "https://www.my-shop.com/", "/pricing"]) {
    for (const [type, box] of [["input", new Box("They took my money", "textarea")], ["input", new Box("rana@example.test", "email")], ["change", new Box("fake", "radio")], ["change", new Box("", "file")], ["change", new Box("amman", "select-one")]] as const) {
      const m = await at(url);
      m.storeHere({ plain: () => true, back: vi.fn() });
      touch(type, box);
      /* nothing of it is on screen any more */
      go("pagehide");
      expect([covered(), sent], `${url} ${box.type}`).toEqual([true, 1]);
    }
    /* the search, the filters and the order of a list are no one's */
    const m = await at(url);
    m.storeHere({ plain: () => true, back: vi.fn() });
    touch("input", new Box("oud", "text", SEARCH));
    touch("change", new Box("price-up", "select-one", STAYS));
    expect(loadsAgain(), url).toBe(false);
  }
});

it("what is marked as no one's: the filters and the order of a list, and the website's own form, nothing else", () => {
  const files = (readdirSync("components", { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx") && !f.includes(".test."));
  const marked = files.flatMap((f) => (readFileSync(`components/${f}`, "utf8").match(/<[^<]*\bdata-stays\b/g) ?? []).map((x) => `${f} ${x.split(/\s/)[0]}`));
  expect(marked.sort()).toEqual(["site/contact.tsx <form", "storefront/ShopFilters.tsx <div", "storefront/ShopFilters.tsx <label"]);
  /* and every box of a search in a store says so itself */
  const theme = readFileSync("components/storefront/StorefrontTheme.tsx", "utf8");
  expect(theme.match(/enterKeyHint="search"/g)).toEqual(theme.match(/<input\b/g)?.map(() => 'enterKeyHint="search"'));
});

it("words typed in the website's form come back with the page, which no load of ours empties", async () => {
  for (const change of [undefined, () => void (doc.cookie = "seen-lang=en")]) {
    await at("/contact", [new Box("Hello", "textarea", STAYS)]);
    touch("input", doc.fields[0]);
    expect(loadsAgain(change)).toBe(false);
    expect([covered(), sent]).toEqual([false, 0]);
  }
});

it("a store's page where the cart, a checkout or his account was opened once, or an order has no answer, is never kept", () => {
  const src = readFileSync("components/storefront/StorefrontTheme.tsx", "utf8");
  expect(src).toContain("opened.current ||= !!acct || cartOpen || !!quick;");
  /* never taken back */
  expect(src.match(/opened\.current/g)).toHaveLength(2);
  expect(src).toContain('plain: () => ready.current && !opened.current && meNow().status === "out" && !keptAttempt(visitSlug, "basket") && !keptAttempt(visitSlug, "quick") && queryNow.current.trim() === (new URLSearchParams(window.location.search).get("q") ?? "").trim(),');
});

it("an order that is in: the basket is kept without it in the same step that forgets its key", () => {
  const src = readFileSync("components/storefront/Cart.tsx", "utf8");
  const placed = src.match(/if \(done === "basket" && orderTo\) basketBought\(orderTo, [^]*?keepAttempt\(orderTo \?\? "", done, memory/)?.[0] ?? "await";
  /* nothing waits in between */
  expect(placed).not.toMatch(/\bawait\b|\.then\(|setTimeout/);
});

it("a page that is loaded again after all is not counted as a visit before it, as that load counts itself", () => {
  const theme = readFileSync("components/storefront/StorefrontTheme.tsx", "utf8");
  expect(theme.match(/setRound\(/g)).toHaveLength(1);
  expect(theme).toContain("refreshNow.current?.(true).then((stays) => stays && setRound((n) => n + 1));");
  expect(readFileSync("app/[slug]/PublicStore.tsx", "utf8")).toMatch(/loadAgain\(\);\s*return false;/);
});
