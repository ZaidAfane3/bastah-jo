"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isOwnCopy, signedInAs } from "./demoSandbox";
import { lateCode } from "./lateCode";
import { onServer } from "./merchantApi";
import { pageTab } from "./pageStorage";
import { usePrefs, usePrefsReady } from "./Prefs";
import { ready, kindNow } from "./store/memory";
import { refreshThemeAccess, themeAccess } from "./themeAccess";

/* On the merchant's home page (Dashboard.tsx): a store whose theme in use is a paid one it never bought (no purchase
   recorded on the server: server/themeOwnership.ts) goes back to Bastah's free default theme, the normal way
   (themes.ts leaveUnboughtTheme: saved like any change, his design kept in My themes as a draft copy), and this says so,
   once, with a way to buy the theme. Its customers already see the free theme (server/publicStore.ts).
   themes.ts brings every theme of Bastah with it, so it is loaded only for a store this is about: nearly none. */

const words = {
  en: { back: (name: string) => `Your store is back on the free theme: ${name} wasn't bought.`, buy: "Buy it", close: "Close" },
  ar: { back: (name: string) => `عاد متجرك إلى الثيم المجاني: لم يتم شراء ${name}.`, buy: "اشترِه", close: "إغلاق" },
};

/* the theme the store just left, kept for this tab until the note is closed or the page is left: a reload still shows it */
const NOTE = "bastah-theme-back";

const readNote = (): string => {
  try {
    return pageTab.getItem(NOTE) ?? "";
  } catch {
    return "";
  }
};
const writeNote = (id: string | null) => {
  try {
    if (id) pageTab.setItem(NOTE, id);
    else pageTab.removeItem(NOTE);
  } catch {
    /* storage blocked: the note shows on this page only */
  }
};
/* Whether the store may have a theme to leave: the server's lists and his themes say so. leaveUnboughtTheme, which decides,
   asks more, so this is never less than what it leaves. */
async function mayLeave(): Promise<boolean> {
  if (!onServer() || isOwnCopy() || !(await refreshThemeAccess()) || !(await ready("themes"))) return false;
  const [access, s] = [themeAccess(), kindNow("themes")];
  if (!access || !s) return false;
  const base = s.custom.find((c) => c.id === s.active)?.from ?? s.active;
  return access.paid.has(base) && !access.bought.has(base);
}
type Left = { name: { en: string; ar: string }; address: string };
const lateThemes = () => lateCode(() => Promise.all([import("./themes"), import("./catalog")]));

/* once per page load and account: React may run the effect twice */
let ran: string | null = null;

export function ThemeAccessNotice() {
  const { lang } = usePrefs();
  const langRead = usePrefsReady();
  const [left, setLeft] = useState<Left | null>(null);
  const here = useRef(true);
  const shown = useRef(false);

  /* not before his language is read: his copy is named, and the free theme's words are written, in it */
  useEffect(() => {
    if (!langRead) return;
    here.current = true;
    const before = readNote();
    /* (nobody's while the made-up store shows behind the welcome guide: his own is looked at after it) */
    const me = onServer() ? (signedInAs() ?? "") : "";
    const look = ran !== me;
    ran = me;
    void (async () => {
      const leave = look && (await mayLeave());
      if (!before && !leave) return;
      const code = await lateThemes();
      /* its code did not come: nothing changed, and the next visit to the home page looks again */
      if (!code) return void (ran = null);
      const [{ findTheme, leaveUnboughtTheme, themeAddress }, { refreshCatalog }] = code;
      /* the theme store's list first: it says which themes are free now, and names one made in Diwan */
      await refreshCatalog();
      const show = (id: string) => {
        if (!here.current) return;
        shown.current = true;
        setLeft({ name: findTheme(id)?.name ?? { en: id, ar: id }, address: themeAddress(id) });
      };
      if (before) show(before);
      const id = leave ? await leaveUnboughtTheme(lang) : null;
      if (!id) return;
      writeNote(id);
      show(id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [langRead]);
  /* leaving the page: said once (one not shown yet is for the next visit) */
  useEffect(() => () => {
    here.current = false;
    if (shown.current) writeNote(null);
  }, []);

  if (!left) return null;
  const w = words[lang];
  const close = () => {
    writeNote(null);
    setLeft(null);
  };
  return (
    <section role="status" className="flex items-start gap-3 rounded-2xl bg-amber-500/12 p-4 ring-1 ring-amber-500/30">
      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-500 text-white">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 9l1.5-5h15L21 9" />
          <path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9Z" />
          <path d="M5 13.5V20h14v-6.5" />
        </svg>
      </span>
      <p className="min-w-0 flex-1 text-sm font-semibold leading-relaxed">
        {w.back(left.name[lang])}{" "}
        <Link href={`/themes?theme=${encodeURIComponent(left.address)}`} onClick={close} className="whitespace-nowrap font-bold text-primary underline underline-offset-2">
          {w.buy}
        </Link>
      </p>
      <button type="button" onClick={close} aria-label={w.close} title={w.close} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </section>
  );
}
