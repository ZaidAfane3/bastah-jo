import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "ar" as "en" | "ar" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));

import { DrawnTitle } from "./Stall";
import { Experience, Headline, Industries } from "./Sections";
import { IndustriesPage, shuffled } from "./site/industries";
import { INDUSTRIES_PAGE, INDUSTRY_ORDER } from "./site/industriesContent";
import { SiteSkeleton } from "./site/SiteSkeleton";
import { HAPPY_ART } from "./stallArt";
import { CUSTOMER_ART, PLACES_EN, STALL_ART_EN } from "./stallArtEn";
import { INDUSTRY_THEMES, THEMES_PAGE } from "./site/themesContent";
import { DELIVERY_Q, SITE_DEFAULTS } from "./siteContent";

const css = (f: string) => fs.readFileSync(path.join(__dirname, f), "utf8");

/* The owner's two drawings (30 Dec 2026): the goods on the drawn cloth and «زبونك مبسوط» */
describe("the drawn sections", () => {
  it("each good leads to its industry's page, and the last link to all of them", () => {
    const links = (lang: "en" | "ar") => {
      page.lang = lang;
      const html = renderToStaticMarkup(createElement(Industries));
      expect(html).toContain("bst-goods");
      return [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    };
    const ar = links("ar");
    expect(ar.length).toBe(SITE_DEFAULTS.industries.items.length + 1);
    expect(ar.at(-1)).toMatch(/\/industries$/);
    /* the English shelf leads to the same pages in the same order */
    expect(ar).toEqual(links("en").map((l) => l.replace(/^\/en/, "")));
  });
  /* Owner, 1 Jan 2027: the stall is on the industries page too; there it starts on the clothes and never changes by itself */
  it("the industries page has the same stall in Arabic, without a link to itself, and the same line in English", () => {
    const html = (lang: "en" | "ar") => {
      page.lang = lang;
      return renderToStaticMarkup(createElement(IndustriesPage));
    };
    const ar = html("ar");
    expect(ar.match(/<h1/g)).toHaveLength(1);
    expect(ar.match(/class="bst-item"/g)).toHaveLength(SITE_DEFAULTS.industries.items.length);
    expect(ar).not.toContain("bst-goods__all");
    /* the themes page's own themes stand under it, in place of the industries' cards, with no price (owner, 2 Jan 2027) */
    expect(ar).not.toContain("inds--rows");
    expect(ar.match(/class="thp__card"/g)).toHaveLength(THEMES_PAGE.list.length);
    expect(ar).not.toContain("thp__price");
    /* a good picks on the page, and keeps the address of its industry's page */
    expect(ar.match(/<a class="bst-item" href="\/industries\/[a-z-]+"[^>]* role="button" aria-pressed="false"/g)).toHaveLength(INDUSTRY_ORDER.length);
    /* it stands in place of the page's title, under the breadcrumbs, and its own line is the title (owner, 2 Jan 2027) */
    expect(ar).toMatch(/<section class="phero pattern">(?:(?!<\/section>).)*<section class="bst-goods"[^>]*><h1 class="h2">/);
    expect(ar).not.toContain(INDUSTRIES_PAGE.headline.before.ar);
    const en = html("en");
    expect(en).not.toContain("bst-goods");
    expect(en).toContain(SITE_DEFAULTS.industries.title.before.en);
    expect(en.match(/<h1/g)).toHaveLength(1);
    expect(en).toContain(INDUSTRIES_PAGE.headline.before.en);
    /* its loading screen keeps the same places */
    const wait = () => renderToStaticMarkup(createElement(SiteSkeleton, { page: "/industries" }));
    expect(wait()).not.toContain("bst-goods");
    expect(wait()).toContain(SITE_DEFAULTS.industries.title.before.en);
    page.lang = "ar";
    expect(wait()).toContain("bst-goods__stall");
    expect(wait().match(/<h1/g)).toHaveLength(1);
    expect(wait()).not.toContain(INDUSTRIES_PAGE.headline.before.ar);
  });
  it("the English shelf carries the Arabic drawing's seven goods, moved and not redrawn", () => {
    expect(PLACES_EN).toHaveLength(SITE_DEFAULTS.industries.items.length);
    expect(STALL_ART_EN.match(/class="bst-drop/g)).toHaveLength(PLACES_EN.length);
    expect(STALL_ART_EN.match(/<svg/g)).toHaveLength(1);
    expect(STALL_ART_EN.endsWith("</svg>")).toBe(true);
  });
  it("«زبونك مبســـــوط» is whole without the script: every letter already stands in its place, and only the ب is purple", () => {
    for (const id of ["Z", "T2", "S", "B2", "M", "W", "P1", "P2"]) expect(HAPPY_ART, id).toMatch(new RegExp(`data-l="${id}" transform="translate\\(`));
    expect([...HAPPY_ART.matchAll(/data-l="(\w+)"[^>]*fill="#6D33D6"/g)].map((m) => m[1])).toEqual(["B2"]);
  });
  /* Owner, 1 Jan 2027: the word is whole first and then opens; «بســطة» no longer turns into it */
  it("both titles start as one whole word: the line starts short and what stands after it starts beside the letter before it", () => {
    for (const art of [HAPPY_ART, CUSTOMER_ART]) {
      const line = art.match(/<rect class="bst-word__line"[^>]*>/)?.[0] ?? "";
      const n = (name: string) => Number(line.match(new RegExp(` ${name}="([-\\d.]+)"`))?.[1]);
      const from = Number(art.match(/class="bst-word__end" data-from="([-\d.]+)"/)?.[1]);
      /* how far the end goes is how much the line grows, to a hair: no gap opens between them */
      expect(Math.abs(Math.abs(from) - n("width") * (1 - n("data-from")))).toBeLessThan(2);
      expect(n("data-from")).toBeLessThan(0.35);
      expect(art.match(/class="bst-word__say"/g)).toHaveLength(1);
    }
    for (const gone of ["H", "T1", "B1"]) expect(HAPPY_ART).not.toContain(`data-l="${gone}"`);
  });
  /* The scripts read the texts and the direction once. Without this, switching to English left the Arabic line under the shelf */
  it("start again in the other language when the visitor switches", () => {
    expect([...css("Stall.tsx").matchAll(/return \(\) => s\.stop\(\);\s*(?:\/\*[^]*?\*\/\s*)?\}, \[([^\]]*)\]/g)].map((m) => m[1])).toEqual(["turns, english", "english"]);
  });
  it("every industry has themes to show when it is picked, and the mixed order loses none", () => {
    for (const slug of INDUSTRY_ORDER) expect(INDUSTRY_THEMES[slug].length, slug).toBeGreaterThan(0);
    expect(shuffled(THEMES_PAGE.list).sort()).toEqual([...THEMES_PAGE.list].sort());
    expect(shuffled([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
    expect(THEMES_PAGE.list[0]).toBe("atyab");
  });
  it("only the home page's stall goes on to the next good by itself", () => {
    expect(css("Sections.tsx")).toContain("turns={!here}");
    expect(css("Stall.tsx")).toContain("startStall(ref.current, turns)");
    expect(css("stallMotion.js")).toMatch(/function next\([^)]*\)\{\s*clearTimeout\(turn\);if\(still\|\|!turns/);
  });
  it("the big words are read once, as one heading", () => {
    const html = renderToStaticMarkup(createElement(DrawnTitle, { title: "زبونك مبسوط" }));
    expect(html.match(/<h2/g)?.length).toBe(1);
    expect(html).toContain('<span class="bst-sr">زبونك مبسوط</span>');
  });
  /* Owner, 1 Jan 2027: the drawn heading belongs to the phone's row, above its words, not in a band of its own */
  it("the drawn heading opens the words beside the buying phone, in both languages", () => {
    const first = (lang: "en" | "ar") => {
      page.lang = lang;
      const html = renderToStaticMarkup(createElement(Experience));
      expect(html).toMatch(/^<section[^>]* id="payments"/);
      expect(html.match(/<h2/g)?.length).toBe(3);
      return html.slice(0, html.indexOf('class="row__media"'));
    };
    const ar = first("ar");
    expect(ar).toMatch(/<div class="row"><div data-rv="r"><h2 class="bst-mabsut">/);
    expect(ar.indexOf("bst-mabsut")).toBeLessThan(ar.indexOf("eyebrow"));
    expect(ar.match(/<h2/g)?.length).toBe(1);
    const en = first("en");
    expect(en).toMatch(/<div class="row"><div data-rv="r"><h2 class="bst-mabsut">/);
    expect(en).toContain("A happy customer, from first tap to doorstep.</span>");
    expect(en.match(/<h2/g)?.length).toBe(1);
  });
});

/* Owner, 1 Jan 2027: Arabic headings come in cut, word after word. Arabic letters are joined, so a word is never split */
describe("the headings' words", () => {
  const draw = (lang: "en" | "ar", before: string, highlight: string, after: string) => {
    page.lang = lang;
    return renderToStaticMarkup(createElement(Headline, { h: { before, highlight, after } }));
  };
  it("are whole in Arabic, each with its full stop, and read as the same text", () => {
    const html = draw("ar", "ابسط بضاعتك، ومتجرك\u00a0", "مفتوح", ".");
    expect(html.match(/class="slice"/g)).toHaveLength(3);
    expect(html.replace(/<[^>]+>/g, "")).toBe("ابسط بضاعتك، ومتجرك\u00a0مفتوح.");
    /* the stretched word is whole too (Stretch.tsx), and the full stop is in the same slice */
    expect(html).toContain('<span class="calli"><span class="kash" data-w="مفتـــوح"><span>مفتوح</span></span></span>.</span>');
  });
  it("keep two coloured words together", () => {
    const html = draw("ar", "من المتجر حتى", "باب البيت", ".");
    expect(html.replace(/<[^>]+>/g, "")).toBe("من المتجر حتى باب البيت.");
    expect(html.match(/class="calli-run"/g)).toHaveLength(1);
  });
  it("are untouched in English", () => {
    expect(draw("en", "You're", "open", ".")).toBe('You&#x27;re <span class="calli">open</span>.');
  });
  it("move only where motion is welcome", () => {
    const [before, after] = css("home.css").split(/@media screen and \(prefers-reduced-motion:no-preference\)\{\s*html:not\(\[lang=en\]\)/);
    expect(after).toContain("animation:slice");
    expect(before).not.toContain("animation:slice");
  });
});

/* Owner, 30 Dec 2026: the light goes behind the cards and words, so it is painted by the backgrounds, never by a layer of its own */
it("the soft light behind the mouse draws nothing over the page", () => {
  expect(css("CursorGlow.tsx")).toMatch(/return null;/);
  expect(css("home.css")).toMatch(/var\(--light-x,-600px\)/);
  /* a browser that doesn't know the light keeps the skies behind white titles: every use has its own start */
  for (const f of ["home.css", "legal.css", "site/pricing.css"]) expect(css(f), f).not.toMatch(/var\(--light(-[xy])?\)/);
  /* barely there (owner, 1 Jan 2027: too bright on the FAQ), from the one place that sets it */
  expect(Number(/\[data-soft-lit\]\{--light:([\d.]+)\}/.exec(css("home.css"))?.[1])).toBeLessThanOrEqual(0.4);
  /* a shorthand here would take the light away again */
  expect(css("legal.css")).toMatch(/\.lp \.lgl \{[^}]*background-color:/);
});

it("the drawn stall fits a desktop whole, and waits unseen without keeping the keyboard from its links", () => {
  expect(css("stall.css")).toMatch(/@media\(max-width:999px\)\{\.bst-goods__stall\{min-width:1120px\}\}/);
  expect(css("stall.css").match(/min-width:1120px/g)).toHaveLength(1);
  expect(css("stallMotion.js")).not.toContain("walk.style.visibility");
});

/* Owner, 2 Jan 2027: on an iPhone the row didn't slide, so only the first two goods could be seen. Safari doesn't slide a box with
   "pointer-events:none", and Chrome does, so no check in Chrome shows it */
it("a finger slides the stall where it is wider than the screen", () => {
  const narrow = /@media\(max-width:999px\)\{\.bst-goods__walk\{([^}]*)\}/.exec(css("stall.css"));
  expect(narrow?.[1]).toContain("pointer-events:auto");
  /* after the see-through one, or that one wins */
  expect(narrow!.index).toBeGreaterThan(css("stall.css").indexOf("pointer-events:none"));
});

it("no page of the website sets a heading's size by hand, so all follow the same sizes", () => {
  for (const f of fs.readdirSync(path.join(__dirname, "site")).filter((x) => x.endsWith(".tsx") && !x.includes(".test."))) expect(css(`site/${f}`), f).not.toMatch(/<h[12][^>]*(fontSize|WIDE)/);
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
  expect(DELIVERY_Q.a.ar.endsWith("من لوحة التحكم.")).toBe(true);
  expect(DELIVERY_Q.a.en.endsWith("from your dashboard.")).toBe(true);
});
