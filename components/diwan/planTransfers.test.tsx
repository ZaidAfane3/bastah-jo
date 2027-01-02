/* Diwan's plan transfers and the two locked settings cards, used as staff use them: the list never looks empty when it did
   not load and asks again when something came in, a typed reason or setting is never lost without a word, and money
   recorded already is closed instead of recorded twice. This project tests without a page, so a page is drawn here by a
   small stand-in for React (`draw`), as in components/productsKept.test.tsx. At the end, the merchant's side of the same
   transfer: his plan card and Home. */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerLeave, leaveAsking, releaseLeave } from "../leaveGuard";
import { STAFF_TEXT } from "../limits";
import { PLAN_CLIQ_DEFAULT } from "../planPay";
import { PLANS_DEFAULT } from "../plans";
import { REFUSE_REASONS } from "./waitingTransfer";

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
    use: (x: unknown) => x,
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
    const said = net.answer(url, method, body);
    if (method === "PUT" && late) await late();
    return said;
  },
}));
vi.mock("../Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("../dash/Toast", () => ({ StackToast: () => null, ToastHost: () => null, toast: () => {} }));
vi.mock("../CopyButton", () => ({ CopyButton: () => null }));
vi.mock("../StatefulButton", () => ({ StatefulButton: (p: object) => createElement("button", p) }));
vi.mock("../ticketStream", () => ({ useTicketStream: () => {} }));
vi.mock("next/navigation", () => ({ usePathname: () => "/diwan/payments", useRouter: () => ({ replace() {} }), useSearchParams: () => new URLSearchParams() }));
const his = vi.hoisted(() => ({ plan: null as unknown }));
vi.mock("../planClient", async (real) => ({ ...(await real<object>()), usePlan: () => his.plan, usePlanFailed: () => false }));
vi.mock("../merchantApi", async (real) => ({ ...(await real<object>()), onServer: () => true }));
/* the parts of the store page beside its payment form */
vi.mock("./Contact", () => ({ askShopContacts: () => {}, ContactCell: () => null, ContactDialog: () => null }));
/* the upload box: a stand-in that keeps what a chosen file is given to */
vi.mock("../FileDrop", () => ({ FileDrop: (p: { onFiles: unknown; filled?: (pick: () => void) => ReactNode }) => createElement("section", { "data-drop": p.onFiles }, p.filled?.(() => {})) }));
vi.mock("../fileBase64", () => ({ toBase64: async () => "QUJD" }));
vi.mock("./ShopNotes", () => ({ ShopNotes: () => null }));
vi.mock("./dialogs", async (real) => ({ ...(await real<object>()), Dialog: (p: { title: ReactNode; body: ReactNode; children: ReactNode; footer: ReactNode }) => [createElement("h2", { key: "t" }, p.title), createElement("p", { key: "b" }, p.body), p.children, p.footer] }));
vi.mock("./ui", async (real) => ({ ...(await real<object>()), SaveBtn: (p: object) => createElement("button", p) }));

/* a save whose answer is still on its way */
let late: (() => Promise<void>) | null = null;
const { PlanTransfers } = await import("./PlanTransfers");
const { useBadges } = await import("./badges");
const { DIWAN_NAV } = await import("./nav");
const { PlanCliqCard } = await import("@/app/diwan/(console)/settings/PlanCliqCard");

const row = (id: string, o: object = {}) => ({
  id, shopId: "7", shop: "Cedar", storeNumber: 91001, owner: "Rami", lang: "ar", suspended: false, plan: "growth", amount: "19.990", reference: `FT${id}`, sentAt: "2026-12-28T10:00:00Z",
  receipt: null, current: { plan: null, paidUntil: null }, gives: { kind: "start", until: "2027-01-28", starts: null }, ...o,
});
const theme = (id: string, o: object = {}) => ({
  id, shopId: "8", shop: "Olive", storeNumber: 91002, owner: "Dana", lang: "en", theme: "lamma", themeName: { en: "Lamma", ar: "لَمّة" }, amount: "39.000", reference: `FT-T${id}`, sentAt: "2026-12-28T11:00:00Z", receipt: null,
  current: { plan: null, paidUntil: null }, suspended: false, ...o,
});
/* what the server has: the waiting transfers (null: it does not answer), the themes' too, and the red number */
let server: { rows: object[] | null; themes?: object[]; asked: number; n: number };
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
    return server.rows ? new Response(JSON.stringify({ rows: server.rows, themes: server.themes })) : new Response("{}", { status: 503 });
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

  it("a plan that has ended comes first, and each says how long it has waited", async () => {
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    server.rows = [{ ...row("1"), sentAt: ago(50) }, { ...row("2"), sentAt: ago(3), ended: true, current: { plan: "growth", paidUntil: "2026-12-20" } }, { ...row("3"), sentAt: ago(0.5) }];
    await start(createElement(Console));
    const text = shown();
    const at = ["FT2", "FT1", "FT3"].map((x) => text.indexOf(x));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (const w of ["Waiting 3 hours", "Waiting 2 days", "Waiting 30 minutes", "Ended"]) expect(text).toContain(w);
  });

  it("the receipt is one press away in the list and in the answer: a picture is shown there, a PDF downloads; none is said", async () => {
    const links = () => on("a").filter((d) => String(d.props.href).startsWith("/api/diwan/receipts/")).map((d) => [d.props.href, text(d.props.children)]);
    const pictures = () => on("img").map((d) => d.props.src);
    server.rows = [row("1", { receipt: { id: "aa", name: "r.png", picture: true } }), row("2")];
    server.themes = [theme("3", { receipt: { id: "bb", name: "r.pdf", picture: false } })];
    await start(createElement(Console));
    expect(links()).toEqual([["/api/diwan/receipts/aa", "Open the receipt"], ["/api/diwan/receipts/bb", "Download the receipt (PDF)"]]);
    expect(pictures()).toEqual([]);
    for (const [nth, picture, count] of [[0, ["/api/diwan/receipts/aa"], 3], [1, [], 2], [2, [], 3]] as const) {
      await press("Confirm", nth);
      expect([pictures(), links().length]).toEqual([picture, count]);
      expect(draw().some((d) => d.type === "dd" && text(d.props.children) === "None")).toBe(nth === 1);
      await press("Cancel");
    }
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
    /* (only the ask of each minute) */
    expect(server.asked - still).toBeLessThanOrEqual(1);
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

  it("a ready reason is one press, in the merchant's language, and can still be changed", async () => {
    server.rows = [row("1")];
    server.themes = [theme("1")];
    await start(createElement(Console));
    const reasonBox = () => draw().find((d) => d.type === "textarea")?.props.value;
    await press("Refuse", 0);
    await press("The transfer didn't arrive.");
    expect(reasonBox()).toBe("لم تصل الحوالة.");
    type((p) => p.maxLength === STAFF_TEXT.reason, "لم تصل الحوالة. أعد إرسالها.");
    type(password, "pw");
    await enter();
    expect(net.sent.at(-1)).toMatchObject({ url: "/api/diwan/plan-requests/1", body: { refuse: true, reason: "لم تصل الحوالة. أعد إرسالها." } });
    /* the theme's merchant uses Bastah in English */
    await press("Refuse", 1);
    await press("We found no transfer with this number.");
    expect(reasonBox()).toBe("We found no transfer with this number.");
  });
  it("every ready reason is long enough to send, in both languages", () => {
    for (const r of REFUSE_REASONS) for (const x of [r.en, r.ar]) expect(x.length).toBeGreaterThanOrEqual(STAFF_TEXT.reasonMin);
  });

  it("refusing what keeps a store open says that it closes it, and a payment of an earlier month is never this one", async () => {
    const body = () => shown();
    server.rows = [{ ...row("1"), ended: true, held: true, live: true, gives: { kind: "renew", until: "2027-01-28", starts: null } }, { ...row("2"), gives: { kind: "renew", until: "2027-01-28", starts: null } }, row("3"), { ...row("4"), ended: true, held: true, live: false, gives: { kind: "renew", until: "2027-01-28", starts: null } }];
    await start(createElement(Console));
    const refusing = async (i: number) => {
      await press("Refuse", i);
      const said = body();
      await press("Cancel");
      return said;
    };
    expect(await refusing(0)).toContain("Refusing it closes the store to customers now.");
    /* closed by its merchant already (it comes second, its plan ended too): refusing closes nothing */
    expect(await refusing(1)).toContain("The plan isn't renewed.");
    expect(await refusing(2)).toContain("The plan isn't renewed.");
    expect(await refusing(3)).toContain("The plan doesn't start.");
    net.answer = () => ({ ok: false, status: 409, data: { result: "same-payment", payments: [{ id: "55", other: false, amount: "19.990", paidOn: "2026-11-28", method: "cliq", reference: "FT1", why: "number", months: 1, plan: "growth" }] } });
    await press("Confirm", 0);
    type(password, "pw");
    await enter();
    expect(body()).toContain("already paid for an earlier month");
    expect(body()).not.toContain("It is this payment");
    await press("Another transfer, confirm");
    expect(net.sent.at(-1)!.body).toEqual({ confirm: true, until: "2027-01-28", myPassword: "pw", others: ["55"] });
  });

  it("a plan that ended while the box was open: refusing asks again, saying it closes the store", async () => {
    server.rows = [{ ...row("1"), live: true, held: false, gives: { kind: "renew", until: "2027-01-28", starts: null } }];
    await start(createElement(Console));
    net.answer = (_, __, b) => (b.held ? { ok: true, status: 200, data: { result: "ok" } } : { ok: false, status: 409, data: { result: "closes" } });
    await press("Refuse", 0);
    await press("The transfer didn't arrive.");
    type(password, "pw");
    await enter();
    expect(shown()).toContain("refusing now closes the store");
    expect(shown()).toContain("Refusing it closes the store to customers now.");
    await enter();
    expect(net.sent.at(-1)!.body).toMatchObject({ refuse: true, held: true });
    expect(dialog()).toBeUndefined();
  });

  it("asks again every minute while some wait, so the waiting time and an ended plan stay true", async () => {
    server.rows = [row("1")];
    await start(createElement(Console));
    server.rows = [{ ...row("1"), ended: true, current: { plan: "growth", paidUntil: "2026-12-28" } }];
    await settle(30_000);
    expect(shown()).not.toContain("Ended");
    await settle(31_000);
    expect(shown()).toContain("Ended");
    /* none waits: nothing more is asked */
    server.rows = [];
    await settle(60_000);
    const asked = server.asked;
    await settle(180_000);
    expect(server.asked).toBe(asked);
  });

  it("nothing typed closes at once", async () => {
    server.rows = [row("1")];
    await start(createElement(Console));
    await press("Refuse");
    await press("Cancel");
    expect(leaveAsking()).toBeFalsy();
    expect(dialog()).toBeUndefined();
  });

  const one = (o: object = {}) => ({ id: "55", other: false, amount: "19.990", paidOn: "2026-12-27", method: "cliq", reference: "", why: "amount", months: 1, plan: "growth", ...o });
  const found = (...payments: object[]) => ({ ok: false, status: 409, data: { result: "same-payment", payments: payments.length ? payments : [one()] } });
  const confirms = () => net.sent.filter((x) => x.url.includes("plan-requests")).map((x) => x.body);
  const confirmWith = async (answer: ReturnType<typeof found>) => {
    server.rows = [row("1")];
    await start(createElement(Console));
    await press("Confirm");
    type(password, "pw");
    net.answer = () => answer;
    await enter();
  };

  it("money recorded already for this store: which payment, and he says with a button that it is this one", async () => {
    await confirmWith(found());
    expect(shown()).toMatch(/same amount is already recorded for this store: .*19\.99.*\(CliQ, no number\), paid on 27 Dec/);
    net.answer = () => ({ ok: true, status: 200, data: { result: "ok" } });
    /* Enter neither records it nor closes the request */
    await enter();
    expect(confirms()).toHaveLength(1);
    expect(on("button").filter((d) => d.props.type === "submit")).toEqual([]);
    await press("It is this payment, close the request");
    expect(confirms()).toEqual([{ confirm: true, until: "2027-01-28", myPassword: "pw" }, { confirm: true, same: true, payment: "55", myPassword: "pw" }]);
    expect(dialog()).toBeUndefined();
  });

  it("or it is another payment, and is recorded: only the payments he was shown are said to be others", async () => {
    await confirmWith(found());
    /* another one was recorded meanwhile */
    net.answer = () => found(one({ id: "56", method: "cash", reference: "٧٧ ١٢" }));
    await press("Another payment, confirm");
    expect(confirms().at(-1)).toEqual({ confirm: true, until: "2027-01-28", myPassword: "pw", others: ["55"] });
    expect(shown()).toContain("(Cash, number \u206877 12\u2069)");
    await press("Another payment, confirm");
    expect(confirms().at(-1)).toEqual({ confirm: true, until: "2027-01-28", myPassword: "pw", others: ["55", "56"] });
  });

  it("said to be a payment that changed meanwhile: none of them counts as another until he is asked again", async () => {
    await confirmWith(found());
    net.answer = () => ({ ok: false, status: 409, data: { result: "no-payment" } });
    await press("It is this payment, close the request");
    await enter();
    expect(confirms().at(-1)).toEqual({ confirm: true, until: "2027-01-28", myPassword: "pw" });
  });

  it("several payments of this store: which one \"it is this payment\" is about is said", async () => {
    await confirmWith(found(one({ id: "61", why: "number", reference: "FT1", months: 0, plan: null }), one({ id: "62", reference: "FT8" })));
    expect(shown()).toMatch(/“It is this payment” is about this one only: .*number \u2068FT1\u2069.*That payment gave no plan/);
    await press("It is this payment, give the plan");
    expect(confirms().at(-1)).toMatchObject({ same: true, payment: "61", until: "2027-01-28" });
  });

  it("another store's payment can't be closed as this one", async () => {
    await confirmWith(found(one({ other: true, why: "number" })));
    expect(shown()).toContain("already recorded for another store");
    expect(shown()).not.toContain("close the request");
    await enter();
    expect(confirms()).toHaveLength(1);
    await press("Another transfer, confirm");
    expect(confirms().at(-1)).toMatchObject({ others: ["55"] });
  });

  it("a payment that gave no plan: said, and closing gives the plan as shown, asked again when the date moved", async () => {
    await confirmWith(found(one({ why: "number", months: 0, plan: null })));
    expect(shown()).toMatch(/gave no plan.*Launch is given now, paid until 28 Jan 2027/);
    expect(shown()).not.toContain("the plan stays as it is now");
    net.answer = () => ({ ok: false, status: 409, data: { result: "changed", until: "2027-01-29" } });
    await press("It is this payment, give the plan");
    expect(confirms().at(-1)).toEqual({ confirm: true, same: true, payment: "55", until: "2027-01-28", myPassword: "pw" });
    expect(shown()).toContain("29 Jan 2027");
    net.answer = () => ({ ok: true, status: 200, data: { result: "ok" } });
    await press("It is this payment, give the plan");
    expect(confirms().at(-1)).toEqual({ confirm: true, same: true, payment: "55", until: "2027-01-29", myPassword: "pw" });
    expect(dialog()).toBeUndefined();
  });

  it("another store's use of the number is said beside this store's own payment, and a payment for another plan is", async () => {
    await confirmWith(found(one({ id: "9", other: true, why: "number" }), one({ plan: "basic" })));
    expect(shown()).toMatch(/recorded for another store.*same amount is already recorded for this store/);
    expect(shown()).toContain("That payment was for Start, not Launch.");
    /* closed as it, he stays without the plan he asked for: chosen, never what Enter does */
    const before = confirms().length;
    await enter();
    expect(confirms()).toHaveLength(before);
    expect(on("button").filter((d) => d.props.type === "submit")).toEqual([]);
    await press("It is this payment, close the request");
    expect(confirms().at(-1)).toEqual({ confirm: true, same: true, payment: "55", myPassword: "pw" });
  });

  it("a theme's transfer waits in the same list, oldest first, and is answered at its own address", async () => {
    server.rows = [row("1", { suspended: true })];
    server.themes = [theme("1", { sentAt: "2026-12-28T09:00:00Z" })];
    await start(createElement(Console));
    expect(shown()).toMatch(/Theme: Lamma.*FT-T1.*Launch.*FT1/);
    await press("Confirm");
    expect(shown()).toContain("gives the store the theme");
    expect(shown()).not.toContain("starts the plan");
    type(password, "pw");
    await enter();
    expect(net.sent.at(-1)).toEqual({ url: "/api/diwan/theme-requests/1", method: "POST", body: { confirm: true, myPassword: "pw" } });
    expect(dialog()).toBeUndefined();
    await press("Refuse");
    type((p) => p.maxLength === 500, "No transfer with this number");
    type(password, "pw");
    await enter();
    expect(net.sent.at(-1)).toMatchObject({ url: "/api/diwan/theme-requests/1", body: { refuse: true, reason: "No transfer with this number" } });
  });

  it("a theme is given for a payment recorded already only when that one gave nothing yet", async () => {
    const themeWith = async (payment: object) => {
      server.themes = [theme("1")];
      await start(createElement(Console));
      await press("Confirm");
      type(password, "pw");
      net.answer = () => found(one({ why: "number", ...payment }));
      await enter();
      net.answer = () => ({ ok: true, status: 200, data: { result: "ok" } });
    };
    const answered = () => net.sent.at(-1)!.body;
    await themeWith({ months: 0, plan: null, theme: false });
    expect(on("button").map((d) => text(d.props.children))).toContain("It is this payment, give the theme");
    await press("It is this payment, give the theme");
    expect(answered()).toEqual({ confirm: true, same: true, payment: "55", myPassword: "pw" });
    /* it paid for a plan, or bought another theme: never closed as this one, and Enter answers nothing */
    for (const spent of [{ months: 1, spent: false }, { months: null, spent: false }, { months: 0, plan: null, spent: true }]) {
      await themeWith(spent);
      expect(shown()).not.toContain("It is this payment");
      const before = net.sent.length;
      await enter();
      expect(net.sent).toHaveLength(before);
      await press("Another transfer, confirm");
      expect(answered()).toEqual({ confirm: true, others: ["55"], myPassword: "pw" });
    }
  });

  it("a payment that bought a theme never closes a plan's request", async () => {
    await confirmWith(found(one({ why: "number", months: 0, plan: null, spent: true })));
    expect(shown()).not.toContain("It is this payment");
    const before = confirms().length;
    await enter();
    expect(confirms()).toHaveLength(before);
    await press("Another transfer, confirm");
    expect(confirms().at(-1)).toMatchObject({ others: ["55"] });
  });

  it.each(["plan", "theme"])("a suspended store is said to be, in its row and before its money is confirmed: a %s", async (bought) => {
    const [first, second] = [{ suspended: true, sentAt: "2026-12-28T08:00:00Z" }, { sentAt: "2026-12-28T09:00:00Z" }];
    if (bought === "plan") server.rows = [row("1", first), row("2", second)];
    else server.themes = [theme("1", first), theme("2", second)];
    await start(createElement(Console));
    const badges = () => draw().filter((d) => typeof d.type === "function" && d.props.status === "suspended").length;
    expect(badges()).toBe(1);
    await press("Confirm");
    expect(badges()).toBe(2);
    await press("Cancel");
    await press("Confirm", 1);
    expect(badges()).toBe(1);
  });

  it("the transfer's number is shown and copied with digits 0-9", async () => {
    server.rows = [row("1", { reference: "٥٥٠ ١٢" })];
    await start(createElement(Console));
    expect(shown()).toContain("550 12");
    expect(draw().find((d) => "size" in d.props && "label" in d.props)?.props.value).toBe("550 12");
    /* and in the activity log */
    const { ActivityText } = await import("./ActivityLine");
    let line = "";
    const Line = (p: Parameters<typeof ActivityText>[0]) => ((line = text(ActivityText(p))), null);
    await start(createElement(Line, { row: { id: "1", at: "2026-12-28T10:00:00Z", staffId: "1", staffName: "S", action: "shop.payment_refused", targetType: "shop", targetId: "7", reason: null, shop: { id: "7", name: "Cedar" }, detail: { plan: "growth", amount: "19.99", reference: "٥٥٠ ١٢" } } }));
    expect(line).toContain("550 12");
  });
});

describe("a payment corrected", () => {
  it("to a number or amount recorded already: which payment, and only a button says it is another, never Enter", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ payment: { id: "4", amount: "19.990", method: "cliq", paidOn: "2026-12-28", reference: "FT4", note: "", version: 3 }, history: [] })));
    Object.assign(window, { setTimeout, clearTimeout });
    const { EditPaymentDialog } = await import("./PaymentEdit");
    await start(createElement(EditPaymentDialog, { id: "4", onClose: () => {}, onSaved: () => {} }));
    const number = (p: Record<string, unknown>) => p.maxLength === STAFF_TEXT.reference;
    type(number, "FT9");
    type((p) => p.maxLength === STAFF_TEXT.reason, "Wrong number typed");
    type(password, "pw");
    const sentNow = () => net.sent.at(-1)!.body;
    net.answer = () => ({ ok: false, status: 409, data: { result: "same-payment", payments: [{ id: "9", other: true, amount: "39.990", paidOn: "2026-12-28", method: "cash", reference: "FT9", why: "number", months: 1, plan: "pro" }] } });
    await enter();
    expect(sentNow()).toMatchObject({ reference: "FT9", version: 3 });
    expect(sentNow()).not.toHaveProperty("others");
    expect(shown()).toMatch(/recorded for another store: .*39\.99.*If this is really another payment, press “Another payment, save”/);
    expect(shown()).not.toContain("Try again");
    const before = net.sent.length;
    await enter();
    expect(net.sent).toHaveLength(before);
    await press("Another payment, save");
    expect(sentNow()).toMatchObject({ reference: "FT9", others: ["9"] });
    type(number, "FT10");
    await enter();
    expect(sentNow()).not.toHaveProperty("others");
    releaseLeave();
  });
});

