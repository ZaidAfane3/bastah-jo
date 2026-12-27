/* What the website says about Claude follows Diwan's switch (claude_connect): the landing page's "Start with your agent"
   button, the pricing page's line and the FAQ's question, in both languages. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar", on: false, heard: true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));
vi.mock("./platformPublic", async (real) => {
  const m = await real<typeof import("./platformPublic")>();
  return { ...m, usePublicSettings: () => ({ ...m.publicSettings(), claude_connect: { on: page.on } }), useSettingsHeard: () => page.heard };
});

import { AGENT_WORDS, AgentButton, PromptByHand } from "./AgentButton";
import { AGENT_PROMPT } from "./claudeConnect";
import { ClaudeSeed } from "./ClaudeSeed";
import { FaqPage } from "./site/faq";
import { CLAUDE_Q } from "./site/faqContent";
import { PricingSky } from "./site/pricing";
import { PLANS } from "./site/pricingContent";

const button = (seed = false) => renderToStaticMarkup(createElement(ClaudeSeed, { on: seed, children: createElement(AgentButton) }));
beforeEach(() => Object.assign(page, { lang: "en", on: false, heard: true }));

describe("the button", () => {
  it("is there only while the switch is on", () => {
    expect(button(true)).toBe("");
    page.on = true;
    expect(button()).toContain("<button");
  });

  it("follows the server's reading until the browser has its own", () => {
    page.heard = false;
    expect(button(true)).toContain("<button");
    page.on = true;
    expect(button(false)).toBe("");
  });

  it.each(["en", "ar"] as const)("%s: one steady name, the three texts and a place for the result", (lang) => {
    Object.assign(page, { lang, on: true });
    const w = AGENT_WORDS[lang];
    const html = button();
    expect(html).toContain(`aria-label="${w.rest}: ${w.go}"`);
    for (const t of [w.rest, w.go, w.copied]) expect(html).toContain(t);
    expect(html).toMatch(/<span role="status"[^>]*><\/span>/);
    expect(html).not.toContain(AGENT_PROMPT[lang].slice(0, 20));
    expect(renderToStaticMarkup(createElement(PromptByHand, { lang }))).toContain(AGENT_PROMPT[lang]);
  });
});

describe("the pricing page and the FAQ", () => {
  it.each([["en", "Ask Claude about your store", "(soon)"], ["ar", "اسأل Claude عن متجرك", "(قريبًا)"]] as const)("%s: Growth has the line, with %s only while it is off", (lang, line, soon) => {
    page.lang = lang;
    expect(PLANS.filter((p) => p.points.some((x) => x.text[lang] === line)).map((p) => p.id)).toEqual(["growth"]);
    const sky = () => renderToStaticMarkup(createElement(PricingSky));
    expect(sky()).toContain(`${line} ${soon}</li>`);
    page.on = true;
    expect(sky()).toContain(`${line}</li>`);
  });

  it("the question is asked only while it is on", () => {
    const faq = () => renderToStaticMarkup(createElement(FaqPage));
    expect(faq()).not.toContain(CLAUDE_Q.q.en);
    page.on = true;
    expect(faq()).toContain(CLAUDE_Q.q.en);
  });
});
