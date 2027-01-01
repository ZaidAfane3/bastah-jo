/* Bastah's pop-up on a merchant page (MerchantPopup.tsx): its card's code comes only when there is one to show, and it
   takes the place and counts as seen only once the card can be drawn. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const now = vi.hoisted(() => ({ popup: null as unknown, code: "here" as "here" | "gone" | "slow", asked: 0, arrive: () => {}, busy: false, state: [] as unknown[], ends: [] as (() => void)[], calls: [] as string[] }));
/* the component by hand: what it sets, and its effect */
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useState: (first: unknown) => {
    const at = now.state.push(first) - 1;
    return [first, (to: unknown) => void (now.state[at] = typeof to === "function" ? to(now.state[at]) : to)];
  },
  useRef: (current: unknown) => ({ current }),
  useEffect: (run: () => () => void) => void now.ends.push(run()),
}));
vi.mock("./diwan/nav", () => ({ isStaffPage: () => false }));
vi.mock("./notifications", () => ({ serverMode: () => true }));
vi.mock("./merchantApi", () => ({ merchantCall: async (url: string, _m: string, b: { action: string }) => void now.calls.push(`${b.action} ${url}`) }));
vi.mock("./lateCode", () => ({
  lateCode: async () => {
    now.asked++;
    if (now.code === "slow") await new Promise<void>((r) => (now.arrive = r));
    return now.code === "gone" ? null : { MerchantPopupCard: "the card" };
  },
}));
vi.mock("./popupSlot", async (real) => ({ ...(await real<object>()), watchStarted: () => ({ busy: () => now.busy, stop: () => {} }) }));
vi.stubGlobal("window", { location: { pathname: "/orders", search: "" }, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) });
vi.stubGlobal("fetch", async (url: string) => (now.calls.push(`GET ${url}`), new Response(JSON.stringify({ popup: now.popup }))));
const { MerchantPopup } = await import("./MerchantPopup");
const { popupSlot, popupSlotChanged } = await import("./popupSlot");

const POPUP = { id: "7", template: "card", slots: {}, placement: "any" };
const SEEN = "seen /api/popups/7";
const ASKS = "GET /api/popups?at=any";
/** A page opened, 1.2 s later */
async function open() {
  leave();
  MerchantPopup();
  await vi.advanceTimersByTimeAsync(1200);
}
const leave = () => now.ends.splice(0).forEach((end) => end());
/* the pop-up and its card, as set */
const shows = () => now.state.splice(0).filter(Boolean);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(now, { popup: POPUP, code: "here", asked: 0, busy: false });
  Object.assign(popupSlot, { open: false, doc: false });
  now.state.length = now.calls.length = 0;
});
afterEach(() => {
  leave();
  vi.useRealTimers();
});

it("asks for no code when no pop-up waits", async () => {
  now.popup = null;
  await open();
  expect([now.calls, now.asked, shows()]).toEqual([[ASKS], 0, []]);
});

it("shows with its card, told seen once", async () => {
  await open();
  expect([now.calls, popupSlot.open, shows()]).toEqual([[ASKS, SEEN], true, [POPUP, "the card"]]);
});

it("does not take the place, nor count as seen, before its card is here", async () => {
  now.code = "slow";
  await open();
  await vi.advanceTimersByTimeAsync(20_000);
  expect([now.calls, popupSlot.open, now.state.filter(Boolean)]).toEqual([[ASKS], false, []]);
  now.arrive();
  await vi.advanceTimersByTimeAsync(0);
  expect([now.calls, popupSlot.open, shows()]).toEqual([[ASKS, SEEN], true, [POPUP, "the card"]]);
});

it("its card did not come: nothing is said, and it shows on a later page", async () => {
  now.code = "gone";
  await open();
  await vi.advanceTimersByTimeAsync(20_000);
  expect([now.calls, popupSlot.open, shows()]).toEqual([[ASKS], false, []]);
  now.code = "here";
  await open();
  expect([now.calls, shows()]).toEqual([[ASKS, ASKS, SEEN], [POPUP, "the card"]]);
});

it("he left, or started something, while its card was coming: not here, and not seen", async () => {
  for (const meanwhile of [leave, () => void (now.busy = true)]) {
    now.code = "slow";
    await open();
    meanwhile();
    now.arrive();
    await vi.advanceTimersByTimeAsync(20_000);
    expect([now.calls.splice(0), popupSlot.open, shows()]).toEqual([[ASKS], false, []]);
  }
});

it("waits for the rejected document: until it is closed, or 4 seconds for a slow answer", async () => {
  popupSlot.doc = true;
  await open();
  await vi.advanceTimersByTimeAsync(3900);
  expect(now.calls).toEqual([ASKS]);
  await vi.advanceTimersByTimeAsync(200);
  expect(now.calls).toEqual([ASKS, SEEN]);
  leave();
  now.calls.length = 0;
  Object.assign(popupSlot, { open: true, doc: true });
  await open();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(now.calls).toEqual([ASKS]);
  Object.assign(popupSlot, { open: false, doc: false });
  popupSlotChanged();
  expect(now.calls).toEqual([ASKS, SEEN]);
});
