import { afterEach, describe, expect, it, vi } from "vitest";
import { joinRoom, keptRoomCode } from "./keptRoom";

/* The room a phone's home page starts with: what the script writes before the first paint, and what is kept for it */

const start = (kept: unknown, { width = 390, lang = "ar", account = "a@x.com" as string | null, blocked = false } = {}) => {
  const set: Record<string, string> = {};
  const dataset: Record<string, string> = {};
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("document", { documentElement: { lang, dataset, style: { setProperty: (k: string, v: string) => void (set[k] = v) } } });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => {
      if (blocked) throw new Error("blocked");
      if (k === "bastah-account") return account;
      return k === `bastah-room:${account}` ? (typeof kept === "string" ? kept : JSON.stringify(kept)) : null;
    },
  });
  new Function(keptRoomCode)();
  return Object.keys(dataset).length ? { ...set, dataset } : set;
};
afterEach(() => vi.unstubAllGlobals());

const kept = { w: 390, l: "ar", above: 0, greet: 148, rooms: { nums: 267, goal: 147 } };

describe("the room before the first paint", () => {
  it("is the kept one, block by block", () => {
    expect(start(kept)).toEqual({ "--home-above": "0px", "--home-greet": "148px", "--home-nums": "267px", "--home-goal": "147px" });
  });
  it("is not used for another width, another language or another account", () => {
    expect(start(kept, { width: 360 })).toEqual({});
    expect(start(kept, { lang: "en" })).toEqual({});
    expect(start(null, { account: "b@x.com" })).toEqual({});
  });
  it("leaves out a height that can't be right", () => {
    expect(start({ ...kept, rooms: { nums: 0, goal: -5, hour: 90000, carts: null, latest: "red" } })).toEqual({ "--home-above": "0px", "--home-greet": "148px" });
  });
  it("is the page's own with nothing kept, a broken value or the storage blocked", () => {
    expect(start(null)).toEqual({});
    expect(start("{broken")).toEqual({});
    expect(start(kept, { blocked: true })).toEqual({});
  });
  it("works with what was kept before the blocks were", () => {
    expect(start({ w: 390, l: "ar", above: 0, greet: 100 })).toEqual({ "--home-above": "0px", "--home-greet": "100px" });
  });
  it("says which lists were empty, in any width", () => {
    expect(start({ none: "orders products" })).toEqual({ dataset: { none: "orders products" } });
    expect(start({ none: "" })).toEqual({});
  });
  it("in the tour (no account) has the room of its store's goal", () => {
    expect(start(null, { account: null })).toEqual({ "--home-goal": "87px" });
  });
});

describe("what is kept", () => {
  it("a block not read yet keeps its last height, in the same width and language only", () => {
    expect(joinRoom(kept, { w: 390, l: "ar", rooms: { nums: 200 } }).rooms).toEqual({ nums: 200, goal: 147 });
    expect(joinRoom(kept, { w: 440, l: "ar", rooms: { nums: 200 } }).rooms).toEqual({ nums: 200 });
    expect(joinRoom(kept, { w: 390, l: "en", rooms: {} }).rooms).toEqual({});
  });
  it("the bar's mark does not touch the heights", () => {
    expect(joinRoom(kept, { mark: true })).toEqual({ ...kept, mark: true });
  });
});

describe("the tour's dark bar", () => {
  it("has its place before the first paint while the tour runs, not behind the welcome guide nor outside the tour", () => {
    for (const [mark, room] of [["1", "1"], ["guide", undefined], [null, undefined]] as const) {
      vi.stubGlobal("sessionStorage", { getItem: (k: string) => (k === "bastah-demo" ? mark : null) });
      const at = start(null) as { dataset?: Record<string, string> };
      expect(at.dataset?.tourRoom).toBe(room);
    }
  });
});
