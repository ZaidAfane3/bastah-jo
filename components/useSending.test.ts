/* A form's side of sending (useSending.ts), with a small stand-in for React's own hooks (this project tests without a page). */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Msg } from "./message";
import type { Answer } from "./sendChange";

const react = vi.hoisted(() => {
  let slots: any[] = [];
  let i = 0;
  let after: (() => void)[] = [];
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.length === b.length && a.every((x, k) => Object.is(x, b[k]));
  const slot = (make: () => any) => (slots[i] ??= make(), slots[i++]);
  const effect = (run: () => void | (() => void), deps?: unknown[]) => {
    const s = slot(() => ({}));
    if (same(s.deps, deps)) return;
    s.deps = deps;
    after.push(() => (s.end?.(), (s.end = run())));
  };
  return {
    begin: () => (i = 0),
    commit: () => after.splice(0).forEach((f) => f()),
    /** the moment a saved form closes (SAVED_CLOSE_MS) */
    close: () => react.closing?.(),
    closing: null as (() => void) | null,
    unmount: () => slots.forEach((s) => s?.end?.()),
    clear: () => ((slots = []), (after = [])),
    hooks: {
      useState: (first: any) => {
        const s = slot(() => ({ v: typeof first === "function" ? first() : first }));
        s.set ??= (v: any) => (s.v = typeof v === "function" ? v(s.v) : v);
        return [s.v, s.set];
      },
      useRef: (v: any) => slot(() => ({ current: v })),
      useCallback: (f: any, deps: unknown[]) => {
        const s = slot(() => ({}));
        if (!same(s.deps, deps)) Object.assign(s, { deps, f });
        return s.f;
      },
      useEffect: effect,
      useLayoutEffect: effect,
    },
  };
});
vi.mock("react", async (real) => ({ ...(await real<object>()), ...react.hooks }));
vi.mock("./saveState", () => ({
  useSaveState: () => {
    const [state, setState] = react.hooks.useState("idle");
    const closing = react.hooks.useRef(null);
    return {
      state,
      start: react.hooks.useCallback(() => setState("loading"), []),
      finish: react.hooks.useCallback((ok: boolean) => setState(ok ? "success" : "error"), []),
      reset: react.hooks.useCallback(() => ((closing.current = null), setState("idle")), []),
      afterSaved: react.hooks.useCallback((f: () => void) => (react.closing = closing.current = f), []),
    };
  },
}));
const { useBoxErrors, useMakeOnce, useSaid, useSending } = await import("./useSending");
const { useMsg, useMsgs } = await import("./message");

/** Draws the hook again and gives what it returns */
const draw = <T,>(use: () => T): T => {
  react.begin();
  const r = use();
  react.commit();
  return r;
};
const ok = (data: unknown = {}): Answer => ({ ok: true, status: 200, data });
const lost: Answer = { ok: false, status: 0, data: null };
const waiting = <T,>() => {
  let end!: (v: T) => void;
  return { job: vi.fn(() => new Promise<T>((r) => (end = r))), end: (v: T) => end(v) };
};

beforeEach(() => {
  react.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
});

describe("useSending", () => {
  it("one send at a time: a second press does nothing, and nothing happens twice after it", async () => {
    const w = waiting<Answer>();
    const f = draw(() => useSending());
    const first = f.send(w.job);
    expect(draw(() => useSending()).busy).toBe(true);
    expect(await f.send(w.job)).toBeUndefined();
    w.end(ok());
    expect(await first).toEqual(ok());
    /* the second click of a double click, just after the answer */
    expect(await f.send(w.job)).toBeUndefined();
    expect(w.job).toHaveBeenCalledTimes(1);
    /* a form that stays open saves again */
    vi.setSystemTime(Date.now() + 1_000);
    void f.send(w.job);
    expect(w.job).toHaveBeenCalledTimes(2);
  });

  it("a form that is closing takes no other press; a refused one can be sent again at once", async () => {
    const f = draw(() => useSending());
    expect(await f.send(async () => lost)).toEqual(lost);
    expect(draw(() => useSending()).state).toBe("error");
    expect(await f.send(async () => ok())).toEqual(ok());
    f.afterSaved(() => {});
    vi.setSystemTime(Date.now() + 5_000);
    expect(await f.send(async () => ok())).toBeUndefined();
  });

  it("a form that closed but stays on the page is not busy any more, so nothing waits for it", async () => {
    const f = draw(() => useSending());
    await f.send(async () => ok());
    const closed = vi.fn();
    f.afterSaved(closed);
    expect(draw(() => useSending()).busy).toBe(true);
    react.close();
    expect(closed).toHaveBeenCalledOnce();
    expect(draw(() => useSending()).busy).toBe(false);
    expect(await f.send(async () => ok())).toEqual(ok());
  });

  it("an answer that comes after another item was opened, or the form closed, is not this form's", async () => {
    const w = waiting<Answer>();
    const first = draw(() => useSending("order-1")).send(w.job);
    const now = draw(() => useSending("order-2"));
    w.end(ok({ words: "about order 1" }));
    expect(await first).toBeUndefined();
    expect(draw(() => useSending("order-2")).state).toBe("idle");
    const next = now.send(w.job);
    react.unmount();
    w.end(ok());
    expect(await next).toBeUndefined();
  });

  it("merchantCall's answers count too, and no answer is not saved", async () => {
    const f = draw(() => useSending());
    await f.send(async () => null);
    expect(draw(() => useSending()).state).toBe("error");
    await f.send(async () => ({ status: 409, data: {} }));
    expect(draw(() => useSending()).state).toBe("error");
    await f.send(async () => ({ status: 200, data: {} }));
    expect(draw(() => useSending()).state).toBe("success");
  });
});

