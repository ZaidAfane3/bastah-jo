/* Confirming a mobile with a code by WhatsApp, as a merchant goes through it: the sign-up's last step (also loaded again on
   it, left open while another tab signs in, or left for later), the card in Settings, and the cursor on the forgotten
   password's page. This project tests without a page, so the pages are drawn by a small stand-in for React (`draw`) and
   the server by `server` below. */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* ---------------- React, for components called by hand ---------------- */
type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const hand = vi.hoisted(() => ({ cells: [] as unknown[], at: 0, stale: false, effects: [] as (() => void)[], held: false }));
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
    useContext: (c: { _currentValue: unknown }) => c._currentValue,
    useSyncExternalStore: (_listen: unknown, get: () => unknown) => get(),
  };
});
type Props = { id?: string; value?: unknown; disabled?: boolean; children?: unknown; onClick: () => void; onChange: (v?: unknown) => void; onSubmit: (e: object) => void };
type Drawn = { type: unknown; props: Props & Record<string, unknown> };
type Page = { all: Drawn[]; text: string };
const kept = new Map<string, unknown[]>();
let root: ReactElement;
function walk(x: ReactNode, place: string, out: Page) {
  if (typeof x === "string" || typeof x === "number") return void (out.text += `${x} `);
  if (Array.isArray(x)) return x.forEach((y, i) => walk(y as ReactNode, `${place}.${i}`, out));
  if (!isValidElement<Record<string, unknown>>(x)) return;
  const { type, props, key } = x as ReactElement<Record<string, unknown>> & { type: unknown };
  const at = `${place}/${key ?? ""}${typeof type === "function" ? type.name : typeof type === "string" ? type : ""}`;
  out.all.push({ type, props: props as Drawn["props"] });
  if (typeof type !== "function") return walk(props.children as ReactNode, at, out);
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
const settle = async () => {
  /* React draws after a press, before any answer */
  if (root) draw();
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (root) draw();
  }
};
const wordsOf = (x: unknown): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(wordsOf).join("") : isValidElement<{ children?: unknown }>(x) ? wordsOf(x.props.children) : "");
const button = (words: string) => draw().all.find((x) => x.type === "button" && wordsOf(x.props.children) === words);
const press = async (words: string) => {
  const b = button(words);
  if (!b) throw new Error(`no button "${words}" in: ${draw().text}`);
  if (b.props.disabled) throw new Error(`"${words}" can't be pressed`);
  b.props.onClick();
  await settle();
};
const input = (id: string) => draw().all.find((x) => x.type === "input" && x.props.id === id);
const find = (what: (x: Drawn) => boolean): Drawn => {
  const x = draw().all.find(what);
  if (!x) throw new Error(`not in: ${draw().text}`);
  return x;
};
const type = (id: string, value: string) => find((x) => x.type === "input" && x.props.id === id).props.onChange({ target: { value } });
/* the form that holds this box */
const has = (x: unknown, id: string): boolean => (Array.isArray(x) ? x.some((y) => has(y, id)) : isValidElement<{ id?: string; children?: unknown }>(x) ? x.props.id === id || has(x.props.children, id) : false);
const send = async (id: string) => {
  const forms = draw().all.filter((x) => x.type === "form");
  (forms.find((x) => has(x.props.children, id)) ?? forms[0]).props.onSubmit({ preventDefault() {} });
  await settle();
};

