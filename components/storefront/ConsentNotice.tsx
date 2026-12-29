"use client";

import { useEffect, useRef } from "react";
import type { Lang } from "../content";
import type { ConsentSeat, ConsentTool } from "./consent";

/* The small notice of a store that has a tool turned on (consent.ts): for each one, what it is for and what the other
   company gets, with Accept and Refuse alike. It keeps its own room at the end of the page and stays at the foot of the
   screen, so it never covers the footer. */

export const consentWords = {
  en: {
    label: "Privacy choices",
    more: "Privacy policy",
    yes: "Accept",
    no: "Refuse",
    close: "Close",
    was: { yes: "Your choice now: accepted.", no: "Your choice now: refused." },
    tools: {
      analytics: {
        name: "Google Analytics",
        text: "Allow Google Analytics? It shows this store how many people visit and what they look at and buy. Google gets the pages you open here, how you came, how long you stay, your cart and your orders, with your browser details and IP address. Never your name, phone, email or address.",
      },
    } satisfies Record<ConsentTool, { name: string; text: string }>,
  },
  ar: {
    label: "خيارات الخصوصية",
    more: "سياسة الخصوصية",
    yes: "قبول",
    no: "رفض",
    close: "إغلاق",
    was: { yes: "خيارك الآن: القبول.", no: "خيارك الآن: الرفض." },
    tools: {
      analytics: {
        name: "Google Analytics",
        text: "هل تسمح بـ Google Analytics؟ به يعرف المتجر عدد زواره وما يشاهدونه ويشترونه. تصل إلى Google الصفحات التي تفتحها هنا وكيف وصلت ومدة بقائك وسلتك وطلباتك، مع بيانات متصفحك وعنوان IP. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
    } satisfies Record<ConsentTool, { name: string; text: string }>,
  },
} satisfies Record<Lang, unknown>;

const button = "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--sf-r)] border border-[var(--sf-text)] bg-[var(--sf-bg)] px-6 text-sm font-bold text-[var(--sf-text)] transition hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] sm:flex-none";

/** `above`: a theme's phone bar is under it. */
export function ConsentNotice({ lang, seat, above }: { lang: Lang; seat: ConsentSeat; above: boolean }) {
  const w = consentWords[lang];
  const { asking, again, choices } = seat;
  const box = useRef<HTMLElement>(null);
  /* opened from the footer: the keyboard goes to it, and back to the footer's link once he is done */
  useEffect(() => {
    if (again) box.current?.focus();
  }, [again]);
  const done = () => {
    if (!again) return;
    seat.close();
    document.querySelector<HTMLElement>("[data-sf-privacy]")?.focus({ preventScroll: true });
  };
  if (!asking.length) return null;
  return (
    <section
      ref={box}
      tabIndex={-1}
      data-sf-consent=""
      aria-label={w.label}
      onKeyDown={(e) => {
        if (e.key === "Escape") done();
      }}
      className="sticky z-[45] border-t border-sf-text/15 bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-[0_-10px_30px_-18px_rgb(0_0_0/0.45)] outline-none"
      style={{ bottom: above ? "calc(56px + env(safe-area-inset-bottom))" : 0 }}
    >
      <div className={`mx-auto grid max-w-[1100px] gap-4 px-4 py-4 sm:px-8 ${above ? "" : "pb-[max(1rem,env(safe-area-inset-bottom))]"}`}>
        {asking.map((tool) => {
          const was = again ? choices[tool] : null;
          return (
            <div key={tool} className="flex flex-wrap items-center gap-x-8 gap-y-3">
              <p className="min-w-0 flex-1 basis-[320px] text-[13px] leading-relaxed">
                {was && <strong className="block">{w.was[was]}</strong>}
                {w.tools[tool].text}{" "}
                <a href={`/privacy?lang=${lang}`} target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">
                  {w.more}
                </a>
              </p>
              <div className="flex w-full gap-3 sm:w-auto">
                {(["yes", "no"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    /* several tools: each button says which one it answers */
                    aria-label={asking.length > 1 ? `${w[c]}: ${w.tools[tool].name}` : undefined}
                    onClick={() => {
                      seat.answer(tool, c);
                      /* the only one, or the last of them */
                      if (asking.length === 1) done();
                    }}
                    className={button}
                  >
                    {w[c]}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {again && asking.length > 1 && (
          <button type="button" onClick={done} className="min-h-[44px] justify-self-end px-3 text-sm font-semibold underline underline-offset-2">
            {w.close}
          </button>
        )}
      </div>
    </section>
  );
}
