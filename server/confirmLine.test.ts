/* New orders of one store confirmed at the same moment (server/confirmLine.ts): every one gets its own answer, whatever
   happens to the others. */
import { describe, expect, it, vi } from "vitest";
import { CONFIRM_AT_ONCE, confirmInLine, LINE_WAIT_MS } from "./confirmLine";

const all = async (ids: string[]) => new Map(ids.map((id) => [id, `together ${id}`]));
const wait = () => new Promise((r) => setTimeout(r, 1));
const alone = (id: string) => async () => (await wait(), `alone ${id}`);

describe("orders confirmed at the same moment", () => {
  it("does the first at once, alone, and the ones that came meanwhile together", async () => {
    const together = vi.fn(all);
    const got = await Promise.all(["1", "2", "3"].map((id) => confirmInLine("a", id, alone(id), together)));
    expect(got).toEqual(["alone 1", "together 2", "together 3"]);
    expect(together.mock.calls).toEqual([[["2", "3"]]]);
  });

  it("one that comes by itself is never done with others, and stores never wait for each other", async () => {
    const together = vi.fn(all);
    expect(await confirmInLine("b", "1", alone("1"), together)).toBe("alone 1");
    await wait();
    expect(await confirmInLine("b", "2", alone("2"), together)).toBe("alone 2");
    let end = () => {};
    const stuck = confirmInLine("c", "1", () => new Promise<string>((r) => (end = () => r("late"))), together);
    expect(await confirmInLine("d", "1", alone("1"), together)).toBe("alone 1");
    end();
    expect(await stuck).toBe("late");
    expect(together).not.toHaveBeenCalled();
  });

  it("does each alone when together fails, and the ones together did not answer", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const fails = async () => Promise.reject(new Error("no"));
    expect(await Promise.all(["1", "2", "3"].map((id) => confirmInLine("e", id, alone(id), fails)))).toEqual(["alone 1", "alone 2", "alone 3"]);
    expect(said).toHaveBeenCalledTimes(1);
    said.mockRestore();
    const some = async () => new Map([["2", "together 2"]]);
    expect(await Promise.all(["1", "2", "3"].map((id) => confirmInLine("f", id, alone(id), some)))).toEqual(["alone 1", "together 2", "alone 3"]);
  });

  it("asks again for the second of two requests for one order", async () => {
    expect(await Promise.all(["1", "2", "2"].map((id) => confirmInLine("g", id, alone(id), all)))).toEqual(["alone 1", "together 2", "alone 2"]);
  });

  it("gives an error to the one it belongs to, and goes on", async () => {
    const bad = async () => (await wait(), Promise.reject(new Error("mine")));
    const none = async () => new Map<string, string>();
    const got = await Promise.allSettled([confirmInLine("h", "1", bad, none), confirmInLine("h", "2", bad, none), confirmInLine("h", "3", alone("3"), none)]);
    expect(got.map((r) => r.status)).toEqual(["rejected", "rejected", "fulfilled"]);
    await wait();
    expect(await confirmInLine("h", "4", alone("4"), none)).toBe("alone 4");
  });

  it("takes only so many at once", async () => {
    const together = vi.fn(all);
    await Promise.all(Array.from({ length: 2 * CONFIRM_AT_ONCE + 2 }, (_, i) => confirmInLine("i", String(i), alone(String(i)), together)));
    expect(together.mock.calls.map(([ids]) => ids.length)).toEqual([CONFIRM_AT_ONCE, CONFIRM_AT_ONCE]);
  });

  it("goes on without one that is never answered, first or after a group, and gives up one that waited too long", async () => {
    vi.useFakeTimers();
    try {
      const never = () => new Promise<string>(() => {});
      const now = (id: string) => async () => `alone ${id}`;
      const tooLong = "waited too long for this store's other orders";
      /* the first is never answered: the ones that came later go together once it had its time */
      void confirmInLine("j", "1", never, all);
      await vi.advanceTimersByTimeAsync(LINE_WAIT_MS / 2);
      const later = ["2", "3"].map((id) => confirmInLine("j", id, now(id), all));
      await vi.advanceTimersByTimeAsync(LINE_WAIT_MS / 2);
      expect(await Promise.all(later)).toEqual(["together 2", "together 3"]);
      await vi.advanceTimersByTimeAsync(1);
      expect(await confirmInLine("j", "4", now("4"), all)).toBe("alone 4");

      /* one done alone after its group is never answered: the others of the group are, and the line goes on */
      const none = async () => new Map<string, string>();
      void confirmInLine("k", "1", now("1"), none);
      void confirmInLine("k", "2", never, none);
      expect(await confirmInLine("k", "3", now("3"), none)).toBe("alone 3");
      await vi.advanceTimersByTimeAsync(LINE_WAIT_MS / 2);
      const behind = confirmInLine("k", "4", now("4"), none);
      await vi.advanceTimersByTimeAsync(LINE_WAIT_MS / 2);
      expect(await behind).toBe("alone 4");

      /* a group that takes long: one that waited all that time gives up, and is not done later either */
      let end = () => {};
      const slow = (ids: string[]) => new Promise<Map<string, string>>((r) => (end = () => r(new Map(ids.map((id) => [id, "late"])))));
      const start = ["1", "2", "3"].map((id) => confirmInLine("l", id, now(id), slow));
      await vi.advanceTimersByTimeAsync(1);
      const five = vi.fn(now("5"));
      const gaveUp = confirmInLine("l", "5", five, slow).catch((e: Error) => e.message);
      await vi.advanceTimersByTimeAsync(LINE_WAIT_MS);
      expect(await gaveUp).toBe(tooLong);
      end();
      expect(await Promise.all(start)).toEqual(["alone 1", "late", "late"]);
      await vi.advanceTimersByTimeAsync(LINE_WAIT_MS);
      expect(five).not.toHaveBeenCalled();
      expect(await confirmInLine("l", "6", now("6"), none)).toBe("alone 6");
    } finally {
      vi.useRealTimers();
    }
  });
});
