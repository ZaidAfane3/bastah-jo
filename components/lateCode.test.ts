import { expect, it, vi } from "vitest";
import { lateCode } from "./lateCode";

it("asks only once the page has loaded, gives null when it did not come, and asks again the next time", async () => {
  const page = Object.assign(new EventTarget(), { readyState: "interactive" });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", page);
  const load = vi.fn(async () => "code").mockRejectedValueOnce(new Error("Failed to load chunk"));
  const first = lateCode(load);
  await new Promise((r) => setTimeout(r, 5));
  expect(load).not.toHaveBeenCalled();
  page.readyState = "complete";
  page.dispatchEvent(new Event("load"));
  expect(await first).toBeNull();
  expect(await lateCode(load)).toBe("code");
});
