/* What the website says about Claude: the landing page's "Start with your agent" button, the pricing page's line and the FAQ's question, in both languages. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));

import { AGENT_WORDS, AgentButton, PromptByHand } from "./AgentButton";
import { AGENT_PROMPT, CLAUDE_STAR, SHOW_CLAUDE_ICON } from "./claudeConnect";
import { FaqPage } from "./site/faq";
import { CLAUDE_Q } from "./site/faqContent";
import { PricingSky } from "./site/pricing";
import { PLANS_DEFAULT } from "./plans";
import { PLANS, pointsOf } from "./site/pricingContent";

const button = () => renderToStaticMarkup(createElement(AgentButton));
beforeEach(() => void (page.lang = "en"));

describe("the button", () => {
  it.each(["en", "ar"] as const)("%s: one steady name, the three texts and a place for the result", (lang) => {
    page.lang = lang;
    const w = AGENT_WORDS[lang];
    const html = button();
    expect(html).toContain(`aria-label="${w.rest}: ${w.go}"`);
    expect(html.includes(CLAUDE_STAR)).toBe(SHOW_CLAUDE_ICON);
    for (const t of [w.rest, w.go, w.copied]) expect(html).toContain(t);
    expect(html).toMatch(/<span role="status"[^>]*><\/span>/);
    expect(html).not.toContain(AGENT_PROMPT[lang].slice(0, 20));
    expect(renderToStaticMarkup(createElement(PromptByHand, { lang }))).toContain(AGENT_PROMPT[lang]);
  });
});

describe("the pricing page and the FAQ", () => {
  it.each([["en", "Ask Claude about your store"], ["ar", "اسأل Claude عن متجرك"]] as const)("%s: Launch has the line, as something there now", (lang, line) => {
    page.lang = lang;
    expect(PLANS.filter((p) => pointsOf(p, PLANS_DEFAULT).some((x) => x.text[lang] === line)).map((p) => p.id)).toEqual(["growth"]);
    expect(renderToStaticMarkup(createElement(PricingSky))).toContain(`${line}</li>`);
  });

  it("the question is asked", () => {
    expect(renderToStaticMarkup(createElement(FaqPage))).toContain(CLAUDE_Q.q.en);
  });
});
