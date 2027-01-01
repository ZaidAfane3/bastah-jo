/* The drawn share cards kept in memory (server/shareCards.ts): one drawing for many asking, never more than the memory
   they may take, and nothing kept that was not drawn whole */
import { beforeEach, describe, expect, it, vi } from "vitest";

let shareCard: typeof import("./shareCards").shareCard;
beforeEach(async () => {
  vi.resetModules();
  ({ shareCard } = await import("./shareCards"));
});

const MB = 1_000_000;
const png = (size = 10, fill = 1) => Buffer.alloc(size, fill);
const drawer = (size?: number, whole = true) => vi.fn(async () => ({ png: png(size), whole }));

describe("the kept share cards", () => {
  it("one drawing for the same facts, however many ask at once or later; other facts, another drawing", async () => {
    const draw = drawer();
    const all = await Promise.all(Array.from({ length: 50 }, () => shareCard({ name: "A", price: 5 }, draw)));
    await shareCard({ name: "A", price: 5 }, draw);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(new Set(all.map((x) => x.png)).size).toBe(1);
    const other = drawer();
    await shareCard({ name: "A", price: 6 }, other);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it("never holds more than 32 MB, and lets the one asked for longest ago go first", async () => {
    const draws = Array.from({ length: 4 }, () => drawer(10 * MB));
    for (const n of [0, 1, 2]) await shareCard({ n }, draws[n]);
    await shareCard({ n: 0 }, draws[0]);
    await shareCard({ n: 3 }, draws[3]);
    /* 0 was asked for again, so 1 went */
    for (const n of [0, 2, 3]) await shareCard({ n }, draws[n]);
    expect(draws.map((d) => d.mock.calls.length)).toEqual([1, 1, 1, 1]);
    await shareCard({ n: 1 }, draws[1]);
    expect(draws[1]).toHaveBeenCalledTimes(2);
  });

  it("a card bigger than all the room is sent, not kept, and pushes nothing out", async () => {
    const small = drawer();
    const huge = drawer(33 * MB);
    await shareCard({ n: "small" }, small);
    expect((await shareCard({ n: "huge" }, huge)).png.length).toBe(33 * MB);
    await shareCard({ n: "huge" }, huge);
    await shareCard({ n: "small" }, small);
    expect([huge.mock.calls.length, small.mock.calls.length]).toEqual([2, 1]);
  });

  it("a card without one of its pictures, or a drawing that failed, is not kept", async () => {
    const part = drawer(10, false);
    expect((await shareCard({ n: 1 }, part)).whole).toBe(false);
    await shareCard({ n: 1 }, part);
    expect(part).toHaveBeenCalledTimes(2);
    await expect(shareCard({ n: 2 }, () => Promise.reject(new Error("no font")))).rejects.toThrow("no font");
    const good = drawer();
    expect((await shareCard({ n: 2 }, good)).whole).toBe(true);
    expect(good).toHaveBeenCalledTimes(1);
  });

  it("many different cards at once: two are drawn at a time and all come out, one failing among them", async () => {
    let now = 0;
    let most = 0;
    const got = await Promise.allSettled(
      Array.from({ length: 30 }, (_, n) =>
        shareCard({ n }, async () => {
          most = Math.max(most, ++now);
          await new Promise((r) => setTimeout(r, 1));
          now--;
          if (n === 7) throw new Error("broken");
          return { png: png(10, n), whole: true };
        }),
      ),
    );
    expect(most).toBe(2);
    expect(got.filter((x) => x.status === "rejected")).toHaveLength(1);
    got.forEach((x, n) => x.status === "fulfilled" && expect(x.value.png[0]).toBe(n));
  });

  it("a drawing that never ends gives its place back: its askers get an error, others are drawn, and it is tried again", async () => {
    vi.useFakeTimers();
    try {
      const late: ((card: { png: Buffer; whole: boolean }) => void)[] = [];
      const stuck = () => new Promise<{ png: Buffer; whole: boolean }>((done) => late.push(done));
      const lost = [1, 2].map((n) => shareCard({ n }, stuck).then(() => "drawn", () => "failed"));
      const other = shareCard({ n: "other" }, drawer());
      await vi.advanceTimersByTimeAsync(8000);
      expect(await Promise.all(lost)).toEqual(["failed", "failed"]);
      expect((await other).whole).toBe(true);
      /* asked again: a new drawing, not the stuck one */
      const again = drawer(10);
      await shareCard({ n: 1 }, again);
      expect(again).toHaveBeenCalledTimes(1);

      /* the stuck ones end at last while two others are drawn: no third place appears */
      let now = 0;
      const ends: (() => void)[] = [];
      const slow = () => new Promise<{ png: Buffer; whole: boolean }>((done) => (now++, ends.push(() => (now--, done({ png: png(), whole: true })))));
      const all = [10, 11, 12, 13].map((n) => shareCard({ n }, slow));
      late.forEach((done) => done({ png: png(10, 9), whole: true }));
      await vi.advanceTimersByTimeAsync(0);
      expect(now).toBe(2);
      while (ends.length) {
        ends.shift()?.();
        await vi.advanceTimersByTimeAsync(0);
        expect(now).toBeLessThanOrEqual(2);
      }
      await Promise.all(all);
      /* and what they ended with was thrown away */
      expect((await shareCard({ n: 1 }, again)).png[0]).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
