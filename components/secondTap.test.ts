/* The second tap of a double tap never answers the question the first one asked, on a phone only (secondTap.ts). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { secondTap } from "./secondTap";

const screen = (phone: boolean) => vi.stubGlobal("window", { matchMedia: () => ({ matches: phone }) });
afterEach(() => vi.unstubAllGlobals());

describe("a quick second tap", () => {
  it("is not meant on a phone, and a later one is", () => {
    screen(true);
    expect(secondTap(Date.now() - 250)).toBe(true);
    expect(secondTap(Date.now() - 700)).toBe(false);
    expect(secondTap(0)).toBe(false);
  });
  it("counts on a larger screen, as before", () => {
    screen(false);
    expect(secondTap(Date.now() - 250)).toBe(false);
  });
});
