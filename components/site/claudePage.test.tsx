/* The page about Bastah in Claude (/solutions/claude): its two addresses, the footer and the sitemap. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));
vi.mock("@/server/db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import ArPage from "@/app/solutions/claude/page";
import EnPage from "@/app/en/solutions/claude/page";
import { arabicPages, englishPages } from "@/server/sitemaps";
import { Footer } from "@/components/Sections";
import { CLAUDE_PAGE_WORDS } from "./claudeContent";

beforeEach(() => void (page.lang = "en"));

describe("the page about Bastah in Claude", () => {
  it("both addresses are there", () => {
    expect(ArPage()).toBeTruthy();
    expect(EnPage()).toBeTruthy();
  });

  it("the sitemap lists it in both languages", async () => {
    expect(await arabicPages()).toContain("https://bastah.co/solutions/claude");
    expect(await englishPages()).toContain("https://bastah.co/en/solutions/claude");
  });

  it.each([["en", "/en/solutions/claude"], ["ar", "/solutions/claude"]] as const)("%s: the footer leads to it", (lang, href) => {
    page.lang = lang;
    expect(renderToStaticMarkup(createElement(Footer))).toContain(`href="${href}"`);
  });

  it("its words have no long dash", () => {
    expect(JSON.stringify(CLAUDE_PAGE_WORDS)).not.toMatch(/[\u2013\u2014]/);
  });
});
