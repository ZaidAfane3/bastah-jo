/* The checkout, drawn by hand. "Buy it now" of one product, its answer lost, then of another: two purchases, so the first
   one's key never goes with the second (the server would answer with the first order, and the second would never be
   placed). And what every checkout asks: the email always, the mobile when something is delivered. */
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* a component called by hand: its state, memos and effects are kept here, by their order */
const hand = vi.hoisted(() => {
  type Cell = { value?: unknown; deps?: unknown[] };
  const h = { cells: [] as Cell[], at: 0, late: [] as (() => void)[], stale: false };
  const next = () => (h.cells[h.at] ??= {}) && h.cells[h.at++];
  const other = (cell: Cell, deps?: unknown[]) => !deps || !cell.deps || deps.some((d, i) => !Object.is(d, cell.deps?.[i]));
  const memo = (make: () => unknown, deps?: unknown[]) => {
    const cell = next();
    if (other(cell, deps)) Object.assign(cell, { value: make(), deps });
    return cell.value;
  };
  const effect = (f: () => void, deps?: unknown[]) => {
    const cell = next();
    if (other(cell, deps)) h.late.push(f);
    cell.deps = deps;
  };
  const state = (first: unknown) => {
    const cell = next();
    if (!("value" in cell)) cell.value = typeof first === "function" ? first() : first;
    return [cell.value, (v: unknown) => {
      const to = typeof v === "function" ? v(cell.value) : v;
      if (!Object.is(to, cell.value)) Object.assign(h, { stale: true });
      cell.value = to;
    }];
  };
  return Object.assign(h, {
    hooks: { useState: state, useRef: (first: unknown) => memo(() => ({ current: first }), []), useMemo: memo, useCallback: (f: unknown, deps: unknown[]) => memo(() => f, deps), useEffect: effect, useLayoutEffect: effect, useId: () => "id", useContext: (c: { _currentValue: unknown }) => c._currentValue, useSyncExternalStore: (_: unknown, now: () => unknown) => now() },
  });
});
vi.mock("react", async (real) => ({ ...(await real<object>()), ...hand.hooks }));
vi.mock("framer-motion", async (real) => ({ ...(await real<object>()), useReducedMotion: () => true }));
/* who the basket kept on the server is of, as the page last said it */
const basketOf = vi.hoisted(() => ({ who: {} as { email?: string; phone?: string; name?: string; unsaid?: boolean; unsaidPhone?: boolean } }));
vi.mock("./visitorCart", async (real) => ({ ...(await real<object>()), useServerCart: (_s: unknown, _l: unknown, who: object) => (Object.assign(basketOf, { who }), { restart() {} }) }));

const storage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
const [local, tab] = [storage(), storage()];
/* everything the tab was told to keep, in order */
let wrote: [string, string][] = [];
const { setItem } = tab;
tab.setItem = (k, v) => {
  wrote.push([k, v]);
  setItem(k, v);
};
/* (the wait before the second try is not waited for) */
const wait = setTimeout;
/* a thank-you left on his screen long enough to count as seen (Cart.tsx SEEN_MS) */
let looks: (() => void)[] = [];
const seen = () => looks.splice(0).forEach((f) => f());
const soon = (f: () => void, ms: number) => (ms === 1200 ? looks.push(f) : wait(f, ms > 5000 ? ms : 0));
vi.stubGlobal("setTimeout", soon);
vi.stubGlobal("window", Object.assign(new EventTarget(), { location: new URL("https://x.test/s"), setTimeout: soon, clearTimeout, setInterval: () => 0, clearInterval() {}, matchMedia: () => Object.assign(new EventTarget(), { matches: true }) }));
vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", activeElement: null, getElementById: () => null, querySelector: () => null, body: { style: {} } }));
vi.stubGlobal("localStorage", local);
vi.stubGlobal("sessionStorage", tab);

