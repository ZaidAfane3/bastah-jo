/* What Claude's page of Connect Apps (Apps.tsx) and the Allow page (ConnectApp.tsx) of «بسطة في Claude» do as their answers
   come late, come in another order, or say he is signed out. Each page runs whole here, called by hand. */
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Said } from "./merchantApi";

/* a component called by hand: its state and effects are kept here, by their order */
const hand = vi.hoisted(() => {
  type Cell = { value?: unknown; deps?: unknown[] };
  const h = { cells: [] as Cell[], at: 0, late: [] as (() => void)[] };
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
    return [cell.value, (v: unknown) => void (cell.value = typeof v === "function" ? v(cell.value) : v)];
  };
  return Object.assign(h, {
    hooks: { useState: state, useRef: (first: unknown) => memo(() => ({ current: first }), []), useMemo: memo, useCallback: (f: unknown, deps: unknown[]) => memo(() => f, deps), useEffect: effect, useLayoutEffect: effect, useContext: () => ({}), useSyncExternalStore: (_: unknown, now: () => unknown) => now() },
  });
});
vi.mock("react", async (real) => ({ ...(await real<object>()), ...hand.hooks }));
vi.mock("./Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: "en" }) }));

/* each tab reads the pages' whole code again */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const all = (x: unknown): El[] => (Array.isArray(x) ? x.flatMap(all) : x && typeof x === "object" && "props" in x ? [x as El, ...all((x as El).props.children)] : []);
/* draws it, then does its effects */
const draw = (f: () => unknown, cells: typeof hand.cells): El[] => {
  Object.assign(hand, { cells, at: 0, late: [] });
  const out = all(f());
  hand.late.forEach((e) => e());
  return out;
};
const settle = () => new Promise((r) => setTimeout(r, 20));
const EMAIL = "sara@example.test";

class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(i: number) {
    return [...this.kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(k, String(v));
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
}
let went: string[];
let session: FakeStorage;
let doc: EventTarget & { visibilityState: string };

/* a tab signed in to his account, opened on `at`; the server's answers: `answer`, by the address asked */
async function tab(at: string, answer: (path: string, method: string, body?: string) => Promise<Said>) {
  vi.resetModules();
  went = [];
  session = new FakeStorage();
  const local = new FakeStorage();
  local.setItem("bastah-account", EMAIL);
  const u = new URL(at, "https://x.test");
  doc = Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", documentElement: { lang: "en" }, title: "" });
  vi.stubGlobal("Storage", FakeStorage);
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    localStorage: local, sessionStorage: session,
    location: { pathname: u.pathname, search: u.search, hash: "", href: u.href, replace: (x: string) => void went.push(x), assign: (x: string) => void went.push(x), reload: () => void went.push("reload") },
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => undefined,
  }));
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("navigator", { cookieEnabled: false });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("fetch", async (path: string, o?: { method?: string; body?: string }) => {
    const r = await answer(String(path), o?.method ?? "GET", o?.body);
    if (!r) throw new TypeError("no connection");
    return new Response(JSON.stringify(r.data), { status: r.status });
  });
  (await import("./demoSandbox")).installAccounts();
}

describe("Claude's page of Connect Apps, when he goes to Claude and comes back before it is read", () => {
  type Page = { is: string; answer?: { apps: { id: string }[] } };
  const apps = (...ids: string[]): Said => ({ status: 200, data: { result: "ok", allowed: true, from: null, apps: ids.map((id) => ({ id, of: "claude", app: "Claude", madeAt: "2026-12-20T09:00:00.000Z", usedAt: null })) } });
  let answers: ((r: Said) => void)[];
  let cells: typeof hand.cells;
  let page: () => Page;
  beforeEach(async () => {
    answers = [];
    cells = [];
    await tab("/apps/claude", (path) => (path === "/api/connections" ? new Promise((r) => answers.push(r)) : Promise.resolve({ status: 200, data: {} })));
    const [{ AiAppBody }, { AppPage }, { appOf }] = await Promise.all([import("./ClaudeSettings"), import("./Apps"), import("./appsList")]);
    const app = appOf("claude");
    if (!app) throw new Error("no such app");
    page = () => draw(() => AppPage({ app }), cells).find((e) => (e.type as unknown) === AiAppBody)?.props.state as Page;
    page();
    doc.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(answers).toHaveLength(2);
  });
  const say = async (i: number, r: Said) => {
    answers[i](r);
    await settle();
  };

  it("the first answer is shown though a second read began, and stays when that one fails", async () => {
    await say(0, apps("1"));
    expect(page()).toMatchObject({ is: "ready", answer: { apps: [{ id: "1" }] } });
    await say(1, null);
    expect(page()).toMatchObject({ is: "ready", answer: { apps: [{ id: "1" }] } });
  });
  it("the second fails first: it waits for the first", async () => {
    await say(1, null);
    expect(page().is).toBe("loading");
    await say(0, apps("1"));
    expect(page().is).toBe("ready");
  });
  it("both fail, in either order: it says so, with Try again", async () => {
    await say(1, null);
    await say(0, null);
    expect(page().is).toBe("failed");
  });
  it("an older answer never takes a newer one's place", async () => {
    await say(1, apps("2", "1"));
    await say(0, apps("1"));
    expect(page().answer?.apps.map((a) => a.id)).toEqual(["2", "1"]);
  });
});

