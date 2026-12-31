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
