/* What a reader that runs no scripts gets (a search engine, an AI app, a link preview): every public page is sent with its
   words in sight and one <h1>, its own, in the language of its address (<html lang dir> too).

   Why it needs a test: a loading.tsx covers every page in its folder and under it. When the finished page is more than a
   few KB, React sends the loading screen first and the page after it in a <div hidden>, which only a script shows
   (1 Jan 2027: every public page was sent like that, with the titles of its loading screens before its own). So a public
   page has no loading.tsx of its own or above it. It doesn't need one: it is ready before it is asked for.

   Each page is drawn here by React's own server, inside the loading screens of its folders, as Next does. A new page
   outside the folders and names in PRIVATE counts as public. */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { createElement, Suspense, type ComponentType, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "@/components/Prefs";
import { RootHtml } from "@/components/RootHtml";

const now = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => now.path,
  useParams: () => ({}),
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  useSelectedLayoutSegment: () => null,
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/server/db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

/* the dashboard, Diwan, the stores, and the pages opened from one person's own link */
const PRIVATE = /^(\(merchant\)|diwan|\[slug\]|connect|invoice|return|unsubscribe)(\/|$)/;

const folders = (readdirSync("app", { recursive: true }) as string[])
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => /(^|\/)page\.tsx$/.test(f))
  .map((f) => f.replace(/\/?page\.tsx$/, ""))
  .filter((f) => !PRIVATE.test(f))
  .sort();

/** The loading screens that cover a page: in its own folder and every folder above it, the outermost first */
function loadingScreens(folder: string): string[] {
  const parts = folder ? folder.split("/") : [];
  return ["", ...parts.map((_, i) => parts.slice(0, i + 1).join("/"))].map((f) => path.posix.join("app", f, "loading.tsx")).filter((f) => existsSync(f));
}

type Page = { default: ComponentType<object>; generateStaticParams?: () => { slug: string }[] };
const load = (file: string) => import(/* @vite-ignore */ path.resolve(file)) as Promise<Page>;

/** The HTML sent for each address of a page */
async function sent(folder: string): Promise<{ at: string; html: string }[]> {
  const page = await load(path.posix.join("app", folder, "page.tsx"));
  const screens = await Promise.all(loadingScreens(folder).map(load));
  now.path = `/${folder.replace("(signin)/", "")}`;
  const asked = folder.endsWith("/signup") ? [{}, { tab: "login" }] : [{}];
  return Promise.all(
    (page.generateStaticParams?.() ?? asked).map(async (q) => {
      let tree: ReactNode = createElement(page.default, { params: Promise.resolve(q), searchParams: Promise.resolve(q) } as object);
      for (const s of [...screens].reverse()) tree = <Suspense fallback={createElement(s.default)}>{tree}</Suspense>;
      const stream = await renderToReadableStream(<RootHtml><body><PrefsProvider>{tree}</PrefsProvider></body></RootHtml>, { onError: () => {} });
      await stream.allReady;
      return { at: `/${folder} ${JSON.stringify(q)}`, html: await new Response(stream).text() };
    }),
  );
}
const titles = (html: string) => [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)].map((m) => m[0].replace(/<[^>]+>/g, "").trim());

describe("public pages, as they are sent", () => {
  it("finds the public pages, in Arabic and English", () => {
    for (const f of ["", "pricing", "faq", "about", "contact", "industries/[slug]", "solutions/themes", "blog", "blog/[slug]"]) expect(folders).toEqual(expect.arrayContaining([f, f ? `en/${f}` : "en"]));
    expect(folders).toEqual(expect.arrayContaining(["(signin)/signup", "(signin)/en/signup", "privacy", "en/privacy", "terms", "en/terms", "your-store", "en/your-store"]));
  });

  it.each(folders)("/%s has no loading screen over it", (folder) => {
    expect(loadingScreens(folder)).toEqual([]);
  });

  it.each(folders)("/%s: one <h1>, in the language of its address, and nothing hidden until a script runs", async (folder) => {
    for (const { at, html } of await sent(folder)) {
      const h1 = titles(html);
      expect(h1.length, `${at}: ${h1.join(" | ")}`).toBe(1);
      expect(h1[0], at).not.toBe("");
      const en = /^\/en(\/|$)/.test(now.path);
      expect(/<html[^>]*>/.exec(html)![0], at).toBe(en ? '<html lang="en" dir="ltr">' : '<html lang="ar" dir="rtl">');
      expect(/[\u0621-\u064a]/.test(h1[0]), `${at}: ${h1[0]}`).toBe(!en);
      expect(html, at).not.toMatch(/<div hidden="" id="S:|<template id="[BP]:|aria-label="Loading"/);
    }
  }, 30_000);
});