describe("disconnecting one AI app", () => {
  it("ends that one alone: the others stay connected, on its page and on theirs", async () => {
    const apps = (["claude", "chatgpt", "perplexity"] as const).map((of) => ({ id: `id-${of}`, of, app: of, madeAt: "2026-12-20T09:00:00.000Z", usedAt: null }));
    const sent: unknown[] = [];
    await tab("/apps/chatgpt", async (path, method, body) => {
      if (path !== "/api/connections") return { status: 200, data: {} };
      if (method === "POST") sent.push(JSON.parse(body ?? "null"));
      return { status: 200, data: method === "POST" ? { result: "ok" } : { result: "ok", allowed: true, from: null, apps } };
    });
    vi.stubGlobal("requestAnimationFrame", () => 0);
    const [{ AppPage }, { AiAppBody }, { appOf }] = await Promise.all([import("./Apps"), import("./ClaudeSettings"), import("./appsList")]);
    const app = appOf("chatgpt");
    if (!app) throw new Error("no such app");
    const cells: typeof hand.cells = [];
    const page = () => draw(() => AppPage({ app }), cells);
    const own = (els: El[]) => (els.find((e) => (e.type as unknown) === AiAppBody)?.props.state as { answer?: { apps: { id: string }[] } }).answer?.apps.map((a) => a.id);
    /* where each of the other apps stands, by the cards under the page */
    const cards = (els: El[]) => {
      const all = els.find((e) => "all" in e.props)?.props.all as Record<string, { is: string }>;
      return [all.claude.is, all.chatgpt.is, all.perplexity.is];
    };
    page();
    await settle();
    expect([own(page()), cards(page())]).toEqual([["id-chatgpt"], ["on", "on", "on"]]);
    (page().find((e) => e.type === "button" && e.props.children === "Disconnect")?.props.onClick as () => void)();
    (page().find((e) => "onAnswer" in e.props)?.props.onAnswer as (yes: boolean) => void)(true);
    await settle();
    expect(sent).toEqual([{ disconnect: "id-chatgpt" }]);
    expect([own(page()), cards(page())]).toEqual([[], ["on", "ready", "on"]]);
  });
});

describe("the Allow page, sent back by the first step", () => {
  /* app/api/oauth/authorize: a request that isn't right */
  it.each([["1", "expired"]])("error=%s says %s", async (error, is) => {
    await tab(`/connect?error=${error}`, async () => ({ status: 200, data: {} }));
    const { ConnectApp, ConnectBody } = await import("./ConnectApp");
    const cells: typeof hand.cells = [];
    const body = () => draw(ConnectApp, cells).find((e) => (e.type as unknown) === ConnectBody)?.props as { state: { is: string } };
    body();
    await settle();
    expect(body().state.is).toBe(is);
  });
});

describe("the Allow page, answered that he is signed out", () => {
  const AT = "/connect?request=abc";
  const BACK = `/signup?tab=login&next=${encodeURIComponent(AT)}`;
  const note = () => session.getItem("bastah-signed-out");
  const ready: Said = { status: 200, data: { result: "ok", app: "Claude", host: "claude.ai", store: "Rose", allowed: true, from: "growth" } };
  /* the page opened; `asked` answers its own route, `me` the session's check */
  const open = async (asked: (method: string) => Said, me: Said) => {
    await tab(AT, async (path, method) => (path.startsWith("/api/connections/request") ? asked(method) : path === "/api/auth/me" ? me : { status: 200, data: {} }));
    const { ConnectApp, ConnectBody } = await import("./ConnectApp");
    const cells: typeof hand.cells = [];
    const body = () => draw(ConnectApp, cells).find((e) => (e.type as unknown) === ConnectBody)?.props as { state: { is: string }; busy: string | null; onAnswer: (allow: boolean) => void };
    body();
    await settle();
    return body;
  };
  const out = (result: string): Said => ({ status: 401, data: { result } });

  it("his account was opened on another device: the sign-in page is told to say so, and leads back here", async () => {
    await open(() => out("other-device"), out("other-device"));
    expect(new Set(went)).toEqual(new Set([BACK]));
    expect(note()).toBe("other-device");
  });
  it("the same when it is his Allow that is refused", async () => {
    const body = await open((method) => (method === "GET" ? ready : out("other-device")), out("other-device"));
    expect([body().state.is, went]).toEqual(["ready", []]);
    body().onAnswer(true);
    await settle();
    expect(new Set(went)).toEqual(new Set([BACK]));
    expect(note()).toBe("other-device");
  });
  it("a session that only ended is not called another device's", async () => {
    await open(() => out("none"), out("none"));
    expect(new Set(went)).toEqual(new Set([BACK]));
    expect(note()).toBe("1");
  });
  it("a suspended store goes to its own page", async () => {
    await open(() => out("none"), { status: 403, data: { result: "suspended", reason: "x", since: null } });
    expect([went, (globalThis.window as Window).location.href]).toEqual([[], "/suspended"]);
  });
  it("signed in again meanwhile: it asks once more, and never goes round for ever", async () => {
    const mine: Said = { status: 200, data: { result: "ok", account: { email: EMAIL, name: "S", phone: "" } } };
    let n = 0;
    const body = await open(() => (n++ ? ready : out("other-device")), mine);
    expect([body().state.is, went]).toEqual(["ready", []]);
    n = 0;
    const stuck = await open(() => (n++, out("none")), mine);
    expect([stuck().state.is, n]).toEqual(["failed", 2]);
  });
});
