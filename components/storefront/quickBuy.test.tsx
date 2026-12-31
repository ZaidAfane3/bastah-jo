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
/* (the wait before the second try is not waited for) */
const wait = setTimeout;
const soon = (f: () => void, ms: number) => wait(f, ms > 5000 ? ms : 0);
vi.stubGlobal("setTimeout", soon);
vi.stubGlobal("window", Object.assign(new EventTarget(), { location: new URL("https://x.test/s"), setTimeout: soon, clearTimeout, setInterval: () => 0, clearInterval() {}, matchMedia: () => Object.assign(new EventTarget(), { matches: true }) }));
vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", activeElement: null, getElementById: () => null, querySelector: () => null, body: { style: {} } }));
vi.stubGlobal("localStorage", local);
vi.stubGlobal("sessionStorage", tab);

type Sent = { lines?: { id: number }[]; attempt?: string; previous?: string[]; lookup?: string; feeOpen?: boolean; customer?: { phone?: string; email?: string } };
/* the server: the orders that are in, by their key. `lost`: their answers do not come back. */
let sent: Sent[];
let placed: Map<string, { number: number; id: number }>;
let lost: boolean;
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
  const said = (x?: { number: number; id: number }) => new Response(JSON.stringify(x ? { result: "ok", order: { number: x.number, total: 5, items: [{ id: x.id, name: `P${x.id}`, qty: 1, price: 5 }], contact } } : { result: "not-placed" }));
  if (b.lookup) return said(placed.get(b.lookup));
  if (refused) return new Response(JSON.stringify({ result: "changed", total: 6, terms: {}, ...refused }), { status: 409 });
  const had = [b.attempt, ...(b.previous ?? [])].flatMap((k) => placed.get(k ?? "") ?? []);
  if (!had.length) placed.set(b.attempt ?? "", { number: 1001 + placed.size, id: b.lines?.[0].id ?? 0 });
  if (lost) throw new TypeError("offline");
  return said(had[0] ?? placed.get(b.attempt ?? ""));
});

const { CartPanel } = await import("./Cart");
const { refreshShopper } = await import("./ShopperAccount");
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
const reload = () => void (hand.cells = []);

beforeEach(() => {
  reload();
  local.clear();
  tab.clear();
  local.setItem("bastah-details:s", JSON.stringify({ name: "Sara Ali", phone: "0791234567", email: "sara@example.com" }));
  [sent, placed, lost, contact, refused] = [[], new Map(), true, undefined, undefined];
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

  it("is the order's own on a reloaded page too, which asks with what it holds", async () => {
    await buy(1);
    contact = { phone: "+962 7• ••• •111", email: "" };
    reload();
    draw(null);
    await settle();
    const page = words(draw(null));
    expect(page).toContain("+962 7• ••• •111");
    expect(page).not.toContain("0791234567");
    expect(sent.filter((b) => b.lookup).map((b) => b.customer?.phone)).toEqual(["0791234567"]);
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
      /* and nothing of it is left to look for */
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
