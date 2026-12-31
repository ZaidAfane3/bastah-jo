import { beforeEach, describe, expect, it, vi } from "vitest";

const { after } = vi.hoisted(() => ({ after: vi.fn() }));
vi.mock("next/server", () => ({ after }));
import { untilDone } from "./untilDone";

beforeEach(() => {
  after.mockReset();
});

describe("untilDone", () => {
  it("gives the whole work to Next, which waits for it when the server stops", async () => {
    let finish = () => {};
    untilDone(new Promise<void>((r) => (finish = r)));
    let done = false;
    const waited = (after.mock.calls[0][0] as Promise<void>).then(() => (done = true));
    await new Promise((r) => setTimeout(r, 5));
    expect(done).toBe(false);
    finish();
    await waited;
    expect(done).toBe(true);
  });

  it("work that fails is over too", async () => {
    untilDone(Promise.reject(new Error("no")));
    await expect(after.mock.calls[0][0]).resolves.toBeUndefined();
  });

  it("outside a request (a sweep) it goes on as it always did", () => {
    after.mockImplementation(() => {
      throw new Error("`after` was called outside a request scope");
    });
    expect(() => untilDone(Promise.resolve())).not.toThrow();
  });
});
