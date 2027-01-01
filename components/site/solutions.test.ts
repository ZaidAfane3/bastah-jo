/* /solutions (owner, 1 Jan 2027): a card for each page under it, in the menu's own words, and no address of the site's own
   without a page behind it. */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_PAGES, isNewSlug } from "@/components/safe";
import { SITE_DEFAULTS } from "@/components/siteContent";
import { enPath, SITE_PAGES } from "./sitePages";
import { SOLUTION_CARDS } from "./solutionsContent";

describe("/solutions", () => {
  it("has a card for every page under it, once, with its name and a line in both languages", () => {
    const under = SITE_PAGES.map((p) => p.path).filter((p) => p.startsWith("/solutions/"));
    expect(SOLUTION_CARDS.map((c) => c.href).sort()).toEqual([...under].sort());
    for (const c of SOLUTION_CARDS) expect([c.name.ar, c.name.en, c.line.ar, c.line.en].every(Boolean), c.href).toBe(true);
    expect(JSON.stringify(SOLUTION_CARDS)).not.toMatch(/flat price|سعر ثابت/i);
  });
  it("says what the menu says", () => {
    for (const l of SITE_DEFAULTS.nav.solutionLinks) expect(SOLUTION_CARDS).toContainEqual({ href: l.href, name: l.label, line: l.desc, icon: l.icon });
  });
  it("no store can take the name", () => expect(isNewSlug("solutions")).toBe(false));
});

/* A name in APP_PAGES skips the "is there such a store" check (middleware.ts): with no page of its own it showed "store
   doesn't exist" with a 200, as /solutions did */
it.each([...APP_PAGES].filter((n) => n !== "from-dukkan" /* sent on by next.config.mjs */))("/%s has a page", (name) => {
  expect([name, `(merchant)/${name}`, `(signin)/${name}`, `${name}/(console)`].some((p) => existsSync(`app/${p}/page.tsx`))).toBe(true);
});
it("every website page has its file in both languages", () => {
  for (const { path } of SITE_PAGES) for (const p of [path, enPath(path)]) expect(existsSync(`app${p}/page.tsx`) || existsSync(`app${p.slice(0, p.lastIndexOf("/"))}/[slug]/page.tsx`), p).toBe(true);
});
