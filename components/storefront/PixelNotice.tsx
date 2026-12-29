"use client";

import { useEffect, useRef } from "react";
import type { Lang } from "../content";
import type { PixelChoice } from "./pixel";

/* The small notice of a store with a Meta Pixel (usePixel.ts): what Meta would get, and Allow and Decline alike. It keeps
   its own room at the end of the page and stays at the foot of the screen, so it never covers the footer. */

export const pixelWords = {
  en: {
    label: "Privacy choices",
    text: "Allow Meta Pixel for advertising? This store uses it to measure its Facebook and Instagram ads and choose who sees them. Meta gets the pages you open here, your cart and your orders, with your browser details and IP address. Never your name, phone, email or address.",
    more: "Privacy policy",
    yes: "Allow",
    no: "Decline",
    was: { yes: "Your choice now: allowed.", no: "Your choice now: declined." },
  },
  ar: {
    label: "خيارات الخصوصية",
    text: "هل تسمح ببكسل ميتا لأغراض إعلانية؟ يستخدمه المتجر لقياس إعلاناته على فيسبوك وإنستغرام واختيار من يراها. تصل إلى ميتا الصفحات التي تفتحها هنا وسلتك وطلباتك، مع بيانات متصفحك وعنوان IP. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
    more: "سياسة الخصوصية",
    yes: "السماح",
    no: "الرفض",
    was: { yes: "خيارك الآن: السماح.", no: "خيارك الآن: الرفض." },
  },
} satisfies Record<Lang, unknown>;

const button = "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--sf-r)] border border-[var(--sf-text)] bg-[var(--sf-bg)] px-6 text-sm font-bold text-[var(--sf-text)] transition hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] sm:flex-none";

/** `chosen`: he opened it again himself, and this is what he chose before. `above`: a theme's phone bar is under it. */
export function PixelNotice({ lang, chosen, above, onAnswer }: { lang: Lang; chosen: PixelChoice | null; above: boolean; onAnswer: (choice: PixelChoice) => void }) {
  const w = pixelWords[lang];
  const box = useRef<HTMLElement>(null);
  /* opened from the footer: the keyboard goes to it */
  useEffect(() => {
    if (chosen) box.current?.focus();
  }, [chosen]);
  const answer = (c: PixelChoice) => {
    onAnswer(c);
    /* and back to the footer's link once he chose */
    if (chosen) document.querySelector<HTMLElement>("[data-sf-privacy]")?.focus({ preventScroll: true });
  };
  return (
    <section
      ref={box}
      tabIndex={-1}
      data-sf-pixel=""
      aria-label={w.label}
      className="sticky z-[45] border-t border-sf-text/15 bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-[0_-10px_30px_-18px_rgb(0_0_0/0.45)] outline-none"
      style={{ bottom: above ? "calc(56px + env(safe-area-inset-bottom))" : 0 }}
    >
      <div className={`mx-auto flex max-w-[1100px] flex-wrap items-center gap-x-8 gap-y-3 px-4 py-4 sm:px-8 ${above ? "" : "pb-[max(1rem,env(safe-area-inset-bottom))]"}`}>
        <p className="min-w-0 flex-1 basis-[320px] text-[13px] leading-relaxed">
          {chosen && <strong className="block">{w.was[chosen]}</strong>}
          {w.text}{" "}
          <a href={`/privacy?lang=${lang}`} target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">
            {w.more}
          </a>
        </p>
        <div className="flex w-full gap-3 sm:w-auto">
          <button type="button" onClick={() => answer("yes")} className={button}>
            {w.yes}
          </button>
          <button type="button" onClick={() => answer("no")} className={button}>
            {w.no}
          </button>
        </div>
      </div>
    </section>
  );
}
