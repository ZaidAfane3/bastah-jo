/* The animated chat of the page about Claude: what the server sends (the empty window, one button, one sentence for screen
   readers), and what the story may say: questions Bastah in Claude can answer, true to its own numbers. */
import { existsSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar" }));
vi.mock("@/components/useSiteContent", () => ({ useSiteLang: () => page.lang }));

import { ClaudeChat } from "./ClaudeChat";
import { haqibaProducts } from "@/components/storefront/haqibaTheme";
import { CHAT_BAGS, CHAT_PICTURES, CHAT_STORY, CHAT_WORDS } from "./claudeChatStory";
import { CLAUDE_ICON, CLAUDE_STAR, SHOW_CLAUDE_ICON } from "@/components/claudeConnect";

const html = (lang: "en" | "ar") => {
  page.lang = lang;
  return renderToStaticMarkup(createElement(ClaudeChat));
};

describe("what the server sends", () => {
  it.each([["en", "ltr"], ["ar", "rtl"]] as const)("%s: the empty window, hidden from screen readers, with one sentence in its place", (lang, dir) => {
    const out = html(lang);
    expect(out).toContain(`class="chat" dir="${dir}"`);
    expect(out).toContain('class="chat__window is-empty" aria-hidden="true"');
    expect(out).toContain('class="chat__list"></div>');
    for (const w of [CHAT_WORDS.hello, CHAT_WORDS.ask]) expect(out).toContain(w[lang]);
    expect(out).toContain('<p class="sr-only">');
    expect(out).not.toContain(CHAT_STORY[0].question[lang]);
  });

  it.each(["en", "ar"] as const)("%s: pause is the only thing that can be pressed", (lang) => {
    const out = html(lang);
    expect(out.match(/<(button|a|input|textarea)\b/g)).toEqual(["<button"]);
    expect(out).toContain(`aria-label="${CHAT_WORDS.pause[lang]}"`);
  });

  it("shows Claude's icon only while its setting is on, and the file is there", () => {
    expect(html("en").includes(CLAUDE_ICON)).toBe(SHOW_CLAUDE_ICON);
    for (const file of [CLAUDE_ICON, CLAUDE_STAR]) expect(existsSync(`public${file}`), file).toBe(true);
  });
});

describe("the story", () => {
  it("asks only what can be answered by reading the store", () => {
    expect(CHAT_STORY.map((t) => t.step.en)).toEqual(["Searching your products", "Searching your sales", "Searching your stock"]);
  });

  it("says the numbers its pictures show", () => {
    const said = (i: number) => CHAT_STORY[i].answer.say.map((w) => w.text.en).join("");
    const [best, , stock] = CHAT_STORY.map((t) => t.answer);
    if (best.form !== "best" || stock.form !== "stock") throw new Error("another form");
    expect(said(0)).toBe(`The burgundy bag. You sold ${Math.max(...best.items.map((i) => i.sold))}.`);
    expect(said(2)).toBe(`The gold zip backpack. Only ${stock.items[0].left} left.`);
  });

  it("sells the Haqiba theme's bags, at the theme's prices", () => {
    for (const lang of ["en", "ar"] as const) {
      const sold = haqibaProducts(lang);
      for (const { name, price, photo } of Object.values(CHAT_BAGS)) expect(sold.find((p) => p.name === name[lang]), name[lang]).toMatchObject({ price, image: photo.replace(".w480.webp", ".jpg") });
    }
    const today = CHAT_STORY[1].answer;
    if (today.form !== "total") throw new Error("another form");
    expect(today.from.reduce((sum, f) => sum + f.count * f.bag.price, 0)).toBe(today.total);
  });

  it("has both languages, and no long dashes", () => {
    const words = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(words) : []);
    for (const w of words([CHAT_STORY, CHAT_WORDS])) {
      expect(w.trim()).not.toBe("");
      expect(w).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("has its pictures", () => {
    for (const file of CHAT_PICTURES) expect(existsSync(path.join(process.cwd(), "public", file)), file).toBe(true);
  });
});
