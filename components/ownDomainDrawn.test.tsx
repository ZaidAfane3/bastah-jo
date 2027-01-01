/* A store at its merchant's own domain is at "/" in the browser, while the server drew it from /<link name>
   (middleware.ts). What app/layout.tsx draws on every page must come out the same in both, or React throws the page away and
   draws it again (error 418), and must never be Bastah's home page's. */
import { createElement as h, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

/* the address, the part of app/ the page is from (null: the home page), and where it is drawn */
const at = vi.hoisted(() => ({ path: "/", part: null as string | null, browser: false, fonts: [] as string[] }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path, useSelectedLayoutSegment: () => at.part }));
vi.mock("react", async (real) => ({
  ...(await real<typeof import("react")>()),
  useSyncExternalStore: (_: unknown, browser: () => unknown, server: () => unknown) => (at.browser ? browser() : server()),
}));
vi.mock("react-dom", async (real) => ({ ...(await real<object>()), preload: (f: string) => void at.fonts.push(f) }));

const { Boot } = await import("./Boot");
const { PageFont } = await import("./PageFont");
const { SkeletonOverlay } = await import("./HomeOverlay");
const { RouteSkeleton } = await import("./Skeleton");

beforeEach(() => vi.unstubAllGlobals());

function drawn(where: "server" | "browser", path: string, part: string | null) {
  Object.assign(at, { path, part, browser: where === "browser", fonts: [] });
  if (at.browser) vi.stubGlobal("window", { location: { pathname: path, search: "" } });
  const html = [SkeletonOverlay, RouteSkeleton].map((C) => renderToStaticMarkup(h(C)));
  const boot = renderToStaticMarkup(h(Fragment, null, h(Boot), h(PageFont, { files: ["/bastah.woff2"] })));
  vi.unstubAllGlobals();
  return { overlay: html[0], loading: html[1], bastahs: boot.includes("data-bastah-page"), fonts: at.fonts.length };
}

it("a store at its own domain: the browser draws what the server sent, nothing of Bastah's home page", () => {
  const sent = drawn("server", "/yasmin", "yasmin");
  const here = drawn("browser", "/", "yasmin");
  expect(here).toEqual(sent);
  expect(here).toEqual(drawn("browser", "/yasmin", "yasmin"));
  expect(here).toMatchObject({ overlay: "", bastahs: false, fonts: 0 });
});

it("a domain with no store: the \"not found\" page is not taken for the home page either", () => {
  const sent = drawn("server", "/_dukkan-none/_none", "/_not-found");
  const here = drawn("browser", "/", "/_not-found");
  expect(here).toMatchObject({ overlay: "", loading: sent.loading, fonts: 1 });
  expect(sent.overlay).toBe("");
});

/* (Skeleton.tsx says at which of the two addresses the home page has a loading screen: always at "/") */
it("Bastah's home page keeps its loading screen, its mark and its font", () => {
  expect(drawn("browser", "/", null).overlay).toContain("data-skeleton-overlay");
  for (const [path, part] of [["/", null], ["/en", "en"]] as const) {
    const [sent, here] = [drawn("server", path, part), drawn("browser", path, part)];
    expect([here.overlay, here.loading]).toEqual([sent.overlay, sent.loading]);
    expect([here.bastahs, here.fonts]).toEqual([true, 1]);
  }
});
