import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let lang: "en" | "ar" = "en";
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang }) }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
const { Apps, AppPage } = await import("./Apps");
const { APPS, appOf } = await import("./appsList");
const { menuEntries } = await import("./dashMenu");
const { APP_PAGES, isPlatformPage, pageAccess } = await import("./safe");
const robots = (await import("@/app/robots")).default;

/* the Apps page (owner, 29 Dec 2026): the pages only */
describe("the Apps page", () => {
  const html = (l: "en" | "ar", el: React.ReactElement) => {
    lang = l;
    return renderToStaticMarkup(el).replaceAll("&#x27;", "'");
  };
  const soon = { en: "Coming soon", ar: "قريبًا" };

  it("every card opens its app's page and says whether it can be connected yet", () => {
    for (const l of ["en", "ar"] as const) {
      const cards = html(l, createElement(Apps)).split("<li ").slice(1);
      expect(cards).toHaveLength(APPS.length);
      APPS.forEach((a, i) => {
        for (const x of [a.name[l], a.line[l], `href="/apps/${a.id}"`]) expect(cards[i]).toContain(x);
        expect(cards[i].includes(soon[l])).toBe(!a.href);
      });
    }
  });

  it("an app's page has its button only when it can be connected, and the button's page exists", () => {
    for (const l of ["en", "ar"] as const)
      for (const a of APPS) {
        const page = html(l, createElement(AppPage, { app: a }));
        for (const x of [a.name[l], a.about[l], ...a.gets[l]]) expect(page).toContain(x);
        const top = page.slice(0, page.indexOf("</section>"));
        expect(top.includes(soon[l])).toBe(!a.href);
        expect(top.includes("dk-btn")).toBe(!!a.href);
        if (a.href) expect(top.includes(`href="${a.href}"`) && existsSync(`app/(merchant)${a.href}/page.tsx`)).toBe(true);
      }
    expect(appOf("nothing")).toBeUndefined();
  });

  it("is in the Store menu, for signed-in merchants only, and no store can take its address", () => {
    for (const l of ["en", "ar"] as const) expect(menuEntries(l).find((e) => e.key === "store")?.sub?.some((s) => s.href === "/apps")).toBe(true);
    expect([pageAccess("/apps", ""), pageAccess("/apps/claude", "")]).toEqual(["merchant", "merchant"]);
    expect(APP_PAGES.has("apps") && isPlatformPage("apps")).toBe(true);
    vi.stubEnv("SEARCH_INDEXING", "on");
    expect(JSON.stringify(robots())).toContain('"/apps/"');
    vi.unstubAllEnvs();
  });
});
