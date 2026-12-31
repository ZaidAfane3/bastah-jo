"use client";

import dynamic from "next/dynamic";
import { useEffect, useSyncExternalStore, type ComponentType } from "react";

/* A theme's own styles come with the store that uses it, not with every page: scripts/theme-styles.mjs cuts them out of
   app/globals.css into a file for each theme, and StorefrontTheme (every store, loading screen, preview and the designer
   draw through it) asks for the one it draws. */

/* What a <Sheet> draws besides its file: nothing. Said at once, not in a promise, so no part of the page waits for it. */
type Now<T> = { then: <R>(done: (value: T) => R) => Now<R>; catch: () => Now<T> };
const now = <T,>(value: T): Now<T> => ({ then: (done) => now(done(value)), catch: () => now(value) });
/* (the import is written inside dynamic() so Next knows the file; only the browser's copy below runs one) */
const still = (_file: () => Promise<unknown>) => now(() => null) as unknown as Promise<ComponentType>;

/* each theme's file: the <link> the server writes in the page, and how the browser asks for it later. */
const SHEETS: Record<string, [ComponentType, () => Promise<unknown>]> = {
  anaqa: [dynamic(() => still(() => import("./themeStyles/anaqa"))), () => import("./themeStyles/anaqa")],
  atyab: [dynamic(() => still(() => import("./themeStyles/atyab"))), () => import("./themeStyles/atyab")],
  bareeq: [dynamic(() => still(() => import("./themeStyles/bareeq"))), () => import("./themeStyles/bareeq")],
  bayti: [dynamic(() => still(() => import("./themeStyles/bayti"))), () => import("./themeStyles/bayti")],
  farha: [dynamic(() => still(() => import("./themeStyles/farha"))), () => import("./themeStyles/farha")],
  ghosn: [dynamic(() => still(() => import("./themeStyles/ghosn"))), () => import("./themeStyles/ghosn")],
  hadiya: [dynamic(() => still(() => import("./themeStyles/hadiya"))), () => import("./themeStyles/hadiya")],
  haqiba: [dynamic(() => still(() => import("./themeStyles/haqiba"))), () => import("./themeStyles/haqiba")],
  hattaf: [dynamic(() => still(() => import("./themeStyles/hattaf"))), () => import("./themeStyles/hattaf")],
  jawhar: [dynamic(() => still(() => import("./themeStyles/jawhar"))), () => import("./themeStyles/jawhar")],
  khatwa: [dynamic(() => still(() => import("./themeStyles/khatwa"))), () => import("./themeStyles/khatwa")],
  lamsa: [dynamic(() => still(() => import("./themeStyles/lamsa"))), () => import("./themeStyles/lamsa")],
  layan: [dynamic(() => still(() => import("./themeStyles/layan"))), () => import("./themeStyles/layan")],
  majlis: [dynamic(() => still(() => import("./themeStyles/majlis"))), () => import("./themeStyles/majlis")],
  masar: [dynamic(() => still(() => import("./themeStyles/masar"))), () => import("./themeStyles/masar")],
  mawja: [dynamic(() => still(() => import("./themeStyles/mawja"))), () => import("./themeStyles/mawja")],
  nabd: [dynamic(() => still(() => import("./themeStyles/nabd"))), () => import("./themeStyles/nabd")],
  nada: [dynamic(() => still(() => import("./themeStyles/nada"))), () => import("./themeStyles/nada")],
  raneen: [dynamic(() => still(() => import("./themeStyles/raneen"))), () => import("./themeStyles/raneen")],
  raqmi: [dynamic(() => still(() => import("./themeStyles/raqmi"))), () => import("./themeStyles/raqmi")],
  riwaq: [dynamic(() => still(() => import("./themeStyles/riwaq"))), () => import("./themeStyles/riwaq")],
  safra: [dynamic(() => still(() => import("./themeStyles/safra"))), () => import("./themeStyles/safra")],
  souq: [dynamic(() => still(() => import("./themeStyles/souq"))), () => import("./themeStyles/souq")],
  wahj: [dynamic(() => still(() => import("./themeStyles/wahj"))), () => import("./themeStyles/wahj")],
  wishah: [dynamic(() => still(() => import("./themeStyles/wishah"))), () => import("./themeStyles/wishah")],
  zayy: [dynamic(() => still(() => import("./themeStyles/zayy"))), () => import("./themeStyles/zayy")],
};

const sheetsOf = (fx: readonly string[] | undefined) => (fx ?? []).filter((x) => Object.hasOwn(SHEETS, x));

/** The theme's file as the server sends it: a link in the page's head, which the browser waits for before it draws the
    store (its loading screen too), like the page's other styles. */
export function ThemeStyles({ fx }: { fx?: readonly string[] }) {
  if (typeof window !== "undefined") return null;
  return sheetsOf(fx).map((x) => {
    const [Sheet] = SHEETS[x];
    return <Sheet key={x} />;
  });
}

const here = new Set<string>();
const asked = new Set<string>();
const waiting = new Set<() => void>();
const subscribe = (tell: () => void) => {
  waiting.add(tell);
  return () => void waiting.delete(tell);
};

/* import() takes a file whose <link> is in the page for loaded, though it may still be on its way: a page that ends before
   its theme's file comes is drawn again by the browser, which then showed the store bare. So the links are waited for
   (React writes them with this precedence), for ten seconds at most, as one that failed earlier says nothing more. */
const linksIn = () =>
  Promise.all(
    [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][data-precedence="dynamic"]')]
      .filter((l) => !l.sheet)
      .map((l) => new Promise<void>((done) => {
        l.addEventListener("load", () => done(), { once: true });
        l.addEventListener("error", () => done(), { once: true });
        setTimeout(done, 10_000);
      })),
  );

async function ask(x: string) {
  if (asked.has(x)) return;
  asked.add(x);
  const [, file] = SHEETS[x];
  try {
    await file().catch(() => new Promise((again) => setTimeout(again, 1500)).then(file));
    await linksIn();
  } catch {
    /* no connection: the store is shown without its theme's touches rather than not at all; the next store drawn asks again */
    asked.delete(x);
  }
  here.add(x);
  for (const tell of [...waiting]) tell();
}

/** Whether the theme's styles are on the page: asked for when they are not (a preview, or another theme picked in place). */
export function useThemeStyles(fx?: readonly string[]) {
  const need = sheetsOf(fx).join(" ");
  const names = need ? need.split(" ") : [];
  const ready = useSyncExternalStore(
    subscribe,
    () => names.every((x) => here.has(x)),
    () => {
      /* the server drew this store, so its page came with the file (ThemeStyles) */
      if (typeof window !== "undefined") for (const x of names) here.add(x);
      return true;
    },
  );
  useEffect(() => {
    if (!ready) for (const x of need.split(" ")) void ask(x);
  }, [ready, need]);
  return ready;
}
