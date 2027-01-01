/* The website's phone menu sheet, as the server sends it (r1 PR #47): closed, it is not a modal pop-up, so the one
   pop-up scroll lock (app/globals.css html:has([aria-modal="true"]...)) does not stop the page from scrolling before
   the page's code has run, or when it never runs. */
import { describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { PrefsProvider } from "@/components/Prefs";
import { Nav } from "./Nav";

describe("website menu sheet in the server markup", () => {
  it("is not aria-modal while closed", () => {
    const html = renderToString(createElement(PrefsProvider, null, createElement(Nav)));
    const sheet = html.match(/<div[^>]*id="sheet"[^>]*>/)?.[0] ?? "";
    expect(sheet).toContain('role="dialog"');
    expect(sheet).not.toContain("aria-modal");
  });
});

describe("the orange link, \"Bastah in\"", () => {
  it("shows the three apps' names in turn in the header and the phone's menu, and is read as one steady name", () => {
    const html = renderToString(createElement(PrefsProvider, null, createElement(Nav)));
    const links = [...html.matchAll(/<a [^>]*data-new="true"[^>]*>.*?<\/a>/g)].map((m) => m[0]);
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect([...link.matchAll(/<bdi>([^<]+)<\/bdi>/g)].map((m) => m[1])).toEqual(["Claude", "ChatGPT", "Perplexity"]);
      expect(link.match(/data-turn="on"/g)).toHaveLength(1);
      const read = link.replace(/<span class="turn" aria-hidden="true">.*$/, "").replace(/<svg.*?<\/svg>|<!-- -->|<[^>]+>/g, "").trim();
      expect(["بسطة في مساعدك الذكي", "Bastah in AI apps"]).toContain(read);
    }
  });
});
