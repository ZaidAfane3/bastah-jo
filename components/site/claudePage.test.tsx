/* The page about Bastah in Claude, ChatGPT and Perplexity (/solutions/claude): its two addresses, the footer, the sitemap,
   how each app is connected, and that no page of the website still says only Claude works. */
import { readFileSync } from "node:fs";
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
import { AI_APP_IDS, AI_APP_SETUP, AI_APPS } from "@/components/aiApps";
import { MCP_ADDRESS } from "@/components/claudeConnect";
import { LEGAL_DOCS } from "@/components/legalContent";
import { FEATURE_NAMES, PLANS_DEFAULT } from "@/components/plans";
import { Footer } from "@/components/Sections";
import { ConnectSteps } from "./claude";
import { CLAUDE_META, CLAUDE_PAGE_WORDS } from "./claudeContent";
import { CLAUDE_Q } from "./faqContent";
import { PLANS } from "./pricingContent";

beforeEach(() => void (page.lang = "en"));

describe("the page about the AI apps", () => {
  it("both addresses are there", () => {
    expect(ArPage()).toBeTruthy();
    expect(EnPage()).toBeTruthy();
  });

  it("the sitemap lists it in both languages", () => {
    expect(arabicPages()).toContain("https://bastah.co/solutions/claude");
    expect(englishPages()).toContain("https://bastah.co/en/solutions/claude");
  });

  it.each([["en", "/en/solutions/claude"], ["ar", "/solutions/claude"]] as const)("%s: the footer leads to it", (lang, href) => {
    page.lang = lang;
    expect(renderToStaticMarkup(createElement(Footer))).toContain(`href="${href}"`);
  });

  it("its words have no long dash", () => {
    expect(JSON.stringify(CLAUDE_PAGE_WORDS)).not.toMatch(/[\u2013\u2014]/);
  });

  it.each(["en", "ar"] as const)("%s: how to connect each app, Claude's first, with one tab stop", (lang) => {
    page.lang = lang;
    const html = renderToStaticMarkup(createElement(ConnectSteps));
    const text = html.replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'");
    expect([html.match(/role="tab"/g)?.length, html.match(/aria-selected="true"/g)?.length, html.match(/role="tabpanel"/g)?.length, html.match(/ hidden=""/g)?.length]).toEqual([3, 1, 3, 2]);
    expect(html.match(/<span[^>]*role="tab"[^>]*tabindex="0"/g)).toHaveLength(1);
    for (const s of CLAUDE_PAGE_WORDS.connect.claude) expect(text).toContain(s[lang]);
    for (const { steps, plans, open } of Object.values(AI_APP_SETUP)) {
      for (const s of [...steps[lang], plans[lang]]) expect(text).toContain(s);
      expect(html).toContain(`href="${open}"`);
    }
    expect(text.split(MCP_ADDRESS)).toHaveLength(3);
  });
});

describe("wherever the website names the apps it works with", () => {
  const names = AI_APP_IDS.map((id) => AI_APPS[id].name);
  const lines = PLANS.flatMap((p) => p.points).filter((x) => x.feature === "claudeConnect");
  const said = [CLAUDE_META.title, CLAUDE_META.description, CLAUDE_Q.q, FEATURE_NAMES.claudeConnect, ...lines.map((x) => x.text(PLANS_DEFAULT))];

  it.each(["en", "ar"] as const)("%s: it names all three", (lang) => {
    expect(said).toHaveLength(5);
    for (const s of said) for (const n of names) expect(s[lang]).toContain(n);
    const ai = JSON.stringify(LEGAL_DOCS).match(lang === "en" ? /An AI app the merchant connects[^"]+/ : /تطبيق ذكاء اصطناعي يربطه التاجر[^"]+/)?.[0];
    for (const n of names) expect(ai).toContain(n);
  });

  it("llms.txt too, with the plans ChatGPT's own page names", () => {
    const lines = readFileSync("public/llms.txt", "utf8").split("\n").filter((l) => l.includes("Claude"));
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) for (const n of names) expect(l).toContain(n);
    for (const plan of ["Business", "Enterprise", "Edu"]) {
      expect(AI_APP_SETUP.chatgpt.plans.en).toContain(plan);
      expect(lines[0]).toContain(plan);
    }
  });
});
