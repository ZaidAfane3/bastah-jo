/* The year in the website's footer follows the calendar in Amman by itself, in both languages, in the HTML as sent. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { PageLangContext, PrefsProvider } from "./Prefs";
import { Footer } from "./Sections";

afterEach(() => vi.useRealTimers());
const line = (lang: "ar" | "en") =>
  /class="ftr__base"><span>([\s\S]*?)<\/span><span class="ftr__legal/.exec(renderToString(<PrefsProvider><PageLangContext.Provider value={lang}>{createElement(Footer)}</PageLangContext.Provider></PrefsProvider>))![1].replace(/<!-- -->|<[^>]+>/g, "");

describe("the footer's year", () => {
  it.each([
    /* midnight in Amman is 21:00 the evening before in UTC */
    ["2029-12-31T20:59:59Z", 2029],
    ["2029-12-31T21:00:00Z", 2030],
    ["2031-01-01T10:00:00Z", 2031],
  ])("at %s it is %i", (at, year) => {
    vi.useFakeTimers({ now: new Date(at) });
    expect(line("ar")).toBe(`© ${year} جميع الحقوق محفوظة لبسطة`);
    expect(line("en")).toBe(`© ${year} Bastah. All rights reserved.`);
  });

  it("every public page made ahead of time is made again within the hour", () => {
    const shows = (readdirSync("app", { recursive: true }) as string[])
      .map((f) => `app/${f.replaceAll("\\", "/")}`)
      .filter((f) => /\/page\.tsx$/.test(f) && existsSync(f) && !/^app\/(\(|diwan|\[slug\]|connect|invoice|return|unsubscribe)/.test(f));
    expect(shows.length).toBeGreaterThan(25);
    for (const f of shows) expect(readFileSync(f, "utf8"), f).toMatch(/export const revalidate = (3600|60);/);
  });
});
