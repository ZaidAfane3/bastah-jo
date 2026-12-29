import { readFileSync } from "node:fs";
import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addToCart, beginCheckout, cameFrom, pageHref, pageView, storeNames, viewItem } from "./analytics";
import { mayRun } from "./useAnalytics";

/* A merchant's Google Analytics in his public store (analytics.ts, sealedFrame.ts, public/frames/google-analytics.html):
   nothing before the visitor accepts or after he refuses, nothing private, and an order told once. */

const ID = "G-AB12CD34EF";
const page = readFileSync("public/frames/google-analytics.html", "utf8");

/* a browser's parts, as little as the code needs */
type Message = { start?: string; jar?: object; event?: string; data?: Record<string, unknown> };
type Frame = { attrs: Record<string, string>; src: string; referrerPolicy: string; removed: boolean; got: Message[]; contentWindow: { postMessage: (m: Message) => void }; style: { cssText: string }; setAttribute: (k: string, v: string) => void; remove: () => void };
type Listener = (e: { data: unknown; source: unknown }) => void;
let frames: Frame[];
let kept: Map<string, string>;
let heard: Listener[];
let load: () => Promise<typeof import("./analytics")>;
const say = (f: Frame, data: unknown, source: unknown = f.contentWindow) => heard.slice().forEach((l) => l({ data, source }));

beforeEach(() => {
  frames = [];
  kept = new Map();
  heard = [];
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), key: (i: number) => [...kept.keys()][i] ?? null, get length() { return kept.size; } };
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", { ...store, getItem: () => null });
  vi.stubGlobal("window", { location: { hostname: "bastah.co", origin: "https://bastah.co", search: "" }, addEventListener: (_: string, l: Listener) => heard.push(l), removeEventListener: (_: string, l: Listener) => (heard = heard.filter((x) => x !== l)), setTimeout: () => 1, clearTimeout: () => {} });
  vi.stubGlobal("document", {
    referrer: "https://www.instagram.com/somebody/?secret=1",
    visibilityState: "visible",
    addEventListener: () => {},
    removeEventListener: () => {},
    createElement: () => {
      const f: Frame = { attrs: {}, src: "", referrerPolicy: "", removed: false, got: [], style: { cssText: "" }, contentWindow: { postMessage: (m) => void f.got.push(m) }, setAttribute: (k, v) => void (f.attrs[k] = v), remove: () => void (f.removed = true) };
      return f;
    },
    body: { appendChild: (f: Frame) => frames.push(f) },
  });
  load = async () => {
    vi.resetModules();
    return import("./analytics");
  };
});
afterEach(() => vi.unstubAllGlobals());

const place = { address: "https://bastah.co/shop?p=3", title: "Mug · Shop" };
const order = { number: 1001, total: 14.5, delivery: 2, lines: [{ id: 3, name: "Mug", qty: 2, price: 6.25 }] };
const events = (f: Frame) => f.got.filter((m) => m.event);

describe("nothing before the visitor accepts, or after he refuses", () => {
  it("runs only with an ID, an accepted answer and a public page", () => {
    const yes = { id: ID, choice: "yes", path: "/shop" } as const;
    expect(mayRun(yes)).toBe(true);
    for (const not of [{ id: "" }, { choice: "no" }, { choice: null }, { choice: undefined }, { path: null }] as const) expect(mayRun({ ...yes, ...not })).toBe(false);
  });

  it("the store's events go nowhere while it doesn't run, and after a refusal its frame and its cookies are gone", async () => {
    const a = await load();
    a.track(a.pageView());
    a.trackPurchase(order);
    expect([frames.length, kept.size]).toEqual([0, 0]);

    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "ready" });
    say(frames[0], { k: "jar", v: { _ga: "GA1.1.5.6" } });
    expect(kept.get("bastah-ga:shop")).toContain("GA1.1.5.6");
    a.forgetAnalytics("shop");
    expect([frames[0].removed, kept.has("bastah-ga:shop"), heard.length]).toEqual([true, false, 0]);
    const n = frames[0].got.length;
    a.track(a.pageView());
    a.trackPurchase(order);
    expect([frames.length, frames[0].got.length]).toEqual([1, n]);
  });

  it("the frame's page loads nothing until the store starts it, and only for a real ID", () => {
    const f = openFrame();
    expect(f.scripts).toEqual([]);
    for (const bad of ["", "UA-123", 'G-AB12CD34EF"><script>', "g-ab12cd34ef", "GTM-ABCDEFG"]) f.send({ start: bad });
    f.send({ event: "page_view", data: {} });
    f.send({ start: ID }, {});
    expect(f.scripts).toEqual([]);
    f.send({ start: ID, jar: {} });
    expect(f.scripts).toEqual([`https://www.googletagmanager.com/gtag/js?id=${ID}`]);
    f.send({ start: "G-OTHER12345", jar: {} });
    expect(f.scripts).toHaveLength(1);
  });
});

