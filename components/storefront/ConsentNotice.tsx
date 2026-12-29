"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Lang } from "../content";
import type { ConsentSeat, ConsentTool } from "./consent";

/* The cookie bar of a store that has a tool turned on, for who is asked first or opened it from the footer (consent.ts; the
   owner's design, 29 Dec 2026): a small see-through glass pill at the foot of the screen, like the website's "Start with your
   agent" (home.css .agent), in black and white in every store, with a few words that name each tool
   and what it is for, «تعديل» / "Modify" and «قبول» / "Accept". Accept allows the tools it names. Modify opens a switch for each
   tool with what the other company gets: for who is asked first they start on, he turns off what he doesn't want and presses
   Accept (owner, 29 Dec 2026). Nothing runs before he presses it. From the footer it opens on the switches as they are, with
   «حفظ» / "Save".
   It keeps its own room at the end of the page, so it never covers the footer. */

export const consentWords = {
  en: {
    label: "Cookie choices",
    more: "Privacy policy",
    ask: (tools: string[]) => `Cookies: ${tools.join(", ")}.`,
    modify: "Modify",
    yes: "Accept",
    save: "Save",
    tools: {
      analytics: {
        name: "Google Analytics",
        use: "Google Analytics for statistics",
        text: "Google gets the pages you open, how you came, how long you stay, your cart and orders, your browser details and IP address. Never your name, phone, email or address.",
      },
      advertising: {
        name: "Meta Pixel, for advertising",
        use: "Meta Pixel for advertising",
        text: "Meta gets the pages you open, your cart and orders, your browser details and IP address. It may link them to your account and show you ads. Never your name, phone, email or address.",
      },
    } satisfies Record<ConsentTool, { name: string; use: string; text: string }>,
  },
  ar: {
    label: "خيارات الكوكيز",
    more: "سياسة الخصوصية",
    ask: (tools: string[]) => `كوكيز: ${tools.join("، و")}.`,
    modify: "تعديل",
    yes: "قبول",
    save: "حفظ",
    tools: {
      analytics: {
        name: "Google Analytics",
        use: "Google Analytics للإحصاءات",
        text: "تصل إلى Google الصفحات التي تفتحها وكيف وصلت ومدة بقائك وسلتك وطلباتك وبيانات متصفحك وعنوان IP. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
      advertising: {
        name: "بكسل ميتا، لأغراض إعلانية",
        use: "بكسل ميتا للإعلانات",
        text: "تصل إلى ميتا الصفحات التي تفتحها وسلتك وطلباتك وبيانات متصفحك وعنوان IP. وقد تربطها بحسابك وتعرض لك إعلانات. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
    } satisfies Record<ConsentTool, { name: string; use: string; text: string }>,
  },
} satisfies Record<Lang, unknown>;

/* black on white glass in every store, whatever its colours (owner, 29 Dec 2026): not the store's --sf-* nor Bastah's purple */
const INK = { "--ck-ink": "#111111", "--ck-ground": "#ffffff" } as CSSProperties;
const ring = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-ink)]";
const pill = `inline-flex min-h-[36px] flex-none items-center justify-center rounded-full border border-[var(--ck-ink)] px-3.5 text-[13px] font-bold transition hover:opacity-70 ${ring}`;
const filled = `${pill} bg-[var(--ck-ink)] text-[var(--ck-ground)]`;
const link = `font-semibold underline underline-offset-2 ${ring}`;
/* the see-through ground; under the longer texts of the switches it is thicker, so they read over a picture */
const glass = (share: number) => ({ background: `color-mix(in srgb, var(--ck-ground) ${share}%, transparent)`, backdropFilter: "blur(10px) saturate(150%)", WebkitBackdropFilter: "blur(10px) saturate(150%)" });

function Switch({ on, name, onFlip }: { on: boolean; name: string; onFlip: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={onFlip} className={`grid h-11 w-11 flex-none place-items-center ${ring}`}>
      <span className={`flex h-6 w-10 items-center rounded-full border border-[var(--ck-ink)] p-[3px] transition-colors ${on ? "justify-end bg-[var(--ck-ink)]" : "justify-start"}`}>
        <span className={`h-4 w-4 rounded-full ${on ? "bg-[var(--ck-ground)]" : "bg-[var(--ck-ink)]"}`} />
      </span>
    </button>
  );
}

/** `above`: a theme's phone bar is under it. */
export function ConsentNotice({ lang, seat, above }: { lang: Lang; seat: ConsentSeat; above: boolean }) {
  const w = consentWords[lang];
  const { asking, again, choices } = seat;
  const box = useRef<HTMLElement>(null);
  /* the switches as he sets them; null: he sees the one line */
  const [set, setSet] = useState<Partial<Record<ConsentTool, boolean>> | null>(null);
  const tools = Object.keys(choices) as ConsentTool[];
  /* not answered yet: on, until he turns it off here */
  const now = (t: ConsentTool) => set?.[t] ?? choices[t] !== "no";
  /* opened from the footer: the keyboard goes to it, and back to the footer's link once he is done */
  useEffect(() => {
    if (again) box.current?.focus();
  }, [again]);
  const done = () => {
    setSet(null);
    if (!again) return;
    seat.close();
    document.querySelector<HTMLElement>("[data-sf-privacy]")?.focus({ preventScroll: true });
  };
  if (!asking.length) return null;
  const open = again || !!set;
  return (
    <section
      ref={box}
      tabIndex={-1}
      data-sf-consent=""
      aria-label={w.label}
      onKeyDown={(e) => {
        if (e.key === "Escape") done();
      }}
      className="pointer-events-none sticky z-[45] p-3 outline-none sm:p-5"
      style={{ ...INK, bottom: above ? "calc(56px + env(safe-area-inset-bottom))" : "env(safe-area-inset-bottom)" }}
    >
      <div style={glass(open ? 86 : 56)} className={`pointer-events-auto max-h-[70svh] w-fit max-w-full overflow-y-auto rounded-[24px] border-[1.5px] border-[color-mix(in_srgb,var(--ck-ink)_55%,transparent)] text-[13px] leading-normal text-[var(--ck-ink)] ${open ? "p-4 sm:max-w-[420px]" : "py-1.5 pe-1.5 ps-4"}`}>
        {open ? (
          <div className="grid gap-2.5">
            {tools.map((t) => (
              <div key={t} className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-xs leading-relaxed">
                  <strong className="block text-[13px]">
                    <bdi>{w.tools[t].name}</bdi>
                  </strong>
                  {w.tools[t].text}
                </p>
                <Switch on={now(t)} name={w.tools[t].name} onFlip={() => setSet({ ...set, [t]: !now(t) })} />
              </div>
            ))}
            <div className="flex items-center justify-between gap-4">
              <a href={`/privacy?lang=${lang}`} target="_blank" rel="noopener" className={link}>
                {w.more}
              </a>
              <button
                type="button"
                onClick={() => {
                  tools.forEach((t) => seat.answer(t, now(t) ? "yes" : "no"));
                  done();
                }}
                className={filled}
              >
                {again ? w.save : w.yes}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <p className="min-w-0">{w.ask(asking.map((t) => w.tools[t].use))}</p>
            <div className="flex flex-none gap-1.5">
              <button type="button" onClick={() => setSet({})} className={pill}>
                {w.modify}
              </button>
              <button type="button" onClick={() => asking.forEach((t) => seat.answer(t, "yes"))} className={filled}>
                {w.yes}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
