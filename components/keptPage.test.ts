/* Back to a page the browser kept whole (components/keptPage.ts): as he left it when it is the same for everyone and
   nothing changed since; anything else is covered as he leaves and loaded again. (A stand-in for the browser: this project
   tests without a page.) */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let merchant = false;
vi.mock("./accountMarks", () => ({ merchantHere: () => merchant }));

let reload = vi.fn();
let style: { opacity: string };
let doc: { cookie: string; fields: { value: string }[] };
let win: EventTarget & { location: { reload: () => void; href: string; hostname: string; pathname: string; search: string } };
let nav: Record<string, unknown> = {};
const go = (type: "pagehide" | "pageshow", persisted = true) => win.dispatchEvent(Object.assign(new Event(type), { persisted }));
const covered = () => style.opacity === "0";
const moveTo = (url: string) => {
  const u = new URL(url, "https://bastah.co");
  win.location = { reload, href: u.href, hostname: u.hostname, pathname: u.pathname, search: u.search };
};
/* a page loaded at this address */
async function at(url: string) {
  vi.resetModules();
  merchant = false;
  reload = vi.fn();
  style = { opacity: "" };
  doc = { cookie: "seen-lang=ar", fields: [] };
  win = new EventTarget() as typeof win;
  moveTo(url);
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { get cookie() { return doc.cookie; }, documentElement: { style }, querySelectorAll: () => doc.fields });
  vi.stubGlobal("localStorage", {});
  vi.stubGlobal("sessionStorage", {});
  vi.stubGlobal("performance", { getEntriesByType: () => [{ type: "navigate", transferSize: 900, decodedBodySize: 4000, ...nav, name: win.location.href }] });
  const m = await import("./keptPage");
  m.watchKeptPage();
  return m;
}
beforeEach(() => void (nav = {}));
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
    /* words he wrote */
    ["/contact", () => void (doc.fields = [{ value: "" }, { value: "0791234567" }])],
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

it("Back drawn from the disk with no question to the server: loaded again, once", async () => {
  nav = { type: "back_forward", transferSize: 0 };
  await at("/pricing");
  expect(reload).toHaveBeenCalledTimes(1);
  for (nav of [{ type: "back_forward", transferSize: 300 }, { type: "reload", transferSize: 0 }, { type: "navigate", transferSize: 0 }]) {
    await at("/pricing");
    expect(reload).not.toHaveBeenCalled();
  }
});

it("a page to be loaded again says so from the moment he leaves, one that comes back as it was does not", async () => {
  let m = await at("/pricing");
  loadsAgain();
  expect(m.pageEnding()).toBe(false);
  m = await at("/yasmin");
  go("pagehide");
  expect(m.pageEnding()).toBe(true);
});