describe("nothing private", () => {
  it("the page's address is the open page's own, with the campaign labels and nothing else of the browser's", () => {
    const at = (search: string, path = "/shop?p=3") => pageHref("https://bastah.co", path, search);
    expect(at("?cart=91-0123456789abcdef&account=orders&order=77&t=secret&q=0791234567&p=9")).toBe("https://bastah.co/shop?p=3");
    expect(at("?utm_source=bastah&utm_medium=email&utm_campaign=e12&cart=91-abc")).toBe("https://bastah.co/shop?p=3&utm_source=bastah&utm_medium=email&utm_campaign=e12");
    /* an email or a mobile number in a label */
    for (const bad of ["sara@example.com", "sara%2540example.com", "0791234567", "+962 79 123 4567", "00962791234567", "٠٧٩١٢٣٤٥٦٧", "for-0791234567-sara", "x".repeat(101)]) expect(at(`?utm_campaign=${encodeURIComponent(bad)}`), bad).toBe("https://bastah.co/shop?p=3");
    /* an ad's click: its kind, never its own code */
    expect(at("?gclid=Cj0abc")).toBe("https://bastah.co/shop?p=3&utm_source=google&utm_medium=cpc");
    expect(at(`?${["source", "medium", "campaign", "content", "term", "id"].map((k) => `utm_${k}=${"ع".repeat(90)}`).join("&")}`).length).toBeLessThanOrEqual(1000);
  });

  it("the site he came from by its name only, and never another page of Bastah", () => {
    expect(cameFrom("https://www.instagram.com/somebody/?x=1", "bastah.co")).toBe("https://www.instagram.com/");
    for (const none of ["https://bastah.co/other-store?p=1", "", "not an address", "android-app://com.whatsapp/"]) expect(cameFrom(none, "bastah.co")).toBe("");
  });

  it("the events hold products and amounts, whatever else the caller's objects have", async () => {
    const private_ = { phone: "0791234567", email: "sara@example.com", address: "Amman, street 5", note: "ring twice", customer: { name: "Sara" }, coupon: "SARA-X1" };
    const line = { id: 3, name: "Mug", qty: 2, price: 6.25, size: "L", ...private_ };
    const a = await load();
    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "ready" });
    for (const e of [pageView(), viewItem(line), addToCart(line), beginCheckout([line], 12.5)]) a.track(e);
    a.trackPurchase({ ...order, ...private_, lines: [line] } as never);
    const sent = JSON.stringify(frames[0].got);
    for (const x of ["0791234567", "sara", "Sara", "Amman", "ring twice", "SARA-X1", "somebody", "secret"]) expect(sent, x).not.toContain(x);
    const [, view, add, begin, buy] = events(frames[0]);
    const item = { item_id: "3", item_name: "Mug", price: 6.25 };
    expect(view).toMatchObject({ event: "view_item", data: { currency: "JOD", value: 6.25, items: [{ ...item, quantity: 1 }] } });
    expect(add).toMatchObject({ event: "add_to_cart", data: { currency: "JOD", value: 12.5, items: [{ ...item, quantity: 2 }] } });
    expect(begin).toMatchObject({ event: "begin_checkout", data: { currency: "JOD", value: 12.5 } });
    /* Google's rule: the value is without delivery, which goes beside it */
    expect(buy).toMatchObject({ event: "purchase", data: { transaction_id: "1001", currency: "JOD", value: 12.5, shipping: 2, items: [{ ...item, quantity: 2 }] } });
    for (const e of events(frames[0])) expect(e.data).toMatchObject({ page_location: place.address, page_title: place.title, page_referrer: "https://www.instagram.com/" });
  });

  it("after a discount the products come to the order's value: a product's own on that product, the rest by worth", async () => {
    const a = await load();
    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "ready" });
    /* buy 1 get 1 on the mug, and 3 off the order */
    const lines = [{ id: 3, name: "Mug", qty: 2, price: 10, off: 10 }, { id: 4, name: "Oud", qty: 1, price: 20 }];
    a.trackCheckout("basket", lines, 27);
    a.trackPurchase({ number: 7, total: 30, delivery: 3, lines });
    for (const e of events(frames[0]))
      expect(e.data).toMatchObject({ value: 27, items: [{ item_name: "Mug", quantity: 2, price: 4.5, discount: 5.5 }, { item_name: "Oud", quantity: 1, price: 18, discount: 2 }] });
    /* nothing off: the prices alone */
    a.trackPurchase({ number: 8, total: 20, delivery: 0, lines: [lines[1]] });
    expect((events(frames[0])[2].data?.items as object[])[0]).toEqual({ item_id: "4", item_name: "Oud", quantity: 1, price: 20 });
  });

  it("ten seconds in sight, on one page too, are told as a real visit and not one that left at once", async () => {
    const a = await load();
    let now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "ready" });
    a.track(pageView());
    now += 6_000;
    a.track(addToCart({ id: 3, name: "Mug", qty: 1, price: 5 }));
    now += 4_500;
    a.track({ event: "user_engagement", data: {} });
    now += 1_000;
    a.track(pageView());
    clock.mockRestore();
    expect(events(frames[0]).map((e) => [e.data?.engagement_time_msec, e.data?.session_engaged_time])).toEqual([[0, undefined], [6_000, undefined], [4_500, -1], [1_000, -1]]);
  });

  it("an order names each product as the store's other events do, also in a store with one language", () => {
    const lines = [{ id: 1, name: "حقيبة", qty: 1 }, { id: 2, name: "كوب", qty: 1 }, { id: 3, name: "عطر", qty: 1 }];
    /* one language: only the name its pages show; both: the main name beside it; no longer sold: as the order has it */
    const products = [{ id: 1, name: "Bag" }, { id: 2, name: "Mug", mainName: "كوب" }];
    expect(storeNames(lines, products).map((l) => l.name)).toEqual(["Bag", "كوب", "عطر"]);
  });

  it("the frame is sealed from the store's page, and may reach Google Analytics alone", async () => {
    const a = await load();
    a.startAnalytics(ID, "shop", place);
    expect(frames[0].attrs.sandbox).toBe("allow-scripts");
    expect([frames[0].referrerPolicy, frames[0].src]).toEqual(["no-referrer", "/frames/google-analytics.html"]);
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(page)?.[1] ?? "";
    expect(csp).toContain("default-src 'none'");
    expect([...new Set(csp.match(/https:\/\/[^\s;]+/g))].sort()).toEqual(["https://*.google-analytics.com", "https://www.googletagmanager.com"]);
    /* Google's own switches: nothing for ads */
    const f = openFrame();
    f.send({ start: ID, jar: {} });
    const said = JSON.stringify(f.layer());
    expect(said).toContain('"ad_storage":"denied","ad_user_data":"denied","ad_personalization":"denied"');
    expect(said).toContain('"allow_google_signals":false');
    expect(said).toContain('"send_page_view":false');
  });

  it("each store has Google cookies of its own", async () => {
    const a = await load();
    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "ready" });
    say(frames[0], { k: "jar", v: { _ga: "one" } });
    /* another window's words are not the frame's */
    say(frames[0], { k: "jar", v: { _ga: "forged" } }, {});
    a.startAnalytics("G-ZZ12CD34EF", "other", place);
    say(frames[1], { k: "ready" });
    expect([frames[0].removed, frames[1].got[0]]).toEqual([true, { start: "G-ZZ12CD34EF", jar: {} }]);
    a.startAnalytics(ID, "shop", place);
    say(frames[2], { k: "ready" });
    expect(frames[2].got[0]).toEqual({ start: ID, jar: { _ga: "one" } });

    /* in the frame: Google's cookies alone, read back as a browser gives them, and taken away when they end */
    const f = openFrame();
    f.send({ start: ID, jar: { _ga: "one", session: "x" } });
    f.document.cookie = "_ga_AB12CD34EF=GS2.1.s1; path=/; domain=bastah.co";
    f.document.cookie = "other=1; path=/";
    expect(f.document.cookie).toBe("_ga=one; _ga_AB12CD34EF=GS2.1.s1");
    expect(f.told.at(-1)).toEqual({ k: "jar", v: { _ga: "one", _ga_AB12CD34EF: "GS2.1.s1" } });
  });
});

