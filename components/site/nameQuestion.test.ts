/* The FAQ's question about a store name: its last words are a link to the page that checks it, in the page's language,
   and the structured data has the whole answer (owner, 1 Jan 2027) */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PageLangContext, PrefsProvider } from "@/components/Prefs";
import { FAQ_ALL, NAME_Q } from "./faqContent";
import { FaqPage } from "./faq";
import { pageLinks } from "./pageLinks";

vi.mock("next/navigation", () => ({ usePathname: () => "/faq", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

it.each([
  ["ar", "اكتب الاسم ونخبرك فورًا إن كان متاحًا. ", "جرّب اسم متجرك.", "/your-store"],
  ["en", "Type the name and we&#x27;ll tell you right away. ", "Try your store name.", "/en/your-store"],
] as const)("%s: the answer ends with the link", (lang, before, words, href) => {
  const html = renderToStaticMarkup(createElement(PrefsProvider, null, createElement(PageLangContext.Provider, { value: lang }, createElement(FaqPage))));
  expect(html).toContain(`<div class="ans">${before}<a href="${href}">${words}</a></div>`);
  expect(FAQ_ALL).toContain(NAME_Q);
  expect(NAME_Q.a[lang].endsWith(words)).toBe(true);
});
it("the store design page leads to it too", () => {
  expect(pageLinks("/solutions/store-design")).toContainEqual({ label: { en: "Try your store name", ar: "جرّب اسم متجرك" }, href: "/your-store" });
});
