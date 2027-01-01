/* A store is never shown without its theme's styles. This project tests without a page, so the page's <link> is a stand-in
   and React's two hooks are called by hand. */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (real) => ({
  ...(await real<typeof import("react")>()),
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
  useEffect: (run: () => void) => run(),
}));
vi.mock("./themeStyles/bareeq", () => ({}));
vi.mock("./themeStyles/souq", () => ({}));
const line = vi.hoisted(() => ({ down: false, asked: 0 }));
vi.mock("./themeStyles/khatwa", () => {
  line.asked++;
  if (line.down) throw new Error("no connection");
  return {};
});

const { useThemeStyles } = await import("./themeStyles");
const soon = () => new Promise((r) => setTimeout(r, 50));
const page = (links: unknown[]) => vi.stubGlobal("document", { querySelectorAll: () => links });
afterEach(() => vi.unstubAllGlobals());

describe("a store drawn in the browser", () => {
  it("waits for its theme's file while the page's own link to it is still loading, though import() says it is there", async () => {
    const link = Object.assign(new EventTarget(), { sheet: null });
    page([link]);
    expect(useThemeStyles(["bareeq"])).toBe(false);
    await soon();
    expect(useThemeStyles(["bareeq"])).toBe(false);
    link.dispatchEvent(new Event("load"));
    await soon();
    expect(useThemeStyles(["bareeq"])).toBe(true);
  });
  it("is shown as soon as the file is there when nothing else is loading", async () => {
    page([Object.assign(new EventTarget(), { sheet: {} })]);
    expect(useThemeStyles(["souq"])).toBe(false);
    await soon();
    expect(useThemeStyles(["souq"])).toBe(true);
  });
  it("is shown without a file that fails twice, which is asked for again until it comes, at once when the connection is back", async () => {
    page([]);
    const win = new EventTarget();
    vi.stubGlobal("window", win);
    vi.useFakeTimers();
    try {
      line.down = true;
      expect(useThemeStyles(["khatwa"])).toBe(false);
      await vi.advanceTimersByTimeAsync(1000);
      expect(useThemeStyles(["khatwa"])).toBe(false);
      await vi.advanceTimersByTimeAsync(1000);
      expect([useThemeStyles(["khatwa"]), line.asked]).toEqual([true, 2]);
      await vi.advanceTimersByTimeAsync(5000);
      expect(line.asked).toBe(3);
      line.down = false;
      win.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(100);
      expect(line.asked).toBe(4);
      /* there now: nothing more is asked for */
      await vi.advanceTimersByTimeAsync(600_000);
      expect([useThemeStyles(["khatwa"]), line.asked]).toEqual([true, 4]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("waits for nothing when its theme has no file", () => {
    expect(useThemeStyles(["buyStack"])).toBe(true);
    expect(useThemeStyles()).toBe(true);
  });
});

it("draws with Next's other loader too (tests, and pages outside app/), which asks its promise for more", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ThemeStyles } = await import("./themeStyles");
  vi.stubGlobal("window", undefined);
  try {
    expect(renderToStaticMarkup(createElement(ThemeStyles, { fx: ["bareeq", "buyStack"] }))).toBe("");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("the server's link to the file is written outside React's tree, once a page: React waits for one inside it, and redraws the store", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ServerInsertedHTMLContext } = await import("next/navigation");
  const { ThemeStyles } = await import("./themeStyles");
  vi.stubGlobal("window", undefined);
  const sent = () => {
    const inserted: (() => unknown)[] = [];
    const store = createElement(ThemeStyles, { fx: ["bareeq", "buyStack"] });
    /* the loading screen, then the store */
    expect(renderToStaticMarkup(createElement(ServerInsertedHTMLContext.Provider, { value: (f) => void inserted.push(f) }, store, store))).toBe("");
    /* (Next asks each of them again with every piece of the page it sends) */
    return [...inserted, ...inserted].map((f) => f()).filter(Boolean).length;
  };
  expect([sent(), sent()]).toEqual([1, 1]);
});
