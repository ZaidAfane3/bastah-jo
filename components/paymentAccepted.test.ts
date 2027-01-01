/* When a confirmed CliQ payment is told (PaymentAccepted.tsx waitForAccepted): once, kept on the server as it shows, on the
   page he has open when the bell brings it, one pop-up at a time, and never on something he started. */
import { beforeEach, expect, it, vi } from "vitest";
import type { AcceptedPayment } from "./paidToBastah";

type Call = [method: string, body?: unknown];
const now = vi.hoisted(() => ({ who: "m@x.com", server: true, demo: false, heard: false, guide: false, busy: false, waits: new Set<() => void>(), bell: new Set<() => void>(), notices: [] as { id: string; kind: string }[], tab: new Map<string, string>(), slot: { open: false, doc: false }, queue: [] as unknown[], calls: [] as unknown[], down: false }));
const on = (f: () => void) => (now.waits.add(f), () => void now.waits.delete(f));
vi.mock("./pageStorage", () => ({ pageTab: { getItem: (k: string) => now.tab.get(k) ?? null } }));
vi.mock("./accounts", () => ({ TWO_STEP_ASK: "two" }));
vi.mock("./demoSandbox", () => ({ demoActive: () => now.demo, signedInAs: () => now.who }));
vi.mock("./merchantApi", () => ({
  onServer: () => now.server,
  merchantCall: async (_: string, method: string, body?: { id: string }) => {
    now.calls.push([method, ...(body ? [body] : [])]);
    if (now.down) return null;
    if (method === "POST") now.queue = (now.queue as AcceptedPayment[]).filter((a) => a.id !== body?.id);
    return { status: 200, data: { accepted: now.queue[0] ?? null } };
  },
}));
vi.mock("./diwan/nav", () => ({ isStaffPage: (p: string) => p.startsWith("/diwan") }));
vi.mock("./HeardAbout", () => ({ heardAboutPending: () => now.heard, onHeardAboutChange: on }));
vi.mock("./welcomeGuideState", () => ({ guideOn: () => now.guide }));
vi.mock("./notifications", () => ({ getNotifications: () => now.notices, onNotificationsChange: (f: () => void) => (now.bell.add(f), () => void now.bell.delete(f)) }));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./DashModal", () => ({ DashModal: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));
vi.mock("./popupSlot", () => ({
  popupSlot: now.slot, onPopupSlot: on, popupSlotChanged: () => {},
  onPages: (p: string, all: string[]) => all.some((x) => p === x || p.startsWith(`${x}/`)),
  watchStarted: () => ({ busy: () => now.busy, stop: () => {} }),
}));
vi.mock("./jordanTime", async (real) => ({ ...(await real<object>()), storeToday: () => "2026-12-30" }));
vi.stubGlobal("window", { location: { search: "" } });
const { waitForAccepted } = await import("./PaymentAccepted");

const paid = (id: string) => ({ kind: "plan", id, until: "2027-01-29", payment: {} }) as AcceptedPayment;
const tick = () => new Promise((r) => setTimeout(r));
const posts = () => (now.calls as Call[]).filter((c) => c[0] === "POST").map((c) => (c[1] as { id: string }).id);
const gets = () => (now.calls as Call[]).filter((c) => c[0] === "GET").length;
async function open(path = "/dashboard", during: () => void | Promise<void> = () => {}) {
  const said: string[] = [];
  const stop = waitForAccepted(path, (a) => {
    expect(now.slot.open).toBe(true);
    said.push(a.id);
  });
  await tick();
  await during();
  await tick();
  stop();
  now.slot.open = false;
  return said;
}
const change = () => [...now.waits].forEach((f) => f());
const ring = (id: string, kind = "paymentReceived") => {
  now.notices = [{ id, kind }, ...now.notices];
  [...now.bell].forEach((f) => f());
};

