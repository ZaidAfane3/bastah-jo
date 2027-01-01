/* Every link on an English page of the website opens in English, also for a visitor whose saved language is Arabic: a page of
   the site, sign-up, log-in and the legal pages at their /en address, and the rest of the app (the demo, a theme's demo
   store), which has one address for both languages, with ?lang=en. They opened in Arabic (language check, 1 Jan 2027). */
import { readdirSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server.edge";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/pricing",
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  useServerInsertedHTML: () => {},
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/server/db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { MaintenancePage } from "@/components/MaintenancePage";
import { PageLangContext, PrefsProvider } from "@/components/Prefs";
import { MissingPage } from "@/components/StoreNotice";
import { YourStorePage } from "@/components/YourStore";
import { appInLang, inLang } from "./sitePages";

const root = path.join(__dirname, "../..");
const pages = (readdirSync(path.join(root, "app/en"), { recursive: true }) as string[]).filter((f) => path.basename(f) === "page.tsx").map((f) => f.replace(/\\/g, "/"));
const hrefs = async (drawn: ReactNode, lang: "ar" | "en" = "en") => {
  const sent = await renderToReadableStream(createElement(PrefsProvider, null, createElement(PageLangContext.Provider, { value: lang }, drawn)));
  await sent.allReady;
  return [...new Set([...(await new Response(sent).text()).matchAll(/<a [^>]*?href="(\/[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))];
};
/* (the language link itself leads to the Arabic page) */
const arabicLink = (h: string) => /[?&]lang=ar/.test(h);
const inEnglish = (h: string) => /^\/en(\/|[?#]|$)/.test(h) || /[?&]lang=en(&|#|$)/.test(h);

describe("links on the website's English pages", () => {
  it("finds the pages", () => expect(pages.length).toBeGreaterThan(8));
  it.each(pages)("app/en/%s: each opens in English", async (file) => {
    const mod = (await import(path.join(root, "app/en", file))) as { default: (p: object) => ReactNode | Promise<ReactNode>; generateStaticParams?: () => { slug: string }[] };
    for (const params of mod.generateStaticParams?.() ?? [{}]) {
      const links = await hrefs(await mod.default({ params: Promise.resolve(params) }));
      expect(links.some((h) => h.startsWith("/en/signup"))).toBe(true);
      expect(links.filter((h) => !inEnglish(h) && !arabicLink(h) && h !== "/llms.txt" /* one file in both languages */)).toEqual([]);
    }
  }, 30_000);
  it.each([
    ["the page about the store's address", <YourStorePage />],
    ["the page of a store that doesn't exist", <MissingPage kind="store" />],
    ["the page of a store closed for now", <MaintenancePage lang="en" name="Oud" message="" />],
  ])("%s: sign-up opens in English", async (_, el) => {
    const into = (await hrefs(el)).filter((h) => /^(\/en)?\/signup/.test(h));
    expect(into.length).toBeGreaterThan(0);
    expect(into.filter((h) => !inEnglish(h))).toEqual([]);
  });
  it("an Arabic page's links stay as they were", async () => {
    const Page = ((await import("@/app/pricing/page")) as { default: () => ReactNode }).default;
    const links = await hrefs(Page(), "ar");
    expect(links).toEqual(expect.arrayContaining(["/signup", "/signup?tab=login", "/demo"]));
    /* (but for the language link) */
    expect(links.filter((h) => h.includes("lang=en"))).toEqual([]);
  });
});

describe("the address of a link in English", () => {
  it.each([
    ["/signup", "/en/signup"],
    ["/signup?tab=login", "/en/signup?tab=login"],
    ["/privacy", "/en/privacy"],
    ["/demo?lang=en", "/demo?lang=en"],
    ["/settings#plan", "/settings?lang=en#plan"],
    ["/terms?a=1#returns", "/en/terms?a=1#returns"],
    ["/pricing?a=1#growth", "/en/pricing?a=1#growth"],
    ["/some-store", "/some-store"],
    ["#faq", "#faq"],
    ["https://x.test/signup", "https://x.test/signup"],
  ])("%s → %s", (from, to) => {
    expect(inLang(from, "en")).toBe(to);
    expect(inLang(from, "ar")).toBe(from);
  });
  it("only the app's own pages are marked where the site's words are read", () => {
    expect(appInLang("/pricing", "en")).toBe("/pricing");
    expect(appInLang("/demo", "en")).toBe("/demo?lang=en");
  });
});
