"use client";

import dynamic from "next/dynamic";
import { ServerInsertedHTMLContext } from "next/navigation";
import { useContext, useEffect, useSyncExternalStore, type ComponentType } from "react";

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

/* what each page being sent has a link to already: its loading screen and its store ask for the same file */
const linked = new WeakMap<object, Set<string>>();

/** The theme's file as the server sends it: a link written ahead of the store (its loading screen too), outside React's
    tree. The browser holds the scripts after it until the file is there, the one that puts the store in its place among
    them, as it did for the page's one big file. Drawn in the tree instead, React itself waited for the file: a page whose
    code ran first then threw the server's store away and drew it again. */
export function ThemeStyles({ fx }: { fx?: readonly string[] }) {
  const insert = useContext(ServerInsertedHTMLContext);
  if (typeof window !== "undefined" || !insert) return null;
  const sent = linked.get(insert) ?? new Set();
  linked.set(insert, sent);
  for (const x of sheetsOf(fx)) {
    if (sent.has(x)) continue;
    sent.add(x);
    const [Sheet] = SHEETS[x];
    let written = false;
    insert(() => {
      if (written) return null;
      written = true;
      return <Sheet key={x} />;
    });
  }
  return null;
}

const here = new Set<string>();
/* the ones that did not come: the store is shown without them meanwhile */
const without = new Set<string>();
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

/* the next try after a file did not come: when the connection is back, or after a while */
const later = (wait: number) =>
  new Promise<void>((go) => {
    const now = () => {
      clearTimeout(timer);
      window.removeEventListener("online", now);
      go();
    };
    const timer = setTimeout(now, wait);
    window.addEventListener("online", now);
  });

/** Asks for a theme's file until it is there. After two tries the store is shown without its theme's touches rather than
    not at all; they come by themselves with the file. */
async function ask(x: string) {
  if (asked.has(x)) return;
  asked.add(x);
  const tell = () => [...waiting].forEach((f) => f());
  for (let tries = 1; ; tries++) {
    try {
      await SHEETS[x][1]();
      break;
    } catch {
      if (tries === 2) {
        without.add(x);
        tell();
      }
      await (tries === 1 ? new Promise((again) => setTimeout(again, 1500)) : later(Math.min(5000 * 2 ** (tries - 2), 300_000)));
    }
  }
  await linksIn();
  here.add(x);
  tell();
}

/** Whether the theme's styles are on the page: asked for when they are not (a preview, or another theme picked in place). */
export function useThemeStyles(fx?: readonly string[]) {
  const need = sheetsOf(fx).join(" ");
  const names = need ? need.split(" ") : [];
  const ready = useSyncExternalStore(
    subscribe,
    () => names.every((x) => here.has(x) || without.has(x)),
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
