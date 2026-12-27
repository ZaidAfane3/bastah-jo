/* The page about Bastah in Claude (/solutions/claude) follows Diwan's switch (claude_connect): while it is off, its two
   addresses say "not found", and the footer and the sitemap leave it out. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar", on: false }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));
vi.mock("@/components/platformPublic", async (real) => {
  const m = await real<typeof import("../platformPublic")>();
  return { ...m, usePublicSettings: () => ({ ...m.publicSettings(), claude_connect: { on: page.on } }) };
});
vi.mock("@/server/settings", () => ({ readSetting: async () => ({ on: page.on }) }));
vi.mock("@/server/db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import ArPage from "@/app/solutions/claude/page";
import EnPage from "@/app/en/solutions/claude/page";
import sitemap from "@/app/sitemap";
import { Footer } from "@/components/Sections";
import { CLAUDE_PAGE_WORDS } from "./claudeContent";

beforeEach(() => Object.assign(page, { lang: "en", on: false }));

describe("the page about Bastah in Claude", () => {
  it("both addresses are there only while the switch is on", async () => {
    await expect(ArPage()).rejects.toThrow("not found");
    await expect(EnPage()).rejects.toThrow("not found");
    page.on = true;
    expect(await ArPage()).toBeTruthy();
    expect(await EnPage()).toBeTruthy();
  });

  it("the sitemap lists it in both languages only while it is on", async () => {
    const listed = async () => (await sitemap()).map((x) => x.url).filter((u) => u.endsWith("/solutions/claude"));
    expect(await listed()).toEqual([]);
    page.on = true;
    expect(await listed()).toEqual(["https://bastah.co/solutions/claude", "https://bastah.co/en/solutions/claude"]);
  });

  it.each([["en", "/en/solutions/claude"], ["ar", "/solutions/claude"]] as const)("%s: the footer leads to it only while it is on", (lang, href) => {
    page.lang = lang;
    const footer = () => renderToStaticMarkup(createElement(Footer));
    expect(footer()).toContain("/solutions/marketing");
    expect(footer()).not.toContain("/solutions/claude");
    page.on = true;
    expect(footer()).toContain(`href="${href}"`);
  });

  it("its words have no long dash", () => {
    expect(JSON.stringify(CLAUDE_PAGE_WORDS)).not.toMatch(/[\u2013\u2014]/);
  });
});
