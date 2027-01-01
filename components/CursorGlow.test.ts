import { afterEach, describe, expect, it, vi } from "vitest";
import { lightPlaces } from "./CursorGlow";

type Numbers = Record<string, string>;
/** An element that remembers what was written on it. `animates`: its browser shows an animation's numbers */
const ground = (animates: boolean, hasAnimate = true) => {
  const style = new Map<string, string>();
  let frames: Numbers[] = [];
  const still = { pause: vi.fn(), cancel: vi.fn(() => (frames = [])), effect: { setKeyframes: (k: Numbers[]) => (frames = k) } };
  const animate = vi.fn((k: Numbers[]) => ((frames = k), still));
  const el = { style: { setProperty: (n: string, v: string) => style.set(n, v) }, ...(hasAnimate ? { animate } : {}) } as unknown as HTMLElement;
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (n: string) => (animates ? frames[0]?.[n] : undefined) ?? style.get(n) ?? "-600px" }));
  return { el, style, animate, still, frames: () => frames };
};
afterEach(() => vi.unstubAllGlobals());

describe("where the soft light is", () => {
  it("is never written in the style attribute, which makes the browser work out the whole page's look again", () => {
    const g = ground(true);
    const places = lightPlaces();
    places.move(g.el, "10.0px", "20.0px");
    places.move(g.el, "11.5px", "21.5px");
    expect(g.style.size).toBe(0);
    /* one animation that stands still, not a new one for every frame */
    expect(g.animate).toHaveBeenCalledTimes(1);
    expect(g.still.pause).toHaveBeenCalledTimes(1);
    const at = { "--light-x": "11.5px", "--light-y": "21.5px" };
    expect(g.frames()).toEqual([at, at]);
    places.end();
    expect(g.still.cancel).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["can't animate the numbers", true],
    ["has no animations at all", false],
  ])("still follows the mouse in a browser that %s", (_, hasAnimate) => {
    const g = ground(false, hasAnimate);
    const places = lightPlaces();
    places.move(g.el, "10.0px", "20.0px");
    places.move(g.el, "11.5px", "21.5px");
    expect(Object.fromEntries(g.style)).toEqual({ "--light-x": "11.5px", "--light-y": "21.5px" });
    expect(g.frames()).toEqual([]);
  });
});
