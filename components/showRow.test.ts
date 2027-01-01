/* The product just saved comes into view, put right once as our own scroll stops, and never after the merchant scrolled. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { showRow } from "./showRow";

const box = (top: number, bottom: number) => ({ getBoundingClientRect: () => ({ top, bottom, height: bottom - top }), scrollIntoView: vi.fn() });
const el = (x: ReturnType<typeof box>) => x as unknown as Element;
const list = el(box(300, 900));
const fire = (type: string) => document.dispatchEvent(new Event(type));

beforeEach(() => {
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("window", { innerHeight: 900 });
});
afterEach(() => vi.unstubAllGlobals());

it("a far row: our scroll, then once more as it stops", () => {
  const row = box(5000, 5075);
  showRow(el(row), list);
  expect(row.scrollIntoView).toHaveBeenCalledTimes(1);
  fire("scrollend");
  fire("scrollend");
  expect(row.scrollIntoView).toHaveBeenCalledTimes(2);
});
it.each(["wheel", "touchstart", "touchmove", "pointerdown", "keydown"])("never after his own %s", (by) => {
  const row = box(5000, 5075);
  showRow(el(row), list);
  fire(by);
  fire("scrollend");
  expect(row.scrollIntoView).toHaveBeenCalledTimes(1);
});
it("a row already in view starts no scroll, so the end of his own one means nothing", () => {
  const row = box(400, 475);
  showRow(el(row), list);
  fire("scrollend");
  expect(row.scrollIntoView).not.toHaveBeenCalled();
});
it("a row under the list's edge is not in view; stopped, it listens no more", () => {
  const row = box(860, 935);
  showRow(el(row), list)();
  fire("scrollend");
  expect(row.scrollIntoView).toHaveBeenCalledTimes(1);
});
