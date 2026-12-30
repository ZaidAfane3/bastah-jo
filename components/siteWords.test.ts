import { readdirSync, readFileSync } from "node:fs";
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
  it("send nobody to Settings for Claude, which is only in Connect Apps", () => {
    const bad: string[] = [];
    const walk = (dir: string): void =>
      readdirSync(dir, { withFileTypes: true }).forEach((f) => {
        if (f.isDirectory()) return walk(`${dir}/${f.name}`);
        if (!/\.tsx?$/.test(f.name) || f.name.includes(".test.")) return;
        for (const s of readFileSync(`${dir}/${f.name}`, "utf8").match(/[^.\n"«»]*(isconnect|فصله|onnect Claude|اربط Claude)[^.\n"]*/g) ?? []) if (/Settings|الإعدادات/.test(s)) bad.push(`${f.name}: ${s.trim()}`);
      });
    ["components", "server"].forEach(walk);
    expect(bad).toEqual([]);
  });
  it("keep a headline's last words together with one space", () => {
    expect(partGap("You're\u00a0", "open")).toBe("");
    expect(partGap("You're", "open")).toBe(" ");
    expect(partGap("open", ".")).toBe("");
  });
});