type In = { number: number; id: number; to?: string; note?: string; pay?: string; over?: boolean };
type Sent = { lines?: { id: number }[]; attempt?: string; previous?: string[]; lookup?: string; feeOpen?: boolean; customer?: { name?: string; phone?: string; email?: string; note?: string; pay?: string } };
/* the server: the orders that are in, by their key. `lost`: their answers do not come back. */
let sent: Sent[];
let placed: Map<string, In>;
let lost: boolean;
/* what its answers wait for */
let held: Promise<void> | undefined;
/* and a look-up's */
let slow: Promise<void> | undefined;
/* who the order reaches, when it isn't who he typed (server/storeOrders.ts PlacedOrder contact) */
let contact: { phone: string; email: string } | undefined;
/* a 409 "changed" it answers with, instead of taking the order */
let refused: object | undefined;
/* the shopper signed in to his account, and his details there */
let shopper: { account: string; email: string; name?: string; phone?: string } | undefined;
vi.stubGlobal("fetch", async (url: string, o?: { body?: string }) => {
  if (url === "/api/shopper/me") return new Response(JSON.stringify(shopper ? { signedIn: true, name: "Sara", account: shopper.account } : { signedIn: false }));
  if (url === "/api/shopper/profile" && shopper) return new Response(JSON.stringify({ result: "ok", account: shopper.account, profile: { name: shopper.name ?? "Sara", phone: shopper.phone ?? "", email: shopper.email } }));
  if (!url.endsWith("/orders")) return new Response("{}", { status: 404 });
  const b = JSON.parse(o?.body ?? "{}") as Sent;
  sent.push(b);
  const said = (x?: In) => new Response(JSON.stringify(x ? { result: "ok", order: { number: x.number, pay: x.pay, over: x.over, total: 5, items: [{ id: x.id, name: `P${x.id}`, qty: 1, price: 5 }], contact: contact ?? (b.lookup && !b.customer?.phone ? { phone: "+962 7• ••• •567", email: "sar***@example.com" } : undefined) } } : { result: "not-placed" }));
  if (b.lookup) {
    await slow;
    return said(placed.get(b.lookup));
  }
  if (refused) return new Response(JSON.stringify({ result: "changed", total: 6, terms: {}, ...refused }), { status: 409 });
  const now = { to: b.customer?.name, note: b.customer?.note, pay: b.customer?.pay };
  const had = [b.attempt, ...(b.previous ?? [])].flatMap((k) => placed.get(k ?? "") ?? []);
  if (!had.length) placed.set(b.attempt ?? "", { number: 1001 + placed.size, id: b.lines?.[0].id ?? 0, ...now });
  /* (an earlier send's order takes what is sent now, its own key's never: server/storeOrders.ts putRight) */
  else if (!placed.has(b.attempt ?? "")) Object.assign(had[0], now);
  await held;
  if (lost) throw new TypeError("offline");
  return said(had[0] ?? placed.get(b.attempt ?? ""));
});

const { CartPanel } = await import("./Cart");
const { refreshShopper } = await import("./ShopperAccount");
const { forgetCheckouts, onThanks } = await import("./checkoutAttempt");
/* (loaded here, so no test's own time goes on it) */
await import("./ThanksMotion");

type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const all = (x: unknown): El[] => (Array.isArray(x) ? x.flatMap(all) : x && typeof x === "object" && "props" in x ? [x as El, ...all((x as El).props.children)] : []);
const words = (x: unknown): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(words).join("") : x && typeof x === "object" && "props" in x ? words((x as El).props.children) : "");
const product = (id: number, more: object = {}) => ({ id, name: `P${id}`, price: 5, sale: null, quantity: 9, image: "", category: "", noShip: true, ...more });
/* the store's products as the page has them, and what the basket was told to keep of a line */
let shop: ReturnType<typeof product>[];
let kept: unknown[][];
/* how the store delivers */
let store: object;
/* the store's one panel: "Buy it now" of a product, or the basket (null) */
const draw = (quick: number | null, line: object = {}, basket: number[] = []): El => {
  for (let i = 0; i < 20; i++) {
    Object.assign(hand, { at: 0, late: [], stale: false });
    const out = CartPanel({ open: true, onClose() {}, lang: "en", lines: quick ? [{ p: shop.find((p) => p.id === quick), qty: 1, ...line }] : basket.map((id) => ({ p: shop.find((p) => p.id === id), qty: 1 })), products: shop, setQty: (...a: unknown[]) => void kept.push(a), fd: { on: false, min: 20 }, priceLanguage: "en", onCleared() {}, shipMode: "own", orderTo: "s", quick: !!quick, ...store } as never) as El;
    hand.late.forEach((f) => f());
    if (!hand.stale) return out;
  }
  throw new Error("drawn again without end");
};
const settle = async () => {
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0));
};
const buy = async (id: number, line?: object) => {
  const button = all(draw(id, line)).find((e) => typeof e.props.onClick === "function" && /^Place the order/.test(words(e)));
  (button?.props.onClick as () => void)();
  await settle();
  return words(draw(id, line));
};
const reload = () => {
  hand.cells = [];
  looks = [];
};