/* ---------------- the browser and the server ---------------- */
const lang = vi.hoisted(() => ({ now: "en" as "en" | "ar" }));
const went = vi.hoisted(() => ({ to: [] as string[], replaced: [] as string[] }));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: lang.now }), LangSwitch: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: (to: string) => void went.to.push(to) }), usePathname: () => "/signup", useSearchParams: () => new URLSearchParams() }));
vi.mock("next/link", () => ({ default: (p: { children?: ReactNode }) => createElement("a", {}, p.children) }));
vi.mock("./signup/SignupPanel", () => ({ SignupPanel: () => null }));
vi.mock("./LogOut", () => ({ useLogOut: () => ({ start() {}, dialog: null }) }));
vi.mock("./storefront/storage", async (real) => ({ ...(await real<object>()), refreshTemplate: async () => {} }));
/* the fields held while an answer is on its way (the real one works on the page itself) */
vi.mock("./saveHold", () => ({ useSaveHold: (on: boolean) => ((hand.held = on), { current: null }) }));
/* Settings' other parts */
for (const [file, name] of [["./DashboardBar", "DashboardBar"], ["./PhotoCreditsCard", "PhotoCreditsCard"], ["./PlanCard", "PlanCard"], ["./CloseAccount", "CloseAccount"], ["./StatefulButton", "StatefulButton"], ["./CopyButton", "CopyButton"]]) vi.doMock(file, () => ({ [name]: () => null }));
/* the first page of all takes its time to load */
vi.setConfig({ testTimeout: 30_000 });

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
};
const sara = { email: "sara@example.test", name: "Sara", phone: "+962790001234" };
const TO = "+962 7• ••• •234";
type Body = Record<string, unknown>;
let server: Record<string, (body: Body) => [number, object] | Promise<[number, object]>>;
let asked: { path: string; body: Body }[] = [];
const profile = () => JSON.parse(sessionStorage.getItem("seen-account-profile") ?? "null");
const sends = () => asked.filter((x) => x.path === "POST /api/account/phone" && x.body.send);
let focused: string[] = [];

beforeEach(() => {
  asked = [];
  focused = [];
  went.to = [];
  went.replaced = [];
  lang.now = "en";
  const session = { who: null as null | typeof sara };
  server = {
    "POST /api/auth/signup": () => [200, { result: "code" }],
    "GET /api/auth/signup/code": () => [200, { result: "ok", pending: false }],
    "POST /api/auth/signup/code": () => ((session.who = sara), [200, { result: "ok", account: sara, phoneCheck: true }]),
    "GET /api/auth/me": () => (session.who ? [200, { result: "ok", account: session.who }] : [401, { result: "none" }]),
    "GET /api/account": () => (session.who ? [200, { result: "ok", profile: { ...session.who, city: "" }, phoneChecked: false }] : [401, { result: "none" }]),
    "POST /api/account/phone": (b) => (b.send ? [200, { result: "ok", to: TO }] : b.code === "111222" ? [200, { result: "ok", checked: true }] : [400, { result: "wrong" }]),
  };
  vi.stubGlobal("localStorage", store());
  vi.stubGlobal("sessionStorage", store());
  const location = { pathname: "/signup", search: "", hash: "", href: "https://x.test/signup", replace: (to: string) => void went.replaced.push(to), reload() {} };
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage, sessionStorage, location, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, scrollTo() {}, matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) }));
  /* a box that is held can't take the cursor */
  const el = (id: string) => ({ focus: () => void (!hand.held && focused.push(id)), scrollIntoView() {}, querySelector: () => null });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", title: "", documentElement: { lang: "en" }, body: { style: {} }, getElementById: el, querySelector: () => null, querySelectorAll: () => [] }));
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => setTimeout(f, 0));
  vi.stubGlobal("fetch", async (path: string, o?: { method?: string; body?: string }) => {
    const name = `${o?.method ?? "GET"} ${path}`;
    const body = (o?.body ? JSON.parse(o.body) : {}) as Body;
    asked.push({ path: name, body });
    const [status, answer] = (await server[name]?.(body)) ?? [200, {}];
    return new Response(JSON.stringify(answer), { status });
  });
});

/* a page opened (again) in the same tab: what the browser keeps stays, nothing in memory does */
async function open(search = "", page: () => Promise<ReactElement> = async () => createElement((await import("./SignupForm")).SignupForm)) {
  vi.resetModules();
  kept.clear();
  hand.effects = [];
  Object.assign(window.location, { search });
  (await import("./demoSandbox")).installAccounts();
  root = await page();
  draw();
  await settle();
}
async function signUp(search = "") {
  await open(search);
  if (!input("s-name")) await press("Create account");
  for (const [id, v] of [["s-name", "Sara"], ["s-email", sara.email], ["s-phone", "790001234"], ["s-password", "Zebra-lamp-4417"]]) type(id, v);
  await send("s-name");
  type("email-code", "123456");
  await send("email-code");
}