describe("words about what is typed", () => {
  it("useSaid: they go when it changes", () => {
    const [, say] = draw(() => useSaid("a", "en"));
    say(() => "Too short");
    expect(draw(() => useSaid("a", "en"))[0]).toBe("Too short");
    expect(draw(() => useSaid("ab", "en"))[0]).toBe("");
  });

  it("useSaid: what the form itself empties along with them does not hide them", () => {
    const [, say] = draw(() => useSaid(["123456"], "en"));
    say(() => "Wrong code");
    expect(draw(() => useSaid([""], "en"))[0]).toBe("Wrong code");
    expect(draw(() => useSaid(["1"], "en"))[0]).toBe("");
  });

  it("useBoxErrors: a box's error goes when that box is corrected, the others stay", () => {
    type E = { name?: Msg; email?: Msg };
    const [, say] = draw(() => useBoxErrors<E>({ name: "", email: "x" }, "en"));
    say({ name: () => "Write a name", email: () => "Not an email" });
    expect(draw(() => useBoxErrors<E>({ name: "", email: "x" }, "en"))[0]).toEqual({ name: "Write a name", email: "Not an email" });
    expect(draw(() => useBoxErrors<E>({ name: "Sara", email: "x" }, "en"))[0]).toEqual({ email: "Not an email" });
  });
});

/* a message still on the screen is said in the language chosen since (components/message.ts) */
describe("a switch of the language while a message shows", () => {
  const short: Msg = (l) => (l === "ar" ? "قصير جدًا" : "Too short");
  it("useSaid says it in the new language", () => {
    draw(() => useSaid("a", "en"))[1](short);
    expect(draw(() => useSaid("a", "en"))[0]).toBe("Too short");
    expect(draw(() => useSaid("a", "ar"))[0]).toBe("قصير جدًا");
  });
  it("useBoxErrors too, and a code stays the code", () => {
    type E = { name?: Msg; email?: "bad" };
    draw(() => useBoxErrors<E>({ name: "", email: "x" }, "ar"))[1]({ name: short, email: "bad" });
    expect(draw(() => useBoxErrors<E>({ name: "", email: "x" }, "ar"))[0]).toEqual({ name: "قصير جدًا", email: "bad" });
    expect(draw(() => useBoxErrors<E>({ name: "", email: "x" }, "en"))[0]).toEqual({ name: "Too short", email: "bad" });
  });
  it("useMsg and useMsgs too, and nothing is said once it is taken away", () => {
    draw(() => useMsg("en"))[1](short);
    expect([draw(() => useMsg("en"))[0], draw(() => useMsg("ar"))[0]]).toEqual(["Too short", "قصير جدًا"]);
    draw(() => useMsg("ar"))[1]("");
    expect(draw(() => useMsg("ar"))[0]).toBe("");
    react.clear();
    draw(() => useMsgs<"name" | "price">("en"))[1]({ name: short });
    draw(() => useMsgs<"name" | "price">("en"))[1]((was) => ({ ...was, price: short }));
    expect(draw(() => useMsgs<"name" | "price">("ar"))[0]).toEqual({ name: "قصير جدًا", price: "قصير جدًا" });
  });
});

describe("useMakeOnce", () => {
  const server = () => {
    const made: { id: number; words: string }[] = [];
    const seen = new Map<string, Answer>();
    return {
      made,
      /* as the server: the same words again are the same request (sendChange's key, onceKey.ts) */
      send: async (_path: string, _m: string, body: any, answered = true): Promise<Answer> => {
        const k = JSON.stringify(body);
        if (!seen.has(k)) seen.set(k, ok({ id: made.push({ id: made.length + 1, words: body.words }) }));
        return answered ? seen.get(k)! : lost;
      },
      change: (words: string) => async (m: { id: number }) => ((made[m.id - 1].words = words), ok()),
    };
  };

  it("made, the answer lost, the words changed, saved again: one, with the last words", async () => {
    const s = server();
    const make = draw(() => useMakeOnce());
    expect(await make("/api/x", { words: "one" }, (p, m, b) => s.send(p, m, b, false), s.change("one"))).toEqual(lost);
    expect(await make("/api/x", { words: "two" }, (p, m, b) => s.send(p, m, b), s.change("two"))).toEqual(ok({ id: 1 }));
    expect(s.made).toEqual([{ id: 1, words: "two" }]);
  });

  it("another new thing opened in the same form after that is its own", async () => {
    const s = server();
    await draw(() => useMakeOnce(1))("/api/x", { words: "one" }, (p, m, b) => s.send(p, m, b, false), s.change("one"));
    await draw(() => useMakeOnce(2))("/api/x", { words: "two" }, (p, m, b) => s.send(p, m, b), s.change("two"));
    expect(s.made.map((x) => x.words)).toEqual(["one", "two"]);
  });
});