beforeEach(() => {
  reload();
  local.clear();
  tab.clear();
  wrote = [];
  local.setItem("bastah-details:s", JSON.stringify({ name: "Sara Ali", phone: "0791234567", email: "sara@example.com" }));
  [sent, placed, lost, held, slow, contact, refused] = [[], new Map(), true, undefined, undefined, undefined, undefined];
  [shop, kept, store, shopper] = [[product(1), product(2)], [], {}, undefined];
});

describe("what the checkout asks", () => {
  const field = (id: string) => all(draw(1)).find((e) => e.props.id === id);
  const asked = () => ["phone", "email"].map((k) => [words(all(draw(1)).find((e) => e.props.htmlFor === `co-${k}`)), field(`co-${k}`)?.props["aria-required"]]);
  const him = (o: object) => local.setItem("bastah-details:s", JSON.stringify({ name: "Sara Ali", ...o }));
  const type = (id: string, value: string) => (field(id)?.props.onChange as (e: object) => void)({ target: { value } });

  it("nothing delivered: the email is needed, and so is the mobile", async () => {
    lost = false;
    him({ phone: "0791234567" });
    expect(asked()).toEqual([["Phone number *", true], ["Email *", true]]);
    expect(await buy(1)).toContain("Enter a valid email");
    expect(sent).toEqual([]);
    type("co-phone", "");
    type("co-email", "sara@example.com");
    expect(await buy(1)).toContain("Enter a mobile number");
    expect(sent).toEqual([]);
    type("co-phone", "0791234567");
    expect(await buy(1)).toMatch(/Thank you/);
    expect(sent.map((b) => b.customer)).toEqual([expect.objectContaining({ email: "sara@example.com", phone: "0791234567" })]);
  });

  it("the mobile is needed, delivered or not", async () => {
    him({ email: "sara@example.com" });
    for (const delivered of [true, false]) {
      reload();
      [shop, store] = [[product(1, { noShip: !delivered })], { ownFee: 2 }];
      expect(asked()).toEqual([["Phone number *", true], ["Email *", true]]);
      expect(await buy(1)).toContain("Enter a mobile number");
    }
    expect(sent).toEqual([]);
  });

  it("a checkout half filled when he chose phone or email opens with what he typed", () => {
    him({ phone: "", email: "sara@example.com", city: "Amman" });
    const key = "checkout-key-0123456789";
    tab.setItem("bastah-checkout:s", JSON.stringify({ key, of: "", fp: JSON.stringify({ customer: { contact: "email", email: "sara@example.com", phone: "" } }), prev: [], now: { contact: "email", note: "Gift", fulfil: "pickup" } }));
    expect(asked()).toEqual([["Phone number *", true], ["Email *", true]]);
    expect([field("co-email")?.props.value, field("co-note")?.props.value]).toEqual(["sara@example.com", "Gift"]);
  });

  it("signed in: his account's email is filled in and can be changed, never over one he wrote, and is not kept in the browser", async () => {
    him({ phone: "0791234567" });
    shopper = { account: "a1", email: "of.account@example.com" };
    await refreshShopper();
    draw(1);
    await settle();
    expect(field("co-email")?.props.value).toBe("of.account@example.com");
    expect(local.getItem("bastah-details:s")).not.toContain("of.account");
    type("co-email", "other@example.com");
    expect(field("co-email")?.props.value).toBe("other@example.com");
    expect(local.getItem("bastah-details:s")).toContain("other@example.com");
    /* the page opened again: the one he wrote stays */
    reload();
    draw(1);
    await settle();
    expect(field("co-email")?.props.value).toBe("other@example.com");
    /* another account now: never the last one's email */
    him({});
    reload();
    draw(1);
    await settle();
    shopper = { account: "a2", email: "second@example.com" };
    await refreshShopper();
    draw(1);
    await settle();
    expect(field("co-email")?.props.value).toBe("second@example.com");
    shopper = undefined;
    await refreshShopper();
  });

  it("signed in: his account's name and mobile are filled in too, never over what he wrote, nor kept in the browser", async () => {
    const values = () => ["name", "phone", "email"].map((k) => field(`co-${k}`)?.props.value);
    him({ name: "" });
    shopper = { account: "n1", name: "Sara Ali", phone: "791234567", email: "sara@example.com" };
    await refreshShopper();
    draw(1);
    await settle();
    expect(values()).toEqual(["Sara Ali", "0791234567", "sara@example.com"]);
    expect(local.getItem("bastah-details:s") ?? "").not.toMatch(/Sara|0791234567/);
    /* not his for the basket's reminder before he goes on past them */
    draw(null, {}, [1]);
    expect(basketOf.who).toMatchObject({ name: "", phone: "", email: "", unsaid: true, unsaidPhone: true });
    draw(1);
    /* a gift for someone else: the name he writes stays, also once the page is opened again */
    type("co-name", "Huda");
    expect(values()[0]).toBe("Huda");
    reload();
    draw(1);
    await settle();
    expect(values()).toEqual(["Huda", "0791234567", "sara@example.com"]);
    /* another account, with no mobile: the last one's goes */
    shopper = { account: "n2", name: "Omar", email: "omar@example.com" };
    await refreshShopper();
    draw(1);
    await settle();
    expect(values()).toEqual(["Huda", "", "omar@example.com"]);
    shopper = undefined;
    await refreshShopper();
  });

  it("signed in: the basket is not kept for a reminder by the filled-in email until he goes on past it", async () => {
    const cart = () => draw(null, {}, [1]);
    const at = (id: string) => all(cart()).find((e) => e.props.id === id);
    const write = (id: string, value: string) => (at(id)?.props.onChange as (e: object) => void)({ target: { value } });
    const checkout = () => {
      (all(cart()).find((e) => typeof e.props.onClick === "function" && /^Checkout/.test(words(e)))?.props.onClick as () => void)();
      cart();
    };
    him({});
    shopper = { account: "a3", email: "third@example.com" };
    await refreshShopper();
    checkout();
    await settle();
    expect(at("co-email")?.props.value).toBe("third@example.com");
    expect(basketOf.who).toMatchObject({ email: "", phone: "", unsaid: true });
    /* before it on the page: still nothing said of his email */
    write("co-name", "Sara Ali");
    cart();
    expect(basketOf.who).toMatchObject({ email: "", unsaid: true });
    write("co-note", "Gift");
    cart();
    expect(basketOf.who).toMatchObject({ email: "third@example.com" });
    expect(basketOf.who).not.toHaveProperty("unsaid");
    /* the page opened again: untouched, so the basket already kept is left as it is; emptied by him, it isn't */
    reload();
    checkout();
    expect(basketOf.who).toMatchObject({ unsaid: true });
    await settle();
    write("co-email", "");
    cart();
    expect(basketOf.who).toMatchObject({ email: "" });
    expect(basketOf.who).not.toHaveProperty("unsaid");
    shopper = undefined;
    await refreshShopper();
  });
});

