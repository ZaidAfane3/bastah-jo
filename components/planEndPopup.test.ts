/* When his plan's end is said (PlanEndPopup.tsx waitToTell): at every sign-in and once a day, in its last days and once it
   ended; after the pop-ups that go first, one at a time, and never on something he started. */
import { beforeEach, expect, it, vi } from "vitest";
import { merchantPlan, PLANS_DEFAULT, type MerchantPlan } from "./plans";

const now = vi.hoisted(() => ({ server: true, demo: false, today: "2026-12-29", heard: false, guide: false, busy: false, plan: null as unknown, waits: new Set<() => void>(), local: new Map<string, string>(), tab: new Map<string, string>(), slot: { open: false, doc: false } }));
const area = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
const on = (f: () => void) => (now.waits.add(f), () => void now.waits.delete(f));
vi.mock("./pageStorage", () => ({ pageLocal: area(now.local), pageTab: area(now.tab) }));
vi.mock("./accounts", () => ({ PLAN_ASK: "ask", TWO_STEP_ASK: "two" }));
vi.mock("./demoSandbox", () => ({ demoActive: () => now.demo, signedInAs: () => "m@x.com" }));
vi.mock("./merchantApi", () => ({ onServer: () => now.server }));
vi.mock("./diwan/nav", () => ({ isStaffPage: (p: string) => p.startsWith("/diwan") }));
vi.mock("./HeardAbout", () => ({ heardAboutPending: () => now.heard, onHeardAboutChange: on }));
vi.mock("./welcomeGuideState", () => ({ guideOn: () => now.guide }));
vi.mock("./planClient", () => ({ planLately: async () => now.plan }));
vi.mock("./PlanCard", () => ({ renewText: () => null }));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("./DashModal", () => ({ DashModal: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));
vi.mock("./jordanTime", async (real) => ({ ...(await real<object>()), storeToday: () => now.today }));
vi.mock("./MerchantPopup", () => ({
  popupSlot: now.slot, onPopupSlot: on, popupSlotChanged: () => {},
  onPages: (p: string, all: string[]) => all.some((x) => p === x || p.startsWith(`${x}/`)),
  watchStarted: () => ({ busy: () => now.busy, stop: () => {} }),
}));
vi.stubGlobal("window", { location: { search: "" } });
const { waitToTell } = await import("./PlanEndPopup");

/* `sent`: the day he sent the transfer that waits */
const planOf = (paidUntil: string | null, sent: string | null = null, plan: "growth" | null = "growth"): MerchantPlan =>
  merchantPlan(PLANS_DEFAULT, { plan, since: null, paidUntil, sentInTime: !!sent && !!paidUntil && sent <= paidUntil }, now.today, 0, { products: 1, pictureBytes: 0, campaignEmails: 0 }, undefined, sent !== null);
/* a page opened; what it says, and the pop-up closed again */
async function open(path = "/dashboard", during = () => {}) {
  const said: string[] = [];
  const stop = waitToTell(path, (p) => said.push(`${p.renewal?.state} ${p.renewal?.left}`));
  await new Promise((r) => setTimeout(r));
  during();
  stop();
  const held = now.slot.open;
  now.slot.open = false;
  return held ? said : said.length ? ["said without the place"] : [];
}
const change = () => [...now.waits].forEach((f) => f());
const signIn = () => now.tab.set("ask", "1");

beforeEach(() => {
  Object.assign(now, { server: true, demo: false, today: "2026-12-29", heard: false, guide: false, busy: false, plan: planOf("2026-12-31") });
  Object.assign(now.slot, { open: false, doc: false });
  now.local.clear();
  now.tab.clear();
  now.waits.clear();
});

it("once a day while he stays signed in, and again at every sign-in", async () => {
  expect(await open()).toEqual(["ending 2"]);
  expect(await open("/orders")).toEqual([]);
  for (let i = 0; i < 3; i++) {
    signIn();
    expect(await open()).toEqual(["ending 2"]);
    expect(await open("/orders")).toEqual([]);
  }
  now.today = "2026-12-31";
  now.plan = planOf("2026-12-31");
  expect(await open()).toEqual(["ending 0"]);
  now.today = "2027-01-01";
  now.plan = planOf("2026-12-31");
  expect(await open()).toEqual(["closed -1"]);
  expect(await open()).toEqual([]);
});

it("nothing before the last 3 days, on the free start, with no date, in the tour, or signed out", async () => {
  for (const p of [planOf("2027-01-02"), planOf(null), planOf("2026-12-30", null, null), null]) {
    now.local.clear();
    signIn();
    now.plan = p;
    expect(await open()).toEqual([]);
  }
  now.plan = planOf("2026-12-31");
  now.local.clear();
  for (const at of [{ demo: true }, { demo: false, server: false }]) {
    Object.assign(now, at);
    expect(await open()).toEqual([]);
  }
  now.server = true;
  for (const path of ["/design", "/settings/plan", "/diwan/shops"]) expect(await open(path)).toEqual([]);
  expect(await open()).toEqual(["ending 2"]);
});

it("not while a transfer is being checked; refused, he is told on the next page", async () => {
  signIn();
  for (const p of [planOf("2026-12-30", "2026-12-29"), planOf("2026-12-20", "2026-12-19"), planOf("2026-12-20", "2026-12-28")]) {
    now.plan = p;
    expect(await open()).toEqual([]);
  }
  now.plan = planOf("2026-12-20");
  expect(await open()).toEqual(["closed -9"]);
});

it("after the pop-ups that go first, never with one, and never on something he started", async () => {
  signIn();
  now.heard = true;
  now.tab.set("two", "1");
  now.slot.open = true;
  expect(
    await open("/dashboard", () => {
      now.heard = false;
      change();
      now.tab.delete("two");
      change();
      expect(now.tab.has("ask")).toBe(true);
      now.slot.open = false;
      change();
    }),
  ).toEqual(["ending 2"]);
  signIn();
  now.busy = true;
  expect(await open()).toEqual([]);
  now.busy = false;
  now.guide = true;
  expect(await open()).toEqual([]);
  now.guide = false;
  expect(await open("/orders")).toEqual(["ending 2"]);
});