describe("the merchant's own pages for his transfer", () => {
  it("while it waits for staff, his plan card and Home say it is checked, and never ask him to pay again", async () => {
    const { PlanCard, PlanNotice } = await import("../PlanCard");
    const { merchantPlan } = await import("../plans");
    const { pausedCheckingEmail } = await import("@/server/emailWords");
    const used = { products: 1, pictureBytes: 0, campaignEmails: 0 };
    const now = Date.parse("2026-12-29T09:00:00Z");
    const rows = {
      closed: { plan: "growth", paidUntil: "2026-12-27" }, held: { plan: "growth", paidUntil: "2026-12-27", sentInTime: true }, ending: { plan: "growth", paidUntil: "2026-12-30" }, paid: { plan: "growth", paidUntil: "2027-01-28" },
      "free start over": { plan: null, paidUntil: null, freeUsedAt: "2026-12-20T09:00:00Z", freeUsedOf: 5 }, "choosing a plan": { plan: null, paidUntil: null, freeUsedAt: "2026-12-28T09:00:00Z", freeUsedOf: 5 }, "free start": { plan: null, paidUntil: null },
    };
    for (const [name, r] of Object.entries(rows))
      for (const lang of ["en", "ar"] as const)
        /* (kept open only while its transfer waits; `live` false: not opened yet, or closed by him) */
        for (const [checking, live] of name === "held" ? [[true, true], [true, false]] : [[true, true], [true, false], [false, true]]) {
          his.plan = merchantPlan(PLANS_DEFAULT, { since: null, live, ...r } as unknown as Parameters<typeof merchantPlan>[1], "2026-12-29", 5, used, now, checking);
          for (const page of [PlanCard, PlanNotice]) {
            await start(createElement(page as unknown as (p: { lang: "en" | "ar"; className: string }) => ReactElement, { key: `${name}${lang}${checking}${live}`, lang, className: "" }));
            const at = `${name}, ${lang}, ${page.name}, checking ${checking}, live ${live}`;
            const all = draw().filter((d) => typeof d.type !== "string" || ["h2", "p", "b"].includes(d.type)).map((d) => text(d.props.children)).join(" ");
            const buttons = draw().filter((d) => "href" in d.props && String(d.props.href).startsWith("/settings/plan")).map((d) => [d.props.href, text(d.props.children)]);
            const email = pausedCheckingEmail(lang);
            if (!checking) {
              expect(all, at).not.toContain(email.heading);
              continue;
            }
            expect(buttons[0], at).toEqual(["/settings/plan", email.button?.label]);
            expect(new Set(buttons.map((b) => b[1])).size, at).toBe(1);
            expect(all, at).toContain(email.heading);
            /* the email's own sentences; that orders are paused only where they are */
            const [got, paused] = email.text.split(lang === "ar" ? /(?<=الآن\.|وحدها\.) / : /(?<=checking it\.|themselves\.) /);
            const noNeed = email.text.split("\n")[1];
            expect(all, at).toContain(got);
            expect(all, at).toContain(noNeed);
            expect(all.includes(paused), at).toBe(name === "free start over");
            /* the owner's sentence, whole, wherever his store is open; it is closed when his plan ended and he sent it after */
            expect(/your store is closed|متجرك مغلق/.test(all), at).toBe(name === "closed");
            expect(/We received your payment and are checking it\. Your store stays open\.|وصلتنا دفعتك ونتحقق منها الآن\. يبقى متجرك مفتوحًا\./.test(all), at).toBe(live && !["closed", "free start over", "choosing a plan"].includes(name));
            /* his days to choose run on while it waits: he is told when orders pause */
            expect(/If we haven't confirmed it by Thursday 31 December|إن لم نؤكدها قبل الخميس/.test(all), at).toBe(live && name === "choosing a plan");
            if (!live) expect(all, at).not.toMatch(/stays open|يبقى متجرك مفتوح/);
            expect(all, at).not.toMatch(/Renew|Choose a plan|Upgrade|جدّد|اختر باقة|رقِّ/);
          }
        }
  });
});

describe("the merchant's payment page while his transfer waits", () => {
  it("sends another request in its place, or goes back without sending", async () => {
    const { PayPlanBody } = await import("../PayPlan");
    const { samplePay } = await import("../planPayPage");
    const request = { id: "7", plan: "growth", amount: 19.99, reference: "WRONG 1", sentAt: "2026-12-28T09:00:00.000Z", status: "waiting", reason: "", receipt: { id: "a1", name: "first.png" } };
    const info = { ...samplePay("growth", "2026-12-28", "2026-12-29"), cliq: { cliq: "TESTNAME", name: "Test Holder" }, request };
    const got: unknown[] = [];
    const none = () => {};
    await start(createElement(PayPlanBody as unknown as (p: Record<string, unknown>) => ReactElement, { lang: "en", state: { is: "ready", info }, asked: null, onPick: none, onSent: (r: unknown) => got.push(r), onStale: none, onRetry: none }));
    const number = (p: Record<string, unknown>) => p.id === "id-ref";
    const box = () => draw().find((d) => d.type === "input" && number(d.props));
    expect([shown().includes("WRONG 1"), box()]).toEqual([true, undefined]);
    await press("Send another request");
    expect(shown()).toContain("replaces the one that is waiting");
    expect(box()!.props.value).toBe("");
    /* its receipt stays, and nothing changed yet: back asks nothing */
    expect(shown()).toContain("first.png");
    await press("Back to my waiting request");
    expect([leaveAsking(), box()]).toEqual([null, undefined]);
    await press("Send another request");
    /* back: asked first when a number is typed */
    type(number, "RIGHT 1");
    await press("Back to my waiting request");
    expect(leaveAsking()).toBeTruthy();
    answerLeave(true);
    await settle();
    expect([box(), net.sent.filter((x) => x.url === "/api/plan/pay")]).toEqual([undefined, []]);
    await press("Send another request");
    type(number, "RIGHT 1");
    net.answer = () => ({ ok: true, status: 200, data: { result: "ok", request: { ...request, id: "8", reference: "RIGHT 1" } } });
    (on("form")[0].props.onSubmit as (e: object) => void)({ preventDefault: none });
    await settle();
    expect(net.sent.filter((x) => x.url === "/api/plan/pay").map((x) => x.body)).toEqual([{ plan: "growth", price: 19.99, reference: "RIGHT 1", cliq: "TESTNAME", receipt: "a1", replaces: "7" }]);
    expect(got).toMatchObject([{ id: "8", reference: "RIGHT 1" }]);
  });

  it("the receipt first: uploaded, then the number and the button; one the server let go of is asked for again", async () => {
    const { PayPlanBody } = await import("../PayPlan");
    const { samplePay } = await import("../planPayPage");
    const info = { ...samplePay("growth", "2026-12-28", "2026-12-29"), cliq: { cliq: "TESTNAME", name: "Test Holder" } };
    const none = () => {};
    await start(createElement(PayPlanBody as unknown as (p: Record<string, unknown>) => ReactElement, { lang: "en", state: { is: "ready", info }, asked: null, onPick: none, onSent: none, onStale: none, onRetry: none }));
    const number = (p: Record<string, unknown>) => p.id === "id-ref";
    const later = () => [draw().some((d) => d.type === "input" && number(d.props)), on("button").some((d) => text(d.props.children) === "I've paid"), shown().includes("5 to 60 minutes")];
    const upload = async (file: File) => {
      (draw().find((d) => d.props["data-drop"])!.props["data-drop"] as (f: File[]) => void)([file]);
      await settle();
    };
    const png = new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")], "my receipt.png", { type: "image/png" });
    const uploads = () => net.sent.filter((x) => x.url === "/api/plan/receipt").map((x) => x.body);
    expect(later()).toEqual([false, false, false]);

    /* not a file we take, never sent; then the server's own trouble: said, and still nothing to fill in */
    await upload(new File(["hello"], "note.png", { type: "image/png" }));
    expect([uploads(), later(), shown().includes("This file type isn't accepted")]).toEqual([[], [false, false, false], true]);
    net.answer = () => ({ ok: false, status: 503, data: { result: "storage-full" } });
    await upload(png);
    expect([later(), shown().includes("The receipt wasn't uploaded")]).toEqual([[false, false, false], true]);

    net.answer = (url) => (url === "/api/plan/receipt" ? { ok: true, status: 200, data: { result: "ok", receipt: { id: "b2", name: "my receipt.png" } } } : { ok: false, status: 409, data: { result: "no-receipt" } });
    await upload(png);
    expect(uploads().at(-1)).toEqual({ name: "my receipt.png", data: "QUJD" });
    expect([later(), shown().includes("my receipt.png")]).toEqual([[true, true, true], true]);

    type(number, "FT 1");
    (on("form")[0].props.onSubmit as (e: object) => void)({ preventDefault: none });
    await settle();
    expect(net.sent.at(-1)).toMatchObject({ url: "/api/plan/pay", body: { reference: "FT 1", receipt: "b2" } });
    expect([later(), shown().includes("Upload the receipt again")]).toEqual([[false, false, false], true]);
  });
});

describe("the locked CliQ card", () => {
  const legal = { owner: true, hasPassword: true };
  const entry = <T,>(value: T) => ({ value, saved: true, updatedAt: null, by: null });
  const page = () => createElement("main", null,
    createElement(PlanCliqCard, { key: "c", e: cliqEntry, legal }));
  const cliqEntry = entry({ ...PLAN_CLIQ_DEFAULT, cliq: "BASTAH", name: "Bastah" });
  /* one unlock for the sign-in, as server/staffConfirm.ts keeps it */
  let open = false;
  beforeEach(() => {
    open = false;
    /* this staff member left it open (Fold.tsx) */
    vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "diwan-settings-open" ? JSON.stringify({ "": ["plans-paid-to"] }) : null), setItem: () => {}, removeItem: () => {} });
    Object.assign(window, { location: { hash: "" } });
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

  it("locked again meanwhile (another tab): what is typed is kept, the password asked again, then it saves", async () => {
    await start(page());
    await unlock(0);
    type((p) => p.id === "plan-cliq-name", "Bastah Co");
    open = false;
    await press("Save and lock");
    /* asked again at once, and nothing said to be lost */
    expect(dialog()).toBeTruthy();
    expect(shown()).toContain("What you typed is not saved yet, but it is kept");
    dialog()!.onClose();
    draw();
    expect(shown()).toContain("What you typed is not saved yet, but it is kept");
    expect(shown()).not.toContain("Bastah Co");
    await unlock(0);
    expect(box("plan-cliq-name")).toBe("Bastah Co");
    await press("Save and lock");
    expect(net.sent.filter((x) => x.method === "PUT").at(-1)!.body).toMatchObject({ key: "plan_cliq", value: { name: "Bastah Co" } });
  });

  const KEPT = "but it is kept";
  it("replaced by the newer value, or saved as the 10 minutes ended: nothing is said to be kept", async () => {
    await start(page());
    await unlock(0);
    type((p) => p.id === "plan-cliq-name", "Mine Co");
    const usual = net.answer;
    net.answer = (url, method, body) => (method === "PUT" ? { ok: false, status: 409, data: { result: "changed", value: { cliq: "NEWER", name: "Newer Co" } } } : usual(url, method, body));
    await press("Save and lock");
    await settle(10 * 60_000);
    expect(shown()).toContain(KEPT);
    const load = draw().find((d) => typeof d.type === "function" && "onLoad" in d.props)!.props.onLoad as () => void;
    load();
    expect(shown()).not.toContain(KEPT);
    expect(shown()).toContain("Newer Co");
    /* the answer to a save comes after the lock */
    net.answer = usual;
    await unlock(0);
    type((p) => p.id === "plan-cliq-name", "Late Co");
    await settle(10 * 60_000 - 2_000);
    let come = () => {};
    late = () => new Promise<void>((r) => (come = r));
    await press("Save and lock");
    await settle(3_000);
    expect(shown()).toContain(KEPT);
    come();
    late = null;
    await settle();
    expect(shown()).toContain("Late Co");
    expect(shown()).not.toContain(KEPT);
    expect(shown()).not.toContain("Locked again");
  });

  it("the staff session ends while the card is locked: what was typed is back after the sign-in, the password never kept", async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    Object.assign(document, { querySelectorAll: () => [] });
    Object.assign(window, { location: { pathname: "/diwan/settings", search: "", href: "" }, setInterval, clearInterval, setTimeout, clearTimeout });
    const { DraftsBack } = await import("./signInAgain");
    const signedIn = (who: string, e = cliqEntry) => createElement("main", null, createElement(DraftsBack, { key: "d", page: "/diwan/settings", who }), createElement(PlanCliqCard, { key: "c", e, legal }));
    const reopen = async (x: ReactElement) => {
      await start(createElement("p"));
      await start(x);
    };
    await start(signedIn("a@b.test"));
    await unlock(0);
    type((p) => p.id === "plan-cliq-name", "Bastah Co");
    await settle(10 * 60_000);
    const usual = net.answer;
    net.answer = () => ({ ok: false, status: 401, data: null });
    await press("Unlock to edit");
    type(password, "my-secret-pw");
    await enter();
    expect(window.location.href).toContain("/diwan/login?next=");
    expect([...kept.values()].join()).toContain("Bastah Co");
    expect([...kept.values()].join()).not.toContain("my-secret-pw");
    net.answer = usual;
    const saved = new Map(kept);
    /* the same staff member: locked with it, then back in its box, against the value it started from */
    await reopen(signedIn("a@b.test"));
    expect(shown()).toContain(KEPT);
    expect([...kept.keys()]).toEqual([]);
    await unlock(0);
    expect(box("plan-cliq-name")).toBe("Bastah Co");
    await press("Save and lock");
    expect(net.sent.filter((x) => x.method === "PUT").at(-1)!.body).toMatchObject({ value: { cliq: "BASTAH", name: "Bastah Co" }, was: { name: "Bastah" } });
    /* saved by another meanwhile: said, never written over */
    saved.forEach((v, k) => kept.set(k, v));
    await reopen(signedIn("a@b.test", entry({ cliq: "NEWER", name: "Newer Co" })));
    expect(shown()).toContain(KEPT);
    expect(draw().some((d) => typeof d.type === "function" && "onLoad" in d.props)).toBe(true);
    /* somebody else signed in on this tab: not theirs */
    saved.forEach((v, k) => kept.set(k, v));
    await reopen(signedIn("c@d.test"));
    expect(shown()).not.toContain(KEPT);
    expect([...kept.keys()]).toEqual([]);
    releaseLeave();
  });

  it("the 10 minutes end: what is typed is kept, and only then said to be", async () => {
    await start(page());
    await unlock(0);
    type((p) => p.id === "plan-cliq-name", "Bastah Co");
    await settle(10 * 60_000);
    expect(box("plan-cliq-name")).toBeUndefined();
    expect(shown()).toContain("but it is kept");
    await unlock(0);
    expect(box("plan-cliq-name")).toBe("Bastah Co");
    await press("Lock without saving");
    await unlock(0);
    expect(box("plan-cliq-name")).toBe("Bastah");
    await settle(10 * 60_000);
    expect(shown()).toContain("Locked again: an unlock lasts 10 minutes");
    expect(shown()).not.toContain("but it is kept");
  });
});