describe("signed in: a basket left after an order", () => {
  /* his account's email filled in, and the order is in: of the basket, or of "Buy it now" */
  it.each([["the basket", null], ["Buy it now", 1]] as const)("%s: the next basket is not kept by the filled-in email until he goes on past it", async (_, quick) => {
    lost = false;
    local.setItem("bastah-details:s", JSON.stringify({ name: "Sara Ali", phone: "0791234567" }));
    shopper = { account: `b${quick}`, email: "fourth@example.com" };
    await refreshShopper();
    const page = () => draw(quick, {}, [1]);
    const press = (what: RegExp) => (all(page()).find((e) => typeof e.props.onClick === "function" && what.test(words(e)))?.props.onClick as () => void)();
    if (!quick) press(/^Checkout/);
    page();
    await settle();
    press(/^Place the order/);
    await settle();
    expect(words(page())).toMatch(/Thank you/);
    expect(sent.map((b) => b.customer?.email)).toEqual(["fourth@example.com"]);
    draw(null, {}, [2]);
    expect(basketOf.who).toMatchObject({ email: "", unsaid: true });
    shopper = undefined;
    await refreshShopper();
  });
});

describe("who the thank-you says the order reaches", () => {
  it("is who he typed; the order's own when it could not take his correction", async () => {
    lost = false;
    expect(await buy(1)).toContain("0791234567");
    reload();
    tab.clear();
    contact = { phone: "+962 7• ••• •111", email: "" };
    const page = await buy(2);
    expect(page).toContain("+962 7• ••• •111");
    expect(page).not.toContain("0791234567");
    /* and the server is told whether he was shown a fee the store confirms */
    expect(sent.map((b) => b.feeOpen)).toEqual([false, false]);
  });

  it("is the order's own on a reloaded page too, which asks without his mobile or email", async () => {
    await buy(1);
    contact = { phone: "+962 7• ••• •111", email: "" };
    reload();
    draw(null);
    await settle();
    const page = words(draw(null));
    expect(page).toContain("+962 7• ••• •111");
    expect(page).not.toContain("0791234567");
    expect(sent.filter((b) => b.lookup).map((b) => b.customer)).toEqual([{}]);
  });
});

