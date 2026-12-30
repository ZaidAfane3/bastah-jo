import { describe, expect, it } from "vitest";
import { partGap, SITE_DEFAULTS } from "./siteContent";

const english = (v: unknown): string[] =>
  v && typeof v === "object" ? ("en" in v && "ar" in v ? [String((v as { en: string }).en)] : Object.values(v).flatMap(english)) : [];

describe("the website's words", () => {
  /* owner, 30 Dec 2026 */
  it("never call Bastah a stall in English", () => {
    expect(english(SITE_DEFAULTS).length).toBeGreaterThan(50);
    expect(english(SITE_DEFAULTS).filter((t) => /\bstalls?\b/i.test(t))).toEqual([]);
  });
  it("open with «ابسط», with no vowel marks on the heading", () => {
    const { before, highlight, after } = SITE_DEFAULTS.hero.title;
    const heading = before.ar + highlight.ar + after.ar;
    expect(heading).toContain("ابسط");
    expect(heading).not.toMatch(/[\u064b-\u0650\u0652]/);
  });
  it("keep a headline's last words together with one space", () => {
    expect(partGap("You're\u00a0", "open")).toBe("");
    expect(partGap("You're", "open")).toBe(" ");
    expect(partGap("open", ".")).toBe("");
  });
});
