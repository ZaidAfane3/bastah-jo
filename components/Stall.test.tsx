import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "ar" as "en" | "ar" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));

import { HappyWord } from "./Stall";
import { Industries } from "./Sections";
import { DELIVERY_Q, SITE_DEFAULTS } from "./siteContent";

const css = (f: string) => fs.readFileSync(path.join(__dirname, f), "utf8");

/* The owner's two drawings (30 Dec 2026): the goods on the drawn cloth and «زبونك مبسوط» */
describe("the drawn sections", () => {
  it("each good leads to its industry's page, and the last link to all of them", () => {
    const links = (lang: "en" | "ar") => {
      page.lang = lang;
      const html = renderToStaticMarkup(createElement(Industries));
      expect(html.includes("bst-goods")).toBe(lang === "ar");
      return [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    };
    const ar = links("ar");
    expect(ar.length).toBe(SITE_DEFAULTS.industries.items.length + 1);
    expect(ar.at(-1)).toMatch(/\/industries$/);
    /* the English cards lead to the same pages in the same order */
    expect(ar).toEqual(links("en").map((l) => l.replace(/^\/en/, "")));
  });
  it("the big words are read once, as one heading", () => {
    const html = renderToStaticMarkup(createElement(HappyWord, { id: "payments", title: "زبونك مبسوط" }));
    expect(html.match(/<h2/g)?.length).toBe(1);
    expect(html).toContain('<span class="bst-sr">زبونك مبسوط</span>');
  });
});

/* Owner, 30 Dec 2026: the light goes behind the cards and words, so it is painted by the backgrounds, never by a layer of its own */
it("the soft light behind the mouse draws nothing over the page", () => {
  expect(css("CursorGlow.tsx")).toMatch(/return null;/);
  expect(css("home.css")).toMatch(/var\(--light-x\)/);
});

/* Owner, 30 Dec 2026: "the size of everything is so big": the headings stay moderate on a laptop */
it("the website's headings stay moderate", () => {
  const top = (s: string, sel: string) => Number(new RegExp(`\\.lp \\.${sel}\\{[^}]*font-size:clamp\\([^,]+,[^,]+,(\\d+)px\\)`).exec(s)?.[1]);
  expect(top(css("home.css"), "display")).toBeLessThanOrEqual(60);
  expect(top(css("home.css"), "h2")).toBeLessThanOrEqual(40);
  /* narrow enough for its two halves to stay one above the other */
  expect(css("home.css")).toMatch(/\.hero__copy \.display\{max-width:10\.6em/);
});

/* The unfinished note the owner took out (30 Dec 2026) */
it("the delivery answer ends without a note still to confirm", () => {
  expect(DELIVERY_Q).not.toHaveProperty("pending");
  expect(DELIVERY_Q.a.ar.endsWith("حتى باب البيت.")).toBe(true);
  expect(DELIVERY_Q.a.en.endsWith("to the doorstep.")).toBe(true);
});
