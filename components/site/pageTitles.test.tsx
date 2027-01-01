/* Every public page's title (owner, 1 Jan 2027): what it is about, then our name; one of its own; the same when the page
   is sent, when it is open and when its link is shared. */
import { createElement } from "react";
import type { Metadata } from "next";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "ar" as "en" | "ar", path: "/", tab: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => page.path,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));
vi.mock("@/components/pageTitle", () => ({ usePageTitle: (t: string) => void (page.tab = t) }));
vi.mock("@/server/db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { LegalPage } from "@/components/LegalPage";
import { SiteMeta } from "@/components/useSiteContent";
import { YourStorePage } from "@/components/YourStore";
import { SitePageHead } from "./SitePageHead";
import { enPath, SITE_PAGES } from "./sitePages";

type PageFile = { metadata?: Metadata; generateMetadata?: (p: { params: Promise<{ slug: string }> }) => Promise<Metadata>; default: (p: { params: Promise<{ slug: string }> }) => unknown };
const files = import.meta.glob<PageFile>(["/app/**/page.tsx", "!/app/(merchant)/**", "!/app/diwan/**", "!/app/[[]slug]/**"]);

/** A website address's page file, with the post or the industry it is asked for */
async function open(address: string) {
  const slug = address.split("/").pop() ?? "";
  const own = files[`/app${address === "/" ? "" : address}/page.tsx`];
  const file = await (own ?? files[`/app${address.slice(0, address.lastIndexOf("/"))}/[slug]/page.tsx`])();
  const props = { params: Promise.resolve({ slug }) };
  return { file, props, meta: file.metadata ?? (await file.generateMetadata?.(props)) ?? {} };
}

/* one page each in both languages, sent in Arabic: their English title is only in the open page */
const ONE_ADDRESS = { "/privacy": () => createElement(LegalPage, { kind: "privacy" }), "/terms": () => createElement(LegalPage, { kind: "terms" }), "/your-store": () => createElement(YourStorePage) };

const paths = ["/", ...SITE_PAGES.map((p) => p.path)];
const addresses = [...paths.map((p) => [p, "ar"] as const), ...paths.map((p) => [enPath(p), "en"] as const)];
const brand = { ar: " | بسطة", en: " | Bastah" };

/** The title the open page puts in the tab */
async function tabOf(address: string, lang: "ar" | "en") {
  Object.assign(page, { lang, path: address, tab: "" });
  const one = ONE_ADDRESS[address as keyof typeof ONE_ADDRESS];
  if (one) renderToStaticMarkup(one());
  else if (address === "/" || address === "/en") renderToStaticMarkup(createElement(SiteMeta));
  else {
    const { file, props } = await open(address);
    const el = (await file.default(props)) as { props: { title: { ar: string; en: string }; description: { ar: string; en: string } } };
    renderToStaticMarkup(createElement(SitePageHead, { name: el.props.title, description: el.props.description }));
  }
  return page.tab;
}

beforeEach(() => void Object.assign(page, { lang: "ar", path: "/", tab: "" }));

describe("the public pages' titles", () => {
  it.each([...addresses, ...Object.keys(ONE_ADDRESS).map((p) => [p, "ar"] as const)])("%s (%s): sent, open and shared with one title, our name last", async (address, lang) => {
    const { meta } = await open(address);
    const title = meta.title as string;
    expect(title.endsWith(brand[lang])).toBe(true);
    expect(title.match(/\|/g)).toHaveLength(1);
    expect(meta.openGraph?.title).toBe(title);
    expect(meta.twitter?.title).toBe(title);
    expect(await tabOf(address, lang)).toBe(title);
  });

  it.each(["ar", "en"] as const)("%s: every title is unique and under 60 letters", async (lang) => {
    const all = [...addresses.filter((a) => a[1] === lang).map((a) => a[0]), ...Object.keys(ONE_ADDRESS)];
    const titles: string[] = [];
    for (const a of all) titles.push(await tabOf(a, lang));
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.every((t) => t.endsWith(brand[lang]))).toBe(true);
    /* the one article whose own words are longer: they are kept */
    expect(titles.filter((t) => [...t].length >= 60)).toEqual(lang === "en" ? ["Get your online store ready for busy seasons in Jordan | Bastah"] : []);
  });

  it("the owner's titles", async () => {
    expect(await tabOf("/", "ar")).toBe("أنشئ متجرك الإلكتروني في الأردن | بسطة");
    expect(await tabOf("/en", "en")).toBe("Create your online store in Jordan | Bastah");
    expect(await tabOf("/industries/perfumes", "ar")).toBe("أنشئ متجر عطور إلكتروني في الأردن | بسطة");
    expect(await tabOf("/en/solutions/claude", "en")).toBe("Ask Claude about your online store | Bastah");
    expect(await tabOf("/en/about", "en")).toBe("About | Bastah");
  });
});