let k = 0;
beforeEach(() => {
  /* another account: nothing is known of it yet */
  Object.assign(now, { who: `m${++k}@x.com`, server: true, demo: false, heard: false, guide: false, busy: false, down: false, notices: [], queue: [], calls: [] });
  Object.assign(now.slot, { open: false, doc: false });
  now.tab.clear();
});

it("once, and the server is told as it shows; the next one waits for the next page", async () => {
  now.queue = [paid("1"), paid("2")];
  expect(await open()).toEqual(["1"]);
  expect(posts()).toEqual(["1"]);
  expect(await open("/orders")).toEqual(["2"]);
  expect(await open()).toEqual([]);
  expect(posts()).toEqual(["1", "2"]);
});

it("never again in this tab even if the server did not get it", async () => {
  now.queue = [paid("1")];
  expect(await open("/dashboard", () => void (now.queue = [paid("1")]))).toEqual(["1"]);
  expect(await open("/orders")).toEqual([]);
  expect(await open("/products")).toEqual([]);
  expect(posts()).toEqual(["1"]);
});

it("asks once, not on every page; again when the bell brings a confirmed payment, on the page he has open", async () => {
  expect(await open()).toEqual([]);
  expect(await open("/orders")).toEqual([]);
  expect(gets()).toBe(1);
  expect(
    await open("/orders", async () => {
      ring("n1", "newOrder");
      expect(gets()).toBe(1);
      now.queue = [paid("7")];
      ring("n2");
      await tick();
      [...now.bell].forEach((f) => f());
    }),
  ).toEqual(["7"]);
  expect(gets()).toBe(2);
  /* photo credits too */
  now.queue = [];
  await open("/orders");
  const before = gets();
  expect(await open("/orders", () => ((now.queue = [paid("8")]), ring("n3", "creditsAdded")))).toEqual(["8"]);
  expect(gets()).toBe(before + 1);
});

it("not answered: asked again on the next page", async () => {
  now.queue = [paid("1")];
  now.down = true;
  expect(await open()).toEqual([]);
  now.down = false;
  expect(await open("/orders")).toEqual(["1"]);
});

it("after the pop-ups that go first, and never on something he started: then on the next page", async () => {
  now.queue = [paid("1")];
  now.slot.open = true;
  now.heard = true;
  expect(
    await open("/dashboard", () => {
      change();
      now.slot.open = false;
      change();
      expect(posts()).toEqual([]);
      now.heard = false;
      now.guide = true;
      change();
    }),
  ).toEqual([]);
  now.guide = false;
  now.busy = true;
  expect(await open("/orders")).toEqual([]);
  now.busy = false;
  now.tab.set("two", "1");
  expect(await open("/orders")).toEqual([]);
  now.tab.clear();
  expect(posts()).toEqual([]);
  expect(await open("/products")).toEqual(["1"]);
});

it("never in the tour, signed out, in the designer or on staff pages", async () => {
  now.queue = [paid("1")];
  for (const path of ["/design", "/demo", "/diwan/payments"]) expect(await open(path)).toEqual([]);
  now.demo = true;
  expect(await open()).toEqual([]);
  Object.assign(now, { demo: false, server: false });
  expect(await open()).toEqual([]);
  expect(now.calls).toEqual([]);
});

it("a plan that has ended since is not told as confirmed: only marked, and the next one is told", async () => {
  now.queue = [{ ...paid("1"), until: "2026-12-29" }, paid("2")];
  expect(await open()).toEqual([]);
  expect(posts()).toEqual(["1"]);
  expect(await open("/orders")).toEqual(["2"]);
});

it("told on its last day, and a refused one as the bell brings it", async () => {
  now.queue = [{ ...paid("1"), until: "2026-12-30" }];
  expect(await open()).toEqual(["1"]);
  for (const kind of ["planPaymentRefused", "themePaymentRefused", "creditsRefused"])
    expect(await open("/orders", () => {
      now.queue = [{ ...paid(kind), until: null }];
      ring(kind, kind);
    })).toEqual([kind]);
});
