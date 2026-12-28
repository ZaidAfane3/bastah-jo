/* Diwan's plan transfers and the two locked settings cards, used as staff use them: the list never looks empty when it did
   not load and asks again when something came in, a typed reason or setting is never lost without a word, and money
   recorded already is closed instead of recorded twice. This project tests without a page, so a page is drawn here by a
   small stand-in for React (`draw`), as in components/productsKept.test.tsx. */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerLeave, leaveAsking } from "../leaveGuard";
import { PLAN_CLIQ_DEFAULT } from "../planPay";

/* ---------------- React, for components called by hand ---------------- */
type Cell = { v?: unknown; deps?: unknown[]; stop?: unknown };
const hand = vi.hoisted(() => ({ cells: [] as unknown[], at: 0, stale: false, effects: [] as (() => void)[] }));
vi.mock("react", async (real) => {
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
    ...(await real<object>()),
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
type Drawn = { type: unknown; props: Record<string, unknown> };
const kept = new Map<string, Cell[]>();
let root: ReactElement;
function walk(x: ReactNode, place: string, out: Drawn[], live: Set<string>) {
  if (Array.isArray(x)) return x.forEach((y, i) => walk(y as ReactNode, `${place}.${i}`, out, live));
  if (!isValidElement<Record<string, unknown>>(x)) return;
  const { type, props, key } = x as ReactElement<Record<string, unknown>> & { type: unknown };
  const at = `${place}/${key ?? ""}${typeof type === "function" ? type.name : typeof type === "string" ? type : ""}`;
  out.push({ type, props });
  if (typeof type !== "function") return walk(props.children as ReactNode, at, out, live);
  live.add(at);
  Object.assign(hand, { cells: kept.get(at) ?? [], at: 0 });
  kept.set(at, hand.cells as Cell[]);
  walk((type as (p: object) => ReactNode)(props), at, out, live);
}
function draw(): Drawn[] {
  for (let i = 0; i < 50; i++) {
    const out: Drawn[] = [];
    const live = new Set<string>();
    hand.stale = false;
    walk(root, "", out, live);
    /* what is no longer on the page ends */
    for (const [at, cells] of kept)
      if (!live.has(at)) {
        kept.delete(at);
        cells.forEach((c) => typeof c.stop === "function" && c.stop());
      }
    hand.effects.splice(0).forEach((f) => f());
    if (!hand.stale) return out;
  }
  throw new Error("drawn again without end");
}
const text = (x: unknown): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(text).join("") : isValidElement<{ children?: unknown }>(x) ? text(x.props.children) : "");

/* ---------------- Diwan around it ---------------- */
const net = vi.hoisted(() => ({
  sent: [] as { url: string; method: string; body: Record<string, unknown> }[],
  answer: (() => ({ ok: true, status: 200, data: { result: "ok" } })) as (url: string, method: string, body: Record<string, unknown>) => { ok: boolean; status: number; data: unknown },
}));
vi.mock("../sendChange", async (real) => ({
  ...(await real<object>()),
  sendChange: async (url: string, method: string, body: Record<string, unknown>) => {
    net.sent.push({ url, method, body });
    return net.answer(url, method, body);
  },
}));
vi.mock("../Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("../CopyButton", () => ({ CopyButton: () => null }));
vi.mock("../ticketStream", () => ({ useTicketStream: () => {} }));
vi.mock("next/navigation", () => ({ usePathname: () => "/diwan/payments", useRouter: () => ({ replace() {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./dialogs", async (real) => ({ ...(await real<object>()), Dialog: (p: { title: ReactNode; body: ReactNode; children: ReactNode; footer: ReactNode }) => [createElement("h2", { key: "t" }, p.title), createElement("p", { key: "b" }, p.body), p.children, p.footer] }));
vi.mock("./ui", async (real) => ({ ...(await real<object>()), SaveBtn: (p: object) => createElement("button", p) }));

const { PlanTransfers } = await import("./PlanTransfers");
const { useBadges } = await import("./badges");
const { DIWAN_NAV } = await import("./nav");
const { PlanCliqCard } = await import("@/app/diwan/(console)/settings/PlanCliqCard");
const { LegalTemplates } = await import("@/app/diwan/(console)/settings/LegalTemplates");
const { SETTING_DEFAULTS } = await import("./platformSettings");

const row = (id: string, o: object = {}) => ({
  id, shopId: "7", shop: "Cedar", storeNumber: 91001, owner: "Rami", plan: "growth", amount: "19.990", reference: `FT${id}`, sentAt: "2026-12-28T10:00:00Z",
  current: { plan: null, paidUntil: null }, gives: { kind: "start", until: "2027-01-28", credit: 0 }, ...o,
});
/* what the server has: the waiting transfers (null: it does not answer) and the red number */
let server: { rows: object[] | null; asked: number; n: number };
/* the elements of the page: a component's own props are not its page */
const on = (type: string) => draw().filter((d) => d.type === type);
const shown = () => {
  const parts: string[] = [];
  const all = draw();
  for (const d of all) if (typeof d.type === "string" && !["section", "div", "form", "table", "tbody", "tr", "thead", "fieldset", "dl"].includes(d.type)) parts.push(text(d.props.children));
  return parts.join(" | ");
};
const settle = async (ms = 400) => {
  draw();
  await vi.advanceTimersByTimeAsync(ms);
  /* what the time brought is drawn, asks the server, and is drawn again */
  for (let i = 0; i < 4; i++) {
    draw();
    await vi.advanceTimersByTimeAsync(1);
  }
  draw();
};
const press = async (label: string, nth = 0) => {
  const all = on("button").filter((d) => text(d.props.children) === label);
  expect(all.length, `${label} in: ${on("button").map((d) => text(d.props.children)).join(" | ")}`).toBeGreaterThan(nth);
  expect(all[nth].props.disabled, label).toBeFalsy();
  (all[nth].props.onClick as () => void)();
  await settle();
};
const type = (find: (p: Record<string, unknown>) => boolean, value: string) => {
  const box = draw().find((d) => (d.type === "input" || d.type === "textarea") && find(d.props));
  expect(box).toBeTruthy();
  (box!.props.onChange as (e: object) => void)({ target: { value } });
  draw();
};
const password = (p: Record<string, unknown>) => p.type === "password";
const dialog = () => draw().find((d) => typeof d.type === "function" && "onSubmit" in d.props && "footer" in d.props)?.props as { onClose: () => void; onSubmit: () => void } | undefined;
const enter = async () => {
  dialog()!.onSubmit();
  await settle();
};
const start = async (x: ReactElement) => {
  root = x;
  await settle();
};

beforeEach(() => {
  vi.useFakeTimers();
  kept.clear();
  net.sent.length = 0;
  net.answer = (url) => ({ ok: true, status: 200, data: url.includes("badges") ? { counts: { payments: 0 } } : { result: "ok" } });
  server = { rows: [], asked: 0, n: 0 };
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.includes("badges")) return new Response(JSON.stringify({ counts: { payments: server.n } }));
    server.asked++;
    return server.rows ? new Response(JSON.stringify({ rows: server.rows })) : new Response("{}", { status: 503 });
  });
});
afterEach(() => {
  /* the page closes, with its timers */
  root = createElement("p");
  draw();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the transfers to confirm", () => {
  /* the page inside the console: its sidebar's numbers are what tells it something came in */
  let numbers: ReturnType<typeof useBadges>;
  const Console = () => {
    numbers = useBadges("/diwan/payments", DIWAN_NAV);
    return createElement(PlanTransfers, { onRecorded: () => {} });
  };

  it("nothing waiting shows nothing; a list that did not load says so, with a way to ask again", async () => {
    await start(createElement(Console));
    expect(shown()).toBe("");
    server.rows = null;
    window.dispatchEvent(new Event("focus"));
    await settle();
    expect(shown()).toContain("This couldn't be loaded");
    server.rows = [row("1")];
    await press("Try again");
    expect(shown()).toContain("FT1");
    expect(shown()).not.toContain("couldn't");
  });

  it("asks again when its number goes up, when Payments is pressed again and when the window comes back", async () => {
    await start(createElement(Console));
    server.rows = [row("1")];
    server.n = 1;
    await settle(46_000);
    expect(shown()).toContain("FT1");
    server.rows = [row("1"), row("2")];
    numbers.seen("payments");
    await settle();
    expect(shown()).toContain("FT2");
    server.rows = [row("3")];
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    const asked = server.asked;
    await settle();
    expect(shown()).toContain("FT3");
    expect(server.asked).toBe(asked + 1);
    /* the same number again is nothing new */
    server.n = 0;
    await settle(46_000);
    const still = server.asked;
    await settle(46_000);
    expect(server.asked).toBe(still);
  });

  it("an open answer keeps what is typed while the list changes, and asks before it is lost", async () => {
    server.rows = [row("1"), row("2")];
    await start(createElement(Console));
    await press("Refuse");
    type((p) => p.maxLength === 500, "No transfer with this number");
    server.rows = [];
    window.dispatchEvent(new Event("focus"));
    await settle();
    expect(draw().find((d) => d.type === "textarea")?.props.value).toBe("No transfer with this number");
    /* Cancel, Escape and a click beside it */
    for (const close of [() => press("Cancel"), async () => dialog()!.onClose()]) {
      await close();
      expect(leaveAsking()).toBeTruthy();
      expect(dialog()).toBeTruthy();
      answerLeave(false);
    }
    dialog()!.onClose();
    answerLeave(true);
    expect(dialog()).toBeUndefined();
  });

  it("nothing typed closes at once", async () => {
    server.rows = [row("1")];
    await start(createElement(Console));
    await press("Refuse");
    await press("Cancel");
    expect(leaveAsking()).toBeFalsy();
    expect(dialog()).toBeUndefined();
  });

  const found = (o: object = {}) => ({ ok: false, status: 409, data: { result: "same-payment", other: false, payment: { id: "55", amount: "19.990", paidOn: "2026-12-27", sameNumber: false }, ...o } });
  const confirms = () => net.sent.filter((x) => x.url.includes("plan-requests")).map((x) => x.body);
  const confirmWith = async (answer: ReturnType<typeof found>) => {
    server.rows = [row("1")];
    await start(createElement(Console));
    await press("Confirm");
    type(password, "pw");
    net.answer = () => answer;
    await enter();
  };

  it("money recorded already for this store: which payment, and Enter closes the request as it", async () => {
    await confirmWith(found());
    expect(shown()).toMatch(/same amount, with no transfer number.*19\.99.*27 Dec/);
    net.answer = () => ({ ok: true, status: 200, data: { result: "ok" } });
    await enter();
    expect(confirms()).toEqual([{ confirm: true, until: "2027-01-28", myPassword: "pw" }, { confirm: true, same: true, payment: "55", myPassword: "pw" }]);
    expect(dialog()).toBeUndefined();
  });

  it("or it is another payment, and is recorded", async () => {
    await confirmWith(found());
    await press("Another payment, confirm");
    expect(confirms().at(-1)).toEqual({ confirm: true, until: "2027-01-28", myPassword: "pw", again: true });
  });

  it("another store's payment can't be closed as this one", async () => {
    await confirmWith(found({ other: true }));
    expect(shown()).toContain("already recorded for another store");
    expect(shown()).not.toContain("close the request");
    await enter();
    expect(confirms().at(-1)).toMatchObject({ again: true });
  });
});

describe("the two locked settings cards", () => {
  const legal = { owner: true, hasPassword: true };
  const entry = <T,>(value: T) => ({ value, saved: true, updatedAt: null, by: null });
  const page = () => createElement("main", null,
    createElement(LegalTemplates, { key: "l", e: legalEntry, legal }), createElement(PlanCliqCard, { key: "c", e: cliqEntry, legal }));
  const legalEntry = entry(SETTING_DEFAULTS.store_legal_templates);
  const cliqEntry = entry({ ...PLAN_CLIQ_DEFAULT, cliq: "BASTAH", name: "Bastah" });
  /* one unlock for the sign-in, as server/staffConfirm.ts keeps it */
  let open = false;
  beforeEach(() => {
    open = false;
    net.answer = (url, method, body) => {
      if (url.endsWith("/unlock")) open = method === "POST";
      else if (!open) return { ok: false, status: 403, data: { result: "locked" } };
      else {
        open = false;
        return { ok: true, status: 200, data: { result: "ok", value: body.value } };
      }
      return { ok: true, status: 200, data: { result: "ok" } };
    };
  });
  const unlock = async (nth: number) => {
    if (!dialog()) await press("Unlock to edit", nth);
    type(password, "pw");
    await enter();
  };
  const box = (id: string) => draw().find((d) => d.props.id === id && typeof d.type === "string")?.props.value;

  it("saving one keeps what is typed in the other: the password again, then it saves", async () => {
    await start(page());
    await unlock(0);
    type((p) => p.id === "legal-returns-ben", "Our new return policy");
    await unlock(0);
    type((p) => p.id === "plan-cliq-name", "Bastah Co");
    await press("Save and lock", 1);
    await settle(5000);
    expect(net.sent.at(-1)!.method).toBe("DELETE");
    await press("Save and lock");
    /* asked again at once, and nothing said to be lost */
    expect(dialog()).toBeTruthy();
    expect(shown()).toContain("What you typed is not saved yet, but it is kept");
    dialog()!.onClose();
    draw();
    expect(shown()).toContain("What you typed is not saved yet, but it is kept");
    expect(shown()).not.toContain("Our new return policy");
    await unlock(0);
    expect(box("legal-returns-ben")).toBe("Our new return policy");
    await press("Save and lock");
    expect(net.sent.filter((x) => x.method === "PUT").at(-1)!.body).toMatchObject({ key: "store_legal_templates", value: { returns: { body: { en: "Our new return policy" } } } });
  });

  it("the 10 minutes end: what is typed is kept, and only then said to be", async () => {
    await start(page());
    await unlock(1);
    type((p) => p.id === "plan-cliq-name", "Bastah Co");
    await settle(10 * 60_000);
    expect(box("plan-cliq-name")).toBeUndefined();
    expect(shown()).toContain("but it is kept");
    await unlock(1);
    expect(box("plan-cliq-name")).toBe("Bastah Co");
    await press("Lock without saving");
    await unlock(1);
    expect(box("plan-cliq-name")).toBe("Bastah");
    await settle(10 * 60_000);
    expect(shown()).toContain("Locked again: an unlock lasts 10 minutes");
    expect(shown()).not.toContain("but it is kept");
  });
});