describe("the sign-up's number step", () => {
  it("opens as soon as the account is made: \"Change my details\" is gone while the message is being sent, and it says the code is on WhatsApp", async () => {
    let answer = (_: [number, object]) => {};
    server["POST /api/account/phone"] = () => new Promise((r) => (answer = r));
    await signUp();
    expect(sends()).toHaveLength(1);
    expect(sends()[0].body).toEqual({ send: true, lang: "en" });
    expect(button("Change my details")).toBeUndefined();
    expect(button("Continue without confirming")).toBeTruthy();
    expect(draw().text).toContain("Sending a 6-digit code to your number on WhatsApp");
    answer([200, { result: "ok", to: TO }]);
    await settle();
    expect(draw().text).toContain("We sent a 6-digit code on WhatsApp to");
    lang.now = "ar";
    expect(draw().text).toContain("أرسلنا رمزًا من 6 أرقام على واتساب إلى");
    lang.now = "en";
    server["POST /api/account/phone"] = () => [200, { result: "ok", checked: true }];
    type("email-code", "111222");
    await send("email-code");
    expect(went).toEqual({ to: ["/onboarding"], replaced: [] });
    expect(profile()).toMatchObject({ email: sara.email });
  });

  it("the message could not be sent: said of WhatsApp, in both languages", async () => {
    server["POST /api/account/phone"] = () => [502, { result: "send-failed", to: TO }];
    await signUp();
    expect(draw().text).toContain("We couldn't send the code on WhatsApp to");
    lang.now = "ar";
    expect(draw().text).toContain("لم نتمكّن من إرسال الرمز على واتساب إلى");
  });

  it("loaded again: the step is there with the code already sent, never an empty form, and he goes on from it", async () => {
    await signUp();
    await open();
    expect(draw().text).toContain("Confirm your mobile number");
    expect(draw().text).toContain(TO);
    expect(input("s-name")).toBeUndefined();
    expect(sends()).toHaveLength(1);
    await press("Continue without confirming");
    expect(went.to).toEqual(["/onboarding"]);
    expect(profile()).toEqual(sara);
    /* over: another visit to the page is the form's */
    await open();
    expect(draw().text).not.toContain("Confirm your mobile number");
  });

  it("loaded again on the way to the tour: the step, then the tour", async () => {
    await signUp("?next=demo&tab=create");
    await open("?next=demo&tab=create");
    await press("Continue without confirming");
    expect(went.to).toEqual(["/demo"]);
  });

  it.each([
    ["an hour later", () => vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61 * 60_000)],
    ["confirmed in another tab since", () => void (server["GET /api/account"] = () => [200, { result: "ok", profile: sara, phoneChecked: true }])],
    ["WhatsApp codes turned off since", () => void (server["GET /api/account"] = () => [200, { result: "ok", profile: sara }])],
  ])("loaded again %s: on to the setup", async (_, then) => {
    await signUp();
    const spy = then();
    await open();
    await settle();
    spy?.mockRestore();
    expect(went.to).toEqual(["/onboarding"]);
  });

  it("another account signed in from another tab: he is sent to sign in, and nothing of the one before is kept", async () => {
    await signUp();
    const omar = { email: "omar@example.test", name: "Omar", phone: "+962770000001" };
    localStorage.setItem("bastah-account", omar.email);
    server["GET /api/auth/me"] = () => [200, { result: "ok", account: omar }];
    await press("Continue without confirming");
    expect(went).toEqual({ to: [], replaced: ["/signup?tab=login"] });
    expect(["seen-account-phone", "seen-account-profile", "bastah-phone-step"].map((k) => sessionStorage.getItem(k))).toEqual([null, null, null]);
    expect(localStorage.getItem("bastah-account")).toBe(omar.email);
  });

  it("the server doesn't answer: he still goes on with the account just made", async () => {
    await signUp();
    server["GET /api/auth/me"] = () => Promise.reject(new TypeError("Failed to fetch"));
    await press("Continue without confirming");
    expect(went).toEqual({ to: ["/onboarding"], replaced: [] });
  });

  it("WhatsApp codes off: no step, no question to the server about it, straight on", async () => {
    server["POST /api/auth/signup/code"] = () => [200, { result: "ok", account: sara }];
    await signUp();
    expect(went.to).toEqual(["/onboarding"]);
    expect(asked.map((x) => x.path).filter((p) => /phone|auth\/me/.test(p))).toEqual([]);
    expect(sessionStorage.getItem("bastah-phone-step")).toBeNull();
  });
});

