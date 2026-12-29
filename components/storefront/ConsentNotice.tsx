"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { Lang } from "../content";
import type { Choice, ConsentSeat, ConsentTool } from "./consent";

/* The cookie bar of a store that has a tool turned on, for who is asked first or opened it from the footer (consent.ts; the
   owner's design, 29 Dec 2026): a small see-through glass pill at the foot of the screen, like the website's "Start with your
   agent" (home.css .agent) in the store's own colours, with a few words, «التفاصيل» / "Details", «رفض» / "Decline" and «قبول» / "Accept". Details opens a switch for
   each tool with what the other company gets, and «حفظ» / "Save". From the footer it opens on the switches.
   Two tools to ask about: one line at a time, so allowing one is never allowing the other.
   A switch says how the tool is now, so for who is asked first it starts off: nothing is allowed before he says so.
   It keeps its own room at the end of the page, so it never covers the footer. */

export const consentWords = {
  en: {
    label: "Cookie choices",
    more: "Privacy policy",
    details: "Details",
    yes: "Accept",
    no: "Decline",
    save: "Save",
    tools: {
      analytics: {
        name: "Google Analytics",
        ask: "Google Analytics cookies, to count visits and orders.",
        text: "Google gets the pages you open, how you came, how long you stay, your cart and orders, your browser details and IP address. Never your name, phone, email or address.",
      },
      advertising: {
        name: "Meta Pixel, for advertising",
        ask: "Meta Pixel cookies, for advertising.",
        text: "Meta gets the pages you open, your cart and orders, your browser details and IP address. It may link them to your account and show you ads. Never your name, phone, email or address.",
      },
    } satisfies Record<ConsentTool, { name: string; ask: string; text: string }>,
  },
  ar: {
    label: "خيارات الكوكيز",
    more: "سياسة الخصوصية",
    details: "التفاصيل",
    yes: "قبول",
    no: "رفض",
    save: "حفظ",
    tools: {
      analytics: {
        name: "Google Analytics",
        ask: "كوكيز Google Analytics لعدّ الزيارات والطلبات.",
        text: "تصل إلى Google الصفحات التي تفتحها وكيف وصلت ومدة بقائك وسلتك وطلباتك وبيانات متصفحك وعنوان IP. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
      advertising: {
        name: "بكسل ميتا، لأغراض إعلانية",
        ask: "كوكيز بكسل ميتا، لأغراض إعلانية.",
        text: "تصل إلى ميتا الصفحات التي تفتحها وسلتك وطلباتك وبيانات متصفحك وعنوان IP. وقد تربطها بحسابك وتعرض لك إعلانات. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
    } satisfies Record<ConsentTool, { name: string; ask: string; text: string }>,
  },
} satisfies Record<Lang, unknown>;

const ring = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)]";
const pill = `inline-flex min-h-[36px] flex-none items-center justify-center rounded-full border border-[var(--sf-text)] px-3.5 text-[13px] font-bold transition hover:opacity-70 ${ring}`;
const filled = `${pill} bg-[var(--sf-text)] text-[var(--sf-bg)]`;
const link = `font-semibold underline underline-offset-2 ${ring}`;
/* the see-through ground; under the longer texts of the switches it is thicker, so they read over a picture */
const glass = (share: number) => ({ background: `color-mix(in srgb, var(--sf-bg) ${share}%, transparent)`, backdropFilter: "blur(10px) saturate(150%)", WebkitBackdropFilter: "blur(10px) saturate(150%)" });

function Switch({ on, name, onFlip }: { on: boolean; name: string; onFlip: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={onFlip} className={`grid h-11 w-11 flex-none place-items-center ${ring}`}>
      <span className={`flex h-6 w-10 items-center rounded-full border border-[var(--sf-text)] p-[3px] transition-colors ${on ? "justify-end bg-[var(--sf-text)]" : "justify-start"}`}>
        <span className={`h-4 w-4 rounded-full ${on ? "bg-[var(--sf-bg)]" : "bg-[var(--sf-text)]"}`} />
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
  /* the next line comes with its buttons where these were: a second press just after is not an answer to it */
  const answeredAt = useRef(-Infinity);
  const now = (t: ConsentTool) => set?.[t] ?? choices[t] === "yes";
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
  const first = asking[0];
  if (!first) return null;
  const open = again || !!set;
  const say = (choice: Choice) => (e: MouseEvent) => {
    if (e.timeStamp - answeredAt.current < 600) return;
    answeredAt.current = e.timeStamp;
    seat.answer(first, choice);
  };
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
      style={{ bottom: above ? "calc(56px + env(safe-area-inset-bottom))" : "env(safe-area-inset-bottom)" }}
    >
      <div style={glass(open ? 86 : 56)} className={`pointer-events-auto max-h-[70svh] w-fit max-w-full overflow-y-auto rounded-[24px] border-[1.5px] border-sf-text/55 text-[13px] leading-normal text-[var(--sf-text)] ${open ? "p-4 sm:max-w-[420px]" : "py-1.5 pe-1.5 ps-4"}`}>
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
                {w.save}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <p className="min-w-0">
              {w.tools[first].ask}{" "}
              <button type="button" onClick={() => setSet({})} className={link}>
                {w.details}
              </button>
            </p>
            <div className="flex flex-none gap-1.5">
              <button type="button" onClick={say("no")} className={pill}>
                {w.no}
              </button>
              <button type="button" onClick={say("yes")} className={filled}>
                {w.yes}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
