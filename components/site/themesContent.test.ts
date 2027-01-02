import { existsSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { themes } from "@/components/themes";
import { INDUSTRY_THEMES, THEME_CARDS, THEMES_PAGE, type ThemeId } from "./themesContent";

/* The website writes the themes' names and lines itself, so they are checked against the themes */
describe("the themes on the website", () => {
  it("shows the seven chosen themes on the themes page, in their order", () => {
    expect(THEMES_PAGE.list).toEqual(["atyab", "raneen", "wishah", "majlis", "hadiya", "lamma", "wahj"]);
  });
  it("has a card for every theme of the theme store", () => {
    expect(Object.keys(THEME_CARDS).sort()).toEqual(themes.filter((t) => t.inStore !== false).map((t) => t.id).sort());
  });
  it("puts every theme on one industry's page, but the two that have no industry", () => {
    const placed = Object.values(INDUSTRY_THEMES).flat();
    expect(new Set(placed).size).toBe(placed.length);
    expect(Object.keys(THEME_CARDS).filter((id) => !placed.includes(id as ThemeId)).sort()).toEqual(["hadiya", "safra"]);
  });
  it.each(Object.entries(THEME_CARDS))("%s has the theme's own name and line, and its pictures", async (id, { name, line, tall }) => {
    const theme = themes.find((t) => t.id === id);
    expect(theme?.name).toEqual(name);
    expect(theme?.tagline).toEqual(line);
    for (const w of [480, 960, 1440]) expect(existsSync(`public/themes/${id}.w${w}.webp`)).toBe(true);
    const picture = await sharp(`public/themes/${id}.w1440.webp`).metadata();
    expect([picture.width, picture.height]).toEqual([1440, tall]);
  });
});
