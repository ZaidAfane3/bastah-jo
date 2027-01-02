import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { homeJsonLd } from "./jsonLd";
import { SKILL_GUIDE } from "./skillGuide";
import { supportLinks } from "./supportLinks";
import { SupportSeed } from "./SupportSeed";
import { WHATSAPP_WORDS, WhatsAppButton } from "./WhatsAppButton";

const page = { lang: "en" as "en" | "ar" };
vi.mock("./useSiteContent", () => ({ useSiteLang: () => page.lang }));
beforeEach(() => void (page.lang = "en"));

const own = SETTING_DEFAULTS.support_contact;
const CHAT = "https://wa.me/962795995324";
const draw = (whatsapp: string) => renderToStaticMarkup(createElement(SupportSeed, { value: { ...own, whatsapp }, children: createElement(WhatsAppButton) }));

describe("Bastah's number, for WhatsApp only", () => {
  it("opens a chat and offers no call", () => {
    expect(supportLinks({ support_contact: own })).toMatchObject({ whatsapp: CHAT, phone: "", tel: "" });
  });
  it.each(["en", "ar"] as const)("%s: the button says what it does and opens the chat", (lang) => {
    page.lang = lang;
    expect(draw(own.whatsapp)).toContain(`href="${CHAT}"`);
    expect(draw(own.whatsapp)).toContain(`aria-label="${WHATSAPP_WORDS[lang]}"`);
  });
  it("follows the number set in Diwan, and goes when there is none", () => {
    expect(draw("0790000000")).toContain("https://wa.me/962790000000");
    expect(draw("")).toBe("");
  });
  it("is what search engines and AI apps read too", () => {
    expect(JSON.stringify(homeJsonLd(own.email, "en", undefined, CHAT))).toContain(`"url":"${CHAT}"`);
    expect(JSON.stringify(homeJsonLd(own.email))).not.toContain("wa.me");
    expect(SKILL_GUIDE).toContain(own.whatsapp);
    expect(readFileSync("public/llms.txt", "utf8")).toContain(CHAT);
  });
  it("stays still for who asked for less motion", () => {
    expect(readFileSync("components/whatsappButton.css", "utf8")).toMatch(/prefers-reduced-motion:reduce\)\{\.lp \.wa,\.lp \.wa__ic::before\{animation:none\}/);
  });
});