describe("two tabs of a store are one visitor", () => {
  it("the second starts from the first one's cookies, and hears of later ones", async () => {
    let last: Promise<unknown> = Promise.resolve();
    vi.stubGlobal("navigator", { locks: { request: (_: string, f: () => unknown) => (last = last.then(f)) } });
    const [one, two] = [await load(), await load()];
    one.startAnalytics(ID, "shop", place);
    two.startAnalytics(ID, "shop", place);
    frames.forEach((f) => say(f, { k: "ready" }));
    two.track(pageView());
    await vi.waitFor(() => expect(frames[0].got).toHaveLength(1));
    expect(frames[1].got).toEqual([]);
    say(frames[0], { k: "jar", v: { _ga: "one" } });
    await vi.waitFor(() => expect(frames[1].got.map((m) => m.event ?? m.jar)).toEqual([{ _ga: "one" }, "page_view"]));
    const f = openFrame();
    f.send({ start: ID, jar: { _ga: "one" } });
    f.send({ jar: { _ga: "one", _ga_AB12CD34EF: "GS2.1.s2", other: "x" } });
    expect(f.document.cookie).toBe("_ga=one; _ga_AB12CD34EF=GS2.1.s2");
  });
});

describe("a checkout begun is told once", () => {
  const begins = () => frames.flatMap(events).filter((m) => m.event === "begin_checkout").length;
  const lines = [{ id: 1, name: "Oud", qty: 1, price: 10 }];

  it("begun before he accepted, it is told when he comes back to it after", async () => {
    const a = await load();
    a.trackCheckout("basket", lines, 10);
    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "ready" });
    expect(begins()).toBe(0);
    a.trackCheckout("basket", lines, 10);
    a.trackCheckout("basket", lines, 10);
    expect(begins()).toBe(1);
  });

  it("the basket's and \"Buy it now\" apart: one over leaves the other told", async () => {
    const a = await load();
    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "ready" });
    a.trackCheckout("basket", lines, 10);
    a.trackCheckout("quick", lines, 10);
    a.trackCheckout("basket", lines, 10);
    expect(begins()).toBe(2);
    a.checkoutOver("quick");
    a.trackCheckout("basket", lines, 10);
    expect(begins()).toBe(2);
    a.trackCheckout("quick", lines, 10);
    expect(begins()).toBe(3);
  });
});

