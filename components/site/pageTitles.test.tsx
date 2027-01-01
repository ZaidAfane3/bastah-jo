/* Every public page's title and description (owner, 1 Jan 2027): what it is about, then our name; one of its own; the same when the page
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
import { LEGAL_DOCS } from "@/components/legalContent";
import { PLAN_NAMES, PLANS_DEFAULT, PLAN_IDS } from "@/components/plans";
import { SITE_DEFAULTS } from "@/components/siteContent";
import { SiteMeta } from "@/components/useSiteContent";
import { YourStorePage } from "@/components/YourStore";
import { SitePageHead } from "./SitePageHead";
import { enPath, SITE_PAGES, TWIN_PAGES } from "./sitePages";

type PageFile = { metadata?: Metadata; generateMetadata?: (p: { params: Promise<{ slug: string }> }) => Promise<Metadata>; default: (p: { params: Promise<{ slug: string }> }) => unknown };
const files = import.meta.glob<PageFile>(["/app/**/page.tsx", "!/app/(merchant)/**", "!/app/diwan/**", "!/app/[[]slug]/**"]);

/** A website address's page file, with the post or the industry it is asked for */
async function open(address: string) {
  const slug = address.split("/").pop() ?? "";
  const own = files[`/app${address === "/" ? "" : address}/page.tsx`] ?? files[`/app/(signin)${address}/page.tsx`];
  const file = await (own ?? files[`/app${address.slice(0, address.lastIndexOf("/"))}/[slug]/page.tsx`])();
  const props = { params: Promise.resolve({ slug }) };
  return { file, props, meta: file.metadata ?? (await file.generateMetadata?.(props)) ?? {} };
}

/* /your-store is one page in both languages, sent in Arabic: its English title is only in the open page */
const ONE_ADDRESS = { "/your-store": () => createElement(YourStorePage) };
const DRAWN: Record<string, () => ReturnType<typeof createElement>> = { ...ONE_ADDRESS, "/privacy": () => createElement(LegalPage, { kind: "privacy" }), "/terms": () => createElement(LegalPage, { kind: "terms" }) };
const arabic = (address: string) => address.replace(/^\/en(?=\/)/, "");

const paths = ["/", ...SITE_PAGES.map((p) => p.path), ...TWIN_PAGES];
const addresses = [...paths.map((p) => [p, "ar"] as const), ...paths.map((p) => [enPath(p), "en"] as const)];
const brand = { ar: " | بسطة", en: " | Bastah" };

/** The title the open page puts in the tab */
async function tabOf(address: string, lang: "ar" | "en") {
  Object.assign(page, { lang, path: address, tab: "" });
  /* the sign-up page's title follows its tab: what it is sent with is the first one's */
  if (arabic(address) === "/signup") return (await open(address)).meta.title as string;
  const one = DRAWN[arabic(address)];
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
    expect(titles.filter((t) => [...t].length >= 60)).toEqual([]);
  });

  it("the owner's titles", async () => {
    expect(await tabOf("/", "ar")).toBe("أنشئ متجرك الإلكتروني في الأردن | بسطة");
    expect(await tabOf("/en", "en")).toBe("Create your online store in Jordan | Bastah");
    expect(await tabOf("/industries/perfumes", "ar")).toBe("أنشئ متجر عطور إلكتروني في الأردن | بسطة");
    expect(await tabOf("/en/solutions/claude", "en")).toBe("Ask Claude about your online store | Bastah");
    expect(await tabOf("/en/about", "en")).toBe("About | Bastah");
  });
});

/** The description the open page keeps in both languages (none: the page keeps the one it was sent with) */
async function openDescription(address: string) {
  Object.assign(page, { path: address });
  if (address === "/" || address === "/en") return SITE_DEFAULTS.seo.description;
  const at = arabic(address);
  if (at === "/privacy" || at === "/terms") return LEGAL_DOCS[at === "/terms" ? "terms" : "privacy"].description;
  if (at === "/your-store" || at === "/signup") return null;
  const { file, props } = await open(address);
  const el = (await file.default(props)) as { props: { title: { ar: string; en: string }; description: { ar: string; en: string } } };
  return SitePageHead({ name: el.props.title, description: el.props.description }).props.page.description as { ar: string; en: string };
}

describe("the public pages' descriptions", () => {
  const all = [...addresses, ...Object.keys(ONE_ADDRESS).map((p) => [p, "ar"] as const)];

  it.each(all)("%s (%s): sent, open and shared with one description, under 160 letters", async (address, lang) => {
    const { meta } = await open(address);
    const said = meta.description ?? "";
    expect(said).not.toBe("");
    expect([...said].length).toBeLessThan(160);
    expect(meta.openGraph?.description).toBe(said);
    expect(meta.twitter?.description).toBe(said);
    expect((await openDescription(address))?.[lang] ?? said).toBe(said);
  });

  it("each page has its own, in both languages", async () => {
    const texts: string[] = [];
    for (const [a] of all) texts.push((await open(a)).meta.description as string);
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts.filter((t) => [...t].length >= 160)).toEqual([]);
  });

  it("the free orders and Claude's plans they name are the plans' own", async () => {
    for (const [a, lang] of addresses) {
      const said = (await open(a)).meta.description as string;
      const free = said.match(lang === "en" ? /(\d+) (?:free )?orders/ : /أول (\d+) طلبات/);
      if (free) expect(Number(free[1])).toBe(PLANS_DEFAULT.freeOrders);
    }
    const plans = PLAN_IDS.slice(PLAN_IDS.indexOf(PLANS_DEFAULT.features.claudeConnect)).map((p) => PLAN_NAMES[p].en);
    expect((await open("/en/solutions/claude")).meta.description).toContain(`${plans.join(" and ")}.`);
  });
});