describe("Settings", () => {
  const settings = async () => {
    localStorage.setItem("bastah-account", sara.email);
    await open("", async () => createElement((await import("./Settings")).Settings));
  };
  beforeEach(() => {
    server["GET /api/account"] = () => [200, { result: "ok", profile: { ...sara, city: "" }, phoneChecked: false }];
  });

  it("the password is asked for first, a wrong one is said, and \"Send a new code\" still has it", async () => {
    server["POST /api/account/phone"] = (b) => (b.password === "right one" ? [200, { result: "ok", to: TO }] : [403, { result: "wrong-password" }]);
    await settings();
    expect(draw().text).toContain("Not confirmed");
    await send("phone-check-password");
    expect(draw().text).toContain("Type your password.");
    expect(sends()).toHaveLength(0);
    type("phone-check-password", "wrong one");
    await send("phone-check-password");
    expect(draw().text).toContain("The password isn't right.");
    type("phone-check-password", "right one");
    await send("phone-check-password");
    expect(draw().text).toContain("We sent a 6-digit code on WhatsApp to");
    expect(sends().map((x) => x.body.password)).toEqual(["wrong one", "right one"]);
  });

  it("2-step sign-in turned on by WhatsApp with the same number: the card says confirmed at once", async () => {
    server["GET /api/auth/totp/setup"] = () => [200, { result: "ok", on: false, phone: true, mobile: sara.phone }];
    server["POST /api/auth/totp/setup"] = (b) => {
      if (b.send) return [200, { result: "ok", sent: true, to: TO }];
      server["GET /api/account"] = () => [200, { result: "ok", profile: { ...sara, city: "" }, phoneChecked: true }];
      return [200, { result: "ok", on: true, method: "phone", recoveryCodes: ["AAAA-BBBB"] }];
    };
    await settings();
    find((x) => x.props["aria-labelledby"] === "two-step-how").props.onChange("phone");
    await press("Turn on");
    await send("two-step-phone");
    type("two-step-code", "111222");
    type("two-step-password", "right one");
    expect(draw().text).toContain("Not confirmed");
    await send("two-step-code");
    expect(draw().text).not.toContain("Not confirmed");
    expect(draw().text).toContain("Confirmed");
  });
});

describe("the forgotten password's code", () => {
  it.each(["Didn't get it on WhatsApp? Email me the code", "Send a new code"])("\"%s\": the cursor is back in the code's box", async (words) => {
    server["POST /api/auth/reset/request"] = (b) => [200, { result: "sent", long: false, via: b.by }];
    await open("", async () => createElement((await import("./ForgotPassword")).ForgotPassword, { initial: sara.email, whatsapp: true, onBack() {}, onDone() {} }));
    find((x) => x.type === "input" && x.props.value === "whatsapp").props.onChange();
    await send("fp-contact");
    expect(input("fp-code")).toBeTruthy();
    focused = [];
    const later = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
    try {
      /* the countdown of the minute, which the page's clock drives */
      if (words === "Send a new code") {
        kept.forEach((cells) => cells.forEach((c) => typeof (c as Cell).v === "number" && ((c as Cell).v as number) > 1e12 && ((c as Cell).v = 0)));
      }
      await press(words);
    } finally {
      later.mockRestore();
    }
    expect(focused.at(-1)).toBe("fp-code");
  });
});