describe("an order is told once", () => {
  it("not again on the same page, on the page opened again, or in another tab", async () => {
    const buys = () => frames.flatMap(events).filter((m) => m.event === "purchase").map((m) => m.data?.transaction_id);
    const open = async (slug = "shop") => {
      const a = await load();
      a.startAnalytics(ID, slug, place);
      say(frames[frames.length - 1], { k: "ready" });
      return a;
    };
    const a = await open();
    a.trackPurchase(order);
    a.trackPurchase(order);
    expect(buys()).toEqual(["1001"]);
    /* a new page has nothing in its memory but what the browser kept */
    (await open()).trackPurchase(order);
    expect(buys()).toEqual(["1001"]);
    (await open()).trackPurchase({ ...order, number: 1002 });
    /* the same number in another store is another order */
    (await open("other")).trackPurchase(order);
    expect(buys()).toEqual(["1001", "1002", "1001"]);
  });
});

describe("the store never waits for Google", () => {
  it("events before the frame listens wait for it, in order", async () => {
    const a = await load();
    a.startAnalytics(ID, "shop", place);
    a.track(a.pageView());
    a.trackPurchase(order);
    expect(frames[0].got).toEqual([]);
    say(frames[0], { k: "ready" });
    expect(frames[0].got.map((m) => m.start ?? m.event)).toEqual([ID, "page_view", "purchase"]);
  });

  it("blocked or failing, it goes away and the store's calls still work", async () => {
    const a = await load();
    a.startAnalytics(ID, "shop", place);
    say(frames[0], { k: "failed" });
    expect(frames[0].removed).toBe(true);
    expect(() => (a.track(a.pageView()), a.trackPurchase(order))).not.toThrow();
    /* the browser keeps nothing and the frame breaks */
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    const b = await load();
    b.startAnalytics(ID, "shop", place);
    say(frames[1], { k: "ready" });
    b.trackPurchase(order);
    b.trackPurchase(order);
    expect(events(frames[1])).toHaveLength(1);
    frames[1].contentWindow.postMessage = () => { throw new Error("gone"); };
    expect(() => b.track(b.pageView())).not.toThrow();
    const f = openFrame();
    f.send({ start: ID, jar: {} });
    f.fail();
    expect(f.told.at(-1)).toEqual({ k: "failed", v: undefined });
  });
});

/* the frame's own page, its script run as a browser would */
function openFrame() {
  const scripts: { src: string; onerror: () => void }[] = [];
  const told: unknown[] = [];
  let listen: Listener = () => {};
  const parent = { postMessage: (m: unknown) => told.push(JSON.parse(JSON.stringify(m))) };
  const document = { cookie: "", createElement: () => ({}), head: { appendChild: (s: (typeof scripts)[number]) => scripts.push(s) } };
  const win: Record<string, unknown> & { dataLayer?: ArrayLike<unknown>[] } = { document, parent, location: { origin: "https://bastah.co" }, addEventListener: (_: string, l: Listener) => (listen = l) };
  win.window = win.self = win;
  vm.runInNewContext(/<script>([\s\S]*?)<\/script>/.exec(page)?.[1] ?? "throw new Error('no script')", win);
  return { document, told, get scripts() { return scripts.map((s) => s.src); }, layer: () => (win.dataLayer ?? []).map((x) => Array.from(x)), send: (data: object, source: unknown = parent) => listen({ data, source }), fail: () => scripts[0].onerror() };
}