describe("Buy it now, its answer lost", () => {
  it("then another product: it is placed too, and the first one's thank-you waits in the cart", async () => {
    expect(await buy(1)).not.toContain("Thank you");
    draw(null);
    lost = false;
    expect(await buy(2)).toMatch(/Thank you.*P2/);
    expect([...placed.values()].map((o) => o.id)).toEqual([1, 2]);
    expect(sent.filter((b) => b.lines?.[0].id === 2).map((b) => b.previous)).toEqual([undefined]);
    expect(words(draw(null))).toMatch(/Thank you.*P1/);
  });

  it("then another size of it: another purchase too", async () => {
    shop = [product(1, { sizes: ["M", "L"].map((name) => ({ name, quantity: 9 })) })];
    await buy(1, { size: "M" });
    draw(null);
    lost = false;
    await buy(1, { size: "L" });
    expect(placed.size).toBe(2);
  });

  it("then the same product again, changed: the same order, never a second one", async () => {
    await buy(1);
    draw(null);
    lost = false;
    expect(await buy(1, { qty: 2 })).toMatch(/Thank you.*P1/);
    expect(placed.size).toBe(1);
  });

  it.each([
    ["renamed", { size: "M" }, { sizes: [{ name: "Medium", quantity: 9, was: ["M"] }] }, { size: "Medium" }],
    ["sizes removed", { size: "M" }, {}, {}],
    ["colours removed", { colour: "c1" }, {}, {}],
  ])("then the same product, its size or colour changed on the page (%s): the same order, also after a reload", async (_, first, now, then) => {
    for (const again of [false, true]) {
      reload();
      tab.clear();
      [sent, placed, lost] = [[], new Map(), true];
      shop = [product(1, "size" in first ? { sizes: [{ name: "M", quantity: 9 }] } : { colours: [{ id: "c1", ar: "", en: "Red", hex: "#ff0000", quantity: 9 }] }), product(2)];
      await buy(1, first);
      shop = [product(1, now), product(2)];
      const was = placed;
      if (again) {
        placed = new Map();
        reload();
      }
      draw(null);
      await settle();
      placed = was;
      lost = false;
      expect(await buy(1, then)).toMatch(/Thank you.*P1/);
      expect(placed.size).toBe(1);
      /* and nothing of it is left to look for, once he saw it */
      seen();
      expect(tab.getItem("bastah-checkout-quick:s")).toBeNull();
    }
  });

  it("then the page is reloaded before another product: still two purchases", async () => {
    await buy(1);
    const keys = [...placed.keys()];
    const was = placed;
    /* (not in yet as the page opens: it is still on its way) */
    placed = new Map();
    reload();
    draw(null);
    await settle();
    placed = was;
    lost = false;
    expect(await buy(2)).toMatch(/Thank you.*P2/);
    expect(sent.filter((b) => b.lookup).map((b) => b.lookup)).toEqual([...keys, ...keys]);
    expect(words(draw(null))).toMatch(/Thank you.*P1/);
  });
});

