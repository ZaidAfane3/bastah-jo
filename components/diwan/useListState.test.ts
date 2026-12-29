/* Which opening of a Diwan list is a return to it (useListState.ts useListScroll): the place is put back on Back, and a
   list opened from a link or the menu starts at the top. */
import { expect, it } from "vitest";
import { comesBack } from "./useListState";

it("the same entry of the tab's history is a return, whatever the time since Back was heard", () => {
  expect(comesBack({ entry: "a" }, "a", 60_000)).toBe(true);
});

it("a new entry, or a list never kept, starts at the top", () => {
  expect(comesBack({ entry: "a" }, "b", 10)).toBe(false);
  expect(comesBack(null, "b", 10)).toBe(false);
  expect(comesBack({}, "b", 10)).toBe(false);
});

it("a browser that gives no entry goes by the last Back", () => {
  expect(comesBack({}, undefined, 100)).toBe(true);
  expect(comesBack({}, undefined, 60_000)).toBe(false);
});
