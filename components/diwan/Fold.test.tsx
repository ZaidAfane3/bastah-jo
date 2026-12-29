/* A card of Diwan's settings page that opens and closes (Fold.tsx): what is typed in it is kept, it says so while closed,
   and what must be seen opens it. */
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* the card is called by hand: its state is kept here, and its effects run after each drawing, as React's */
const hand = vi.hoisted(() => ({ at: 0, cells: [] as unknown[], late: [] as [number, () => unknown, unknown[] | undefined][] }));
vi.mock("react", async (real) => {
  const cell = (first: unknown) => {
    const i = hand.at++;
    if (!(i in hand.cells)) hand.cells[i] = typeof first === "function" ? first() : first;
    return i;
  };
  const effect = (f: () => unknown, deps?: unknown[]) => void hand.late.push([cell(null), f, deps]);
  return {
    ...(await real<object>()),
    useState: (first: unknown) => {
      const i = cell(first);
      return [hand.cells[i], (v: unknown) => void (hand.cells[i] = v)];
    },
    useRef: (v: unknown) => hand.cells[cell({ current: v })],
    useEffect: effect,
    useLayoutEffect: effect,
  };
});
vi.mock("./ui", () => ({ Badge: "badge", card: "card", useT: () => (en: string) => en, useStaff: () => ({ email: staff }) }));
const { Fold } = await import("./Fold");

let staff = "a@example.test";
let kept: Map<string, string>;
let broken = false;
const body = { setAttribute: vi.fn(), removeAttribute: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() };
const top = { scrollIntoView: vi.fn() };

type Props = Parameters<typeof Fold>[0];
type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const all = (n: ReactNode): El[] => Children.toArray(n).flatMap((x) => (isValidElement(x) ? [x as El, ...all((x as El).props.children)] : []));
const text = (n: ReactNode): string => Children.toArray(n).map((x) => (isValidElement(x) ? text((x as El).props.children) : String(x))).join(" ");

/** The card on the page: drawn again until its effects change nothing */
function put(props: Partial<Props> = {}) {
  const now: Props = { id: "plans", title: "Plans", children: "the boxes", ...props };
  hand.cells = [];
  let tree: ReactNode;
  const draw = () => {
    for (let i = 0; i < 6; i++) {
      hand.at = 0;
      hand.late = [];
      tree = Fold(now);
      for (const e of all(tree)) {
        const ref = e.props.ref as { current: unknown } | undefined;
        if (ref) ref.current = String(e.props.id).endsWith("-body") ? body : top;
      }
      const before = JSON.stringify(hand.cells.filter((c) => typeof c === "boolean"));
      for (const [at, f, deps] of hand.late) {
        const was = hand.cells[at] as { deps?: unknown[]; end?: unknown } | null;
        if (was && deps && was.deps?.every((d, k) => Object.is(d, deps[k]))) continue;
        if (typeof was?.end === "function") was.end();
        hand.cells[at] = { deps, end: f() };
      }
      if (JSON.stringify(hand.cells.filter((c) => typeof c === "boolean")) === before) return;
    }
  };
  draw();
  const button = () => all(tree).find((e) => e.props["data-fold"]) as El;
  return {
    get open() { return button().props["aria-expanded"]; },
    get says() { return text(button()); },
    get words() { return text(tree); },
    press: () => { (button().props.onClick as () => void)(); draw(); },
    change: (p: Partial<Props>) => { Object.assign(now, p); draw(); },
    again: draw,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  staff = "a@example.test";
  kept = new Map();
  broken = false;
  const stop = () => { if (broken) throw new Error("storage is off"); };
  vi.stubGlobal("localStorage", { getItem: (k: string) => (stop(), kept.get(k) ?? null), setItem: (k: string, v: string) => (stop(), void kept.set(k, v)) });
  vi.stubGlobal("window", { location: { hash: "" }, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a card of the settings page", () => {
  it("starts closed, opens and closes, and what is in it never leaves the page", () => {
    const c = put();
    expect([c.open, c.words.includes("the boxes")]).toEqual([false, true]);
    c.press();
    expect([c.open, c.words.includes("the boxes")]).toEqual([true, true]);
    c.press();
    expect([c.open, c.words.includes("the boxes")]).toEqual([false, true]);
  });

  it("says that something typed is not saved while it is closed, until it is", () => {
    let typed = false;
    const c = put({ typed: () => typed });
    c.press();
    typed = true;
    c.again();
    expect(c.says).not.toContain("Not saved yet");
    c.press();
    expect(c.says).toContain("Not saved yet");
    typed = false;
    c.again();
    expect(c.says).not.toContain("Not saved yet");
  });

  it("is as this staff member left it in this browser, and works with storage off", () => {
    put().press();
    expect(put().open).toBe(true);
    expect(put({ id: "taxes" }).open).toBe(false);
    staff = "b@example.test";
    expect(put().open).toBe(false);
    staff = "a@example.test";
    put().press();
    expect(put().open).toBe(false);
    kept.set("diwan-settings-open", "not json");
    expect(put().open).toBe(false);
    broken = true;
    const c = put();
    c.press();
    expect(c.open).toBe(true);
  });

  it("opens for a refused save, a change by someone else, and what must be filled in", () => {
    const c = put();
    c.change({ problem: true });
    expect(c.open).toBe(true);
    expect(kept.size).toBe(0);
    const n = put({ needs: "Write one" });
    expect([n.open, n.says.includes("Needs filling in"), n.words.includes("Write one")]).toEqual([true, true, true]);
  });

  it("a link to it opens it and goes to it, a link to another card doesn't", () => {
    window.location.hash = "#plans";
    expect(put().open).toBe(true);
    expect(top.scrollIntoView).toHaveBeenCalled();
    expect(put({ id: "taxes" }).open).toBe(false);
  });

  it("closed, its words can still be found by the browser, once it has folded", () => {
    const c = put();
    expect(body.setAttribute).toHaveBeenCalledWith("hidden", "until-found");
    c.press();
    expect(body.removeAttribute).toHaveBeenCalledWith("hidden");
    body.setAttribute.mockClear();
    c.press();
    expect(body.setAttribute).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    c.again();
    expect(body.setAttribute).toHaveBeenCalledWith("hidden", "until-found");
  });
});
