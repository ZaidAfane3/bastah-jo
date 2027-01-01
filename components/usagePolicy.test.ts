/* The usage policy is the only place of its rules: the terms link to it and don't say them again, every drawing it names
   is there, and the page is in every list of the website's legal pages. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCS } from "./legalContent";
import { APP_PAGES, isPlatformPage, isSitePage } from "./safe";
import { inLang } from "./site/sitePages";
import { SITE_DEFAULTS } from "./siteContent";
import { OFF_ART, SIGN_ART, STEP_ART } from "./usageArt";
import { USAGE_POLICY as P } from "./usagePolicyContent";

const LANGS = ["ar", "en"] as const;
const words = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(words) : []);

describe("the usage policy", () => {
  it("its rules are in it only, and the terms say it is part of them and link to it", () => {
    for (const lang of LANGS) {
      const terms = JSON.stringify(LEGAL_DOCS.terms);
      for (const rule of [P.sell.rule, ...P.use.items.map((x) => x.body)]) expect(terms).not.toContain(rule[lang]);
      expect(words(LEGAL_DOCS.terms).filter((w) => w.includes("{usage}"))).toHaveLength(2);
      expect(P.intro[lang]).toContain("{terms}");
    }
    expect(LEGAL_DOCS.terms.updated >= P.updated).toBe(true);
  });
  it("has both languages, no long dash, and a drawing for each thing it names", () => {
    expect(words(P).filter((w) => !w.trim() || /[\u2013\u2014]/.test(w))).toEqual([]);
    for (const x of [...P.off.banned.items, ...P.off.licence.items]) expect(OFF_ART[x.art], x.art).toBeTruthy();
    for (const x of P.use.items) expect(SIGN_ART[x.art], x.art).toBeTruthy();
    expect(Object.keys(OFF_ART).sort()).toEqual([...P.off.banned.items, ...P.off.licence.items].map((x) => x.art as string).sort());
    for (const x of P.report.steps) expect(STEP_ART[x.art], x.art).toBeTruthy();
  });
  it("tobacco, alcohol and weapons are never sold, with a licence or without (owner, 1 Jan 2027)", () => {
    expect(P.off.banned.items.map((x) => x.art)).toEqual(expect.arrayContaining(["tobacco", "alcohol", "weapons"]));
    expect(P.off.licence.items.map((x) => x.art)).toEqual(["health"]);
  });
  it("has the contents and the numbers of the other two legal pages, each part once", () => {
    const page = readFileSync("components/UsagePolicy.tsx", "utf8");
    const listed = [...page.matchAll(/\{ id: "([a-z]+)", title:/g)].map((m) => m[1]);
    expect(listed).toEqual(["off", "accounts", "report", "broken", "suspended"]);
    for (const id of listed) expect(page.match(new RegExp(`<section [^>]*id="${id}"`, "g")), id).toHaveLength(1);
    expect([...page.matchAll(/<PartNumber i=\{(\d)\}/g)].map((m) => +m[1]).sort()).toEqual([0, 1, 2, 3, 4]);
    expect(readFileSync("components/LegalPage.tsx", "utf8")).toContain("<LegalContents parts=");
  });
  it("is a page of the website at a name no store can take, opened in English with ?lang=en", () => {
    expect(SITE_DEFAULTS.footer.legal.map((l) => l.href)).toContain("/usage-policy");
    expect([isSitePage("/usage-policy"), APP_PAGES.has("usage-policy"), isPlatformPage("usage-policy")]).toEqual([true, true, true]);
    expect(inLang("/usage-policy", "en")).toBe("/usage-policy?lang=en");
    expect(readFileSync("next.config.mjs", "utf8")).toContain('source: "/en/usage-policy", destination: "/usage-policy?lang=en"');
    expect(readFileSync("middleware.ts", "utf8")).toMatch(/BASTAH_LINKS = new Set\(\[[^\]]*"\/usage-policy"/);
    expect(readFileSync("public/llms.txt", "utf8")).toContain("https://bastah.co/usage-policy");
  });
});
