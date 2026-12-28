import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let lang: "en" | "ar" = "en";
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang }) }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
const { Apps, APPS } = await import("./Apps");
const { menuEntries } = await import("./dashMenu");
const { APP_PAGES, isPlatformPage, pageAccess } = await import("./safe");
const robots = (await import("@/app/robots")).default;

/* the Apps page (owner, 29 Dec 2026): the cards only */
describe("the Apps page", () => {
  it("opens the apps that have a page, and says the others are coming soon with nothing to press", () => {
    for (const l of ["en", "ar"] as const) {
      lang = l;
      const cards = renderToStaticMarkup(createElement(Apps)).replaceAll("&#x27;", "'").split("<li ").slice(1);
      expect(cards).toHaveLength(APPS.length);
      APPS.forEach((a, i) => {
        expect(cards[i]).toContain(a.name[l]);
        expect(cards[i]).toContain(a.line[l]);
        expect(cards[i].includes("<a ")).toBe(!!a.href);
        expect(cards[i].includes(l === "ar" ? "قريبًا" : "Coming soon")).toBe(!a.href);
      });
    }
  });

  it("every card's link is a page of the dashboard that exists", () => {
    for (const a of APPS) if (a.href) expect(existsSync(`app/(merchant)${a.href}/page.tsx`)).toBe(true);
  });

  it("is in the Store menu, for signed-in merchants only, and no store can take its address", () => {
    for (const l of ["en", "ar"] as const) expect(menuEntries(l).find((e) => e.key === "store")?.sub?.some((s) => s.href === "/apps")).toBe(true);
    expect(pageAccess("/apps", "")).toBe("merchant");
    expect(APP_PAGES.has("apps") && isPlatformPage("apps")).toBe(true);
    vi.stubEnv("SEARCH_INDEXING", "on");
    expect(JSON.stringify(robots())).toContain('"/apps/"');
    vi.unstubAllEnvs();
  });
});
