/* How fast the orders' emails go: quicker only while Resend says there is room, today's shared pace on any doubt */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const slow = vi.hoisted(() => ({ turns: 0 }));
vi.mock("./resendPace", () => ({ PACE_MS: 1_200, resendTurn: async () => void slow.turns++ }));
const { giveWay, orderHeard, orderTurn, QUICK_MS } = await import("./orderPace");

const said = (limit?: string, remaining?: string, reset?: string) => {
  const h = new Headers();
  if (limit !== undefined) h.set("ratelimit-limit", limit);
  if (remaining !== undefined) h.set("ratelimit-remaining", remaining);
  if (reset !== undefined) h.set("ratelimit-reset", reset);
  return h;
};
/* how long the next turn takes, and whether it was the shared clock's */
const turn = async () => {
  const [at, before] = [Date.now(), slow.turns];
  const p = orderTurn();
  await vi.advanceTimersByTimeAsync(5_000);
  await p;
  vi.setSystemTime(at);
  return slow.turns > before ? "shared" : "quick";
};

describe("the orders' emails' pace", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 100_000);
    Object.assign((globalThis as { dukkanOrderPace?: object }).dukkanOrderPace ?? {}, { next: 0, quickUntil: 0, calmAt: 0 });
  });
  afterEach(() => void vi.useRealTimers());

  it("starts on the shared clock, and goes quicker once Resend says there is room", async () => {
    expect(await turn()).toBe("shared");
    orderHeard(said("10", "9", "1"));
    expect(await turn()).toBe("quick");
  });

  it("no more than one every QUICK_MS, for all the lines together: two a second", async () => {
    orderHeard(said("10", "9", "1"));
    const start = Date.now();
    const at: number[] = [];
    const all = Promise.all(Array.from({ length: 12 }, () => orderTurn().then(() => void at.push(Date.now() - start))));
    await vi.advanceTimersByTimeAsync(6_000);
    await all;
    expect(at).toEqual(Array.from({ length: 12 }, (_, i) => i * QUICK_MS));
    expect(1_000 / QUICK_MS).toBe(2);
  });

  it("little left in this second: the next one waits a whole second, so sign-in codes have it", async () => {
    orderHeard(said("10", "3", "1"));
    const start = Date.now();
    let at = 0;
    const p = orderTurn().then(() => void (at = Date.now() - start));
    await vi.advanceTimersByTimeAsync(5_000);
    await p;
    expect(at).toBe(1_000);
  });

  it.each<[string, Headers | null]>([
    ["no headers", said()], ["no limit", said(undefined, "9", "1")], ["nothing on what is left", said("10", undefined, "1")], ["nothing on the reset", said("10", "9")],
    ["a smaller limit", said("5", "5", "1")], ["a limit by the day", said("1000", "900", "3600")], ["not a number", said("10;w=1", "9", "1")], ["a negative one", said("10", "-1", "1")],
    ["empty", said("", "", "")], ["refused, or no answer", null],
  ])("%s: the shared clock again", async (_name, h) => {
    orderHeard(said("10", "9", "1"));
    orderHeard(h);
    expect(await turn()).toBe("shared");
  });

  it("gives way to emails that wait for no turn: the shared clock until two seconds after the last one", async () => {
    orderHeard(said("10", "9", "1"));
    giveWay();
    expect(await turn()).toBe("shared");
    vi.setSystemTime(Date.now() + 1_999);
    expect(await turn()).toBe("shared");
    vi.setSystemTime(Date.now() + 1);
    expect(await turn()).toBe("quick");
  });

  it("nothing heard for five seconds: the shared clock again", async () => {
    orderHeard(said("10", "9", "1"));
    vi.setSystemTime(Date.now() + 5_000);
    expect(await turn()).toBe("shared");
  });
});