describe("the page left as the answer came", () => {
  /* the page he comes back to: its cart is closed until the store is asked to open it */
  let opened: number, emptied: string[];
  onThanks(() => void opened++);
  const back = async () => {
    reload();
    [opened, emptied] = [0, []];
    store = { open: false, onCleared: (from: string) => void emptied.push(from) };
    draw(null);
    await settle();
    draw(null);
    if (opened) store = { ...store, open: true };
    return words(draw(null));
  };
  const key = "bastah-checkout-quick:s";
  /* the basket's order, sent and answered */
  const order = async () => {
    const press = (what: RegExp) => (all(draw(null, {}, [1])).find((e) => typeof e.props.onClick === "function" && what.test(words(e)))?.props.onClick as () => void)();
    press(/^Checkout/);
    press(/^Place the order/);
    await settle();
  };
  beforeEach(() => void (lost = false));

  it("Buy it now, answered or not: the store opens on its thank-you, once, and the next one is a second order", async () => {
    for (const answered of [true, false]) {
      reload();
      lost = !answered;
      [sent, placed] = [[], new Map()];
      expect(/Thank you/.test(await buy(1))).toBe(answered);
      lost = false;
      expect(await back()).toMatch(/Thank you.*P1/);
      expect(opened).toBe(1);
      seen();
      expect(tab.getItem(key)).toBeNull();
      expect(await back()).not.toContain("Thank you");
      expect([opened, placed.size]).toEqual([0, 1]);
      store = {};
      expect(await buy(1)).toMatch(/Thank you/);
      expect(placed.size).toBe(2);
      seen();
    }
  });

  it("nothing of him can be read in what is kept with it", async () => {
    await buy(1);
    /* (not among `prev`: a page from before this would take it for one that got no answer) */
    expect(JSON.parse(tab.getItem(key) ?? "")).toEqual({ prev: [], told: [{ key: sent[0].attempt, of: "1||", who: expect.stringMatching(/^[a-z0-9]{1,11}$/), at: expect.any(Number), told: { no: 1001, pieces: 1 } }] });
  });

  it("pressed again before the store could say: the same order; another quantity is another order", async () => {
    await buy(1);
    const was = placed;
    placed = new Map();
    await back();
    expect(opened).toBe(0);
    placed = was;
    store = {};
    expect(await buy(1)).toMatch(/Thank you.*P1/);
    expect(placed.size).toBe(1);
    placed = new Map();
    await back();
    placed = was;
    store = {};
    await buy(1, { qty: 2 });
    expect(placed.size).toBe(2);
  });

  it("closed before he could read it: the same thing bought again shows it again, never a second order", async () => {
    await buy(1);
    draw(null);
    expect(await buy(1)).toMatch(/Thank you.*P1/);
    expect(placed.size).toBe(1);
    seen();
    draw(null);
    await buy(1);
    expect(placed.size).toBe(2);
  });

  it("the basket: its thank-you, and nothing he put in it since is taken out", async () => {
    await order();
    draw(null);
    expect(await back()).toMatch(/Thank you.*P1/);
    expect([opened, emptied]).toEqual([1, []]);
    /* left before the basket was emptied: it is now */
    tab.setItem("bastah-checkout:s", JSON.stringify({ prev: [{ key: sent[0].attempt, of: "", at: Date.now() }] }));
    expect(await back()).toMatch(/Thank you.*P1/);
    expect([opened, emptied]).toEqual([1, ["basket"]]);
  });

  it("the same product open in Buy it now as the answer comes: shown there, never again in the basket", async () => {
    await buy(1);
    reload();
    draw(1);
    await settle();
    expect(words(draw(1))).toMatch(/Thank you.*P1/);
    expect(words(draw(null))).not.toContain("Thank you");
  });

  it("another product open there: it waits, and shows as that closes", async () => {
    await buy(1);
    reload();
    [opened, store] = [0, {}];
    draw(2);
    await settle();
    expect(words(draw(2))).not.toContain("Thank you");
    expect(opened).toBe(0);
    store = { ...store, open: false };
    draw(null);
    expect(opened).toBe(1);
  });

  /* the next person at the same phone writes their own details, then buys the same thing */
  const type = (id: string, value: string) => (all(draw(1)).find((e) => e.props.id === id)?.props.onChange as (e: object) => void)({ target: { value } });
  const next = (o: object = { "co-name": "Omar Nasser" }) => Object.entries(o).forEach(([id, v]) => type(id, v as string));
  const to = () => [...placed.values()].map((o) => o.to);

  it.each([{ "co-name": "Omar Nasser" }, { "co-phone": "0781111111" }, { "co-email": "omar@example.com" }])("its thank-you closed at once, then bought for somebody else (%o): a second order, the first as it was", async (who) => {
    await buy(1);
    draw(null);
    next(who);
    expect(await buy(1)).toMatch(/Thank you.*P1/);
    expect(to()).toEqual(["Sara Ali", "co-name" in who ? "Omar Nasser" : "Sara Ali"]);
    expect(sent.map((b) => b.previous)).toEqual([undefined, undefined]);
    /* and that one closed at once and bought again by them: still theirs */
    draw(null);
    await buy(1);
    expect(placed.size).toBe(2);
    expect([sent[2].attempt, sent[2].previous]).toEqual([sent[1].attempt, undefined]);
  });

  it("opened by itself, closed at once by the next person, who then buys: a second order; by himself: the same one", async () => {
    await buy(1);
    expect(await back()).toMatch(/Thank you/);
    store = { ...store, open: false };
    draw(null);
    store = {};
    await buy(1);
    expect(to()).toEqual(["Sara Ali"]);
    await back();
    store = {};
    next();
    await buy(1);
    expect(to()).toEqual(["Sara Ali", "Omar Nasser"]);
  });

  it("the store could not say when he was back, then the next person buys: a second order", async () => {
    await buy(1);
    const was = placed;
    placed = new Map();
    await back();
    placed = was;
    store = {};
    next();
    await buy(1);
    expect(to()).toEqual(["Sara Ali", "Omar Nasser"]);
  });

  it("closed while it was being sent, then bought for somebody else: a second order; for himself: the same one", async () => {
    for (const other of [false, true]) {
      reload();
      tab.clear();
      [sent, placed] = [[], new Map()];
      let answer = () => {};
      held = new Promise((r) => (answer = r));
      await buy(1);
      store = { open: false };
      draw(null);
      answer();
      await settle();
      draw(null);
      store = {};
      if (other) next();
      await buy(1);
      expect(to()).toEqual(other ? ["Sara Ali", "Omar Nasser"] : ["Sara Ali"]);
    }
  });

  it.each(["the store could not say when he was back", "20 minutes later"])("%s: bought again with another note and way to pay: the order as it was, shown as it is", async (way) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      next({ "co-note": "No nuts, allergy" });
      await buy(1);
      const [was] = structuredClone([...placed.values()]);
      const kept = placed;
      if (way.startsWith("20")) vi.setSystemTime(Date.now() + 20 * 60_000);
      else placed = new Map();
      await back();
      placed = kept;
      store = { chosenPays: ["cash"] };
      const page = await buy(1);
      expect([...placed.values()]).toEqual([was]);
      expect(page).toMatch(/Thank you.*already in.*CliQ.*P1/);
      expect([sent.at(-1)?.customer?.pay, sent.at(-1)?.previous]).toEqual(["cash", undefined]);
      /* seen: the next one is new, and nothing is said of another */
      seen();
      draw(null);
      expect(await buy(1)).not.toContain("already in");
      expect(placed.size).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("no answer to that press either: nothing changes, and the next press finds it", async () => {
    await buy(1);
    draw(null);
    lost = true;
    expect(await buy(1)).not.toContain("Thank you");
    lost = false;
    next({ "co-note": "Ring twice" });
    expect(await buy(1)).toMatch(/Thank you/);
    expect([...placed.values()].map((o) => o.note)).toEqual([""]);
    expect(sent.some((b) => b.previous)).toBe(false);
  });

  it("the store cancelled it meanwhile: not opened again, and bought again it is a new order", async () => {
    await buy(1);
    for (const o of placed.values()) o.over = true;
    expect(await back()).not.toContain("Thank you");
    expect(opened).toBe(0);
    store = {};
    expect(await buy(1)).toMatch(/Thank you/);
    expect(placed.size).toBe(2);
    expect(sent.some((b) => b.previous)).toBe(false);
  });

  it.each(["Buy it now", "the basket"])("%s, the page gone the moment the answer came: known to be in already, and the basket is still emptied of it", async (what) => {
    const basket = what === "the basket";
    await (basket ? order() : buy(1));
    /* (what the tab held before the thank-you was drawn) */
    const note = basket ? "bastah-checkout:s" : key;
    expect(wrote.filter(([k, v]) => k === note && v.includes('"fp"') === false && !v.includes('"told":[{'))).toEqual([]);
    tab.setItem(note, wrote.find(([k, v]) => k === note && v.includes('"left":true'))?.[1] ?? "{}");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 16 * 60_000);
      await back();
      expect([opened, emptied]).toEqual([0, basket ? ["basket"] : []]);
    } finally {
      vi.useRealTimers();
    }
    /* pressed again before the store could say: his basket still holds it, so it is that order, and is emptied now */
    tab.setItem(note, wrote.find(([k, v]) => k === note && v.includes('"left":true'))?.[1] ?? "{}");
    const was = placed;
    placed = new Map();
    await back();
    placed = was;
    store = { onCleared: (from: string) => void emptied.push(from) };
    await (basket ? order() : buy(1));
    expect([placed.size, emptied, sent.some((b) => b.previous)]).toEqual([1, [basket ? "basket" : "quick"], false]);
  });

  it("a slow look-up never covers the thank-you of what the next person places", async () => {
    await order();
    draw(null);
    let answer = () => {};
    slow = new Promise((r) => (answer = r));
    await back();
    store = {};
    await order();
    expect(placed.size).toBe(2);
    answer();
    await settle();
    const page = words(draw(null));
    expect(page).toContain("0791234567");
    expect(page).not.toContain("•••");
  });

  it("signed out before the answer came: nothing of it is remembered", async () => {
    for (const answered of [true, false]) {
      [lost, store] = [!answered, {}];
      let answer = () => {};
      held = new Promise((r) => (answer = r));
      await buy(1);
      forgetCheckouts();
      tab.clear();
      answer();
      await settle();
      draw(1);
      expect(tab.getItem(key)).toBeNull();
      reload();
    }
  });

  it("no answer heard, then his name put right: the same order, as he wrote it now", async () => {
    lost = true;
    await buy(1);
    lost = false;
    next({ "co-name": "Sara Ali Haddad" });
    await buy(1);
    expect(to()).toEqual(["Sara Ali Haddad"]);
    /* and the same again, by the name it has now */
    draw(null);
    await buy(1);
    expect(placed.size).toBe(1);
  });

  it.each([14, 16])("%i minutes later: opens by itself only within 15, his mobile and email hidden; never a second order", async (min) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      for (const basket of [true, false]) {
        reload();
        tab.clear();
        [sent, placed, store] = [[], new Map(), {}];
        await (basket ? order() : buy(1));
        /* (pages opened meanwhile make it no younger) */
        vi.setSystemTime(Date.now() + 8 * 60_000);
        await back();
        vi.setSystemTime(Date.now() + (min - 8) * 60_000);
        const page = await back();
        expect([opened, /Thank you.*P1/.test(page)]).toEqual(min < 15 ? [1, true] : [0, false]);
        if (min < 15) expect(page).toContain("+962 7• ••• •567");
        expect(page).not.toMatch(/0791234567|sara@/);
        store = {};
        if (!basket) await buy(1);
        expect(placed.size).toBe(1);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("no answer heard, back after 16 minutes: found, and waits for him to open the cart", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      lost = true;
      await buy(1);
      vi.setSystemTime(Date.now() + 16 * 60_000);
      const page = await back();
      expect(opened).toBe(0);
      expect(page).toMatch(/Thank you.*P1/);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["signed out", "another store"])("%s before the answer: nothing opens", async (what) => {
    await buy(1);
    reload();
    [opened, store] = [0, { open: false }];
    draw(null);
    if (what === "signed out") forgetCheckouts();
    else store = { ...store, orderTo: "other" };
    draw(null);
    await settle();
    expect(words(draw(null))).not.toContain("Thank you");
    expect(opened).toBe(0);
  });
});

describe("the store's answer that something changed", () => {
  it.each([["sizes", { size: "M" }], ["colours", { colour: "c1" }]])("a product no longer sold in %s stays in the cart, never said to be gone", async (_, line) => {
    shop = [product(1, "size" in line ? { sizes: [{ name: "M", quantity: 9 }] } : { colours: [{ id: "c1", ar: "", en: "Red", hex: "#ff0000", quantity: 9 }] })];
    refused = { items: [{ id: 1, name: "P1", qty: 1, price: 6 }] };
    lost = false;
    await buy(1, line);
    expect(kept).toEqual([]);
    /* one really gone is */
    reload();
    refused = { items: [] };
    await buy(1, line);
    expect(kept.map((k) => k[1])).toEqual([0]);
  });
});
