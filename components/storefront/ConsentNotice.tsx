"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import type { ConsentSeat, ConsentTool } from "./consent";

/* The small cookie notice of a store that has a tool turned on, for who is asked first or opened it from the footer
   (consent.ts; the owner's design, 29 Dec 2026): one line with «قبول» / "Accept" and «تعديل» / "Modify", which opens a
   switch for each tool with what the other company gets, and «حفظ» / "Save". From the footer it opens on the switches.
   Two tools to ask about: one line at a time, so allowing one is never allowing the other.
   A switch says how the tool is now, so for who is asked first it starts off: nothing is allowed before he says so.
   It keeps its own room at the end of the page and stays at the foot of the screen, so it never covers the footer. */

export const consentWords = {
  en: {
    label: "Cookie choices",
    more: "Privacy policy",
    yes: "Accept",
    modify: "Modify",
    save: "Save",
    tools: {
      analytics: {
        name: "Google Analytics",
        ask: "This store uses cookies from Google Analytics to see how many people visit and what they buy.",
        text: "Google gets the pages you open here, how you came, how long you stay, your cart and your orders, with your browser details and IP address. Never your name, phone, email or address.",
      },
      advertising: {
        name: "Meta Pixel, for advertising",
        ask: "This store uses cookies from Meta Pixel for advertising: to measure its Facebook and Instagram ads and choose who sees them.",
        text: "Meta gets the pages you open here, your cart and your orders, with your browser details and IP address. It may link them to your account and use them to show you ads. Never your name, phone, email or address.",
      },
    } satisfies Record<ConsentTool, { name: string; ask: string; text: string }>,
  },
  ar: {
    label: "خيارات الكوكيز",
    more: "سياسة الخصوصية",
    yes: "قبول",
    modify: "تعديل",
    save: "حفظ",
    tools: {
      analytics: {
        name: "Google Analytics",
        ask: "يستخدم هذا المتجر ملفات تعريف الارتباط (الكوكيز) من Google Analytics ليعرف عدد زواره وما يشترونه.",
        text: "تصل إلى Google الصفحات التي تفتحها هنا وكيف وصلت ومدة بقائك وسلتك وطلباتك، مع بيانات متصفحك وعنوان IP. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
      advertising: {
        name: "بكسل ميتا، لأغراض إعلانية",
        ask: "يستخدم هذا المتجر ملفات تعريف الارتباط (الكوكيز) من بكسل ميتا لأغراض إعلانية: ليقيس إعلاناته على فيسبوك وإنستغرام ويختار من يراها.",
        text: "تصل إلى ميتا الصفحات التي تفتحها هنا وسلتك وطلباتك، مع بيانات متصفحك وعنوان IP. وقد تربطها بحسابك وتستخدمها لتعرض لك إعلانات. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
    } satisfies Record<ConsentTool, { name: string; ask: string; text: string }>,
  },
} satisfies Record<Lang, unknown>;

const button = "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--sf-r)] border border-[var(--sf-text)] bg-[var(--sf-bg)] px-6 text-sm font-bold text-[var(--sf-text)] transition hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] sm:flex-none";

function Switch({ on, name, onFlip }: { on: boolean; name: string; onFlip: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={onFlip} className="grid h-11 w-14 flex-none place-items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)]">
      <span className={`flex h-7 w-12 items-center rounded-full border border-[var(--sf-text)] p-[3px] transition-colors ${on ? "justify-end bg-[var(--sf-text)]" : "justify-start bg-[var(--sf-bg)]"}`}>
        <span className={`h-5 w-5 rounded-full ${on ? "bg-[var(--sf-bg)]" : "bg-[var(--sf-text)]"}`} />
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
  const policy = (
    <a href={`/privacy?lang=${lang}`} target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">
      {w.more}
    </a>
  );
  return (
    <section
      ref={box}
      tabIndex={-1}
      data-sf-consent=""
      aria-label={w.label}
      onKeyDown={(e) => {
        if (e.key === "Escape") done();
      }}
      className="sticky z-[45] border-t border-sf-text/15 bg-[var(--sf-bg)] max-h-[70svh] overflow-y-auto text-[var(--sf-text)] shadow-[0_-10px_30px_-18px_rgb(0_0_0/0.45)] outline-none"
      style={{ bottom: above ? "calc(56px + env(safe-area-inset-bottom))" : 0 }}
    >
      <div className={`mx-auto max-w-[1100px] px-4 py-3 sm:px-8 ${above ? "" : "pb-[max(0.75rem,env(safe-area-inset-bottom))]"}`}>
        {open ? (
          <div className="grid gap-3">
            {tools.map((t) => (
              <div key={t} className="flex items-center gap-4">
                <p className="min-w-0 flex-1 text-[13px] leading-relaxed">
                  <strong className="block text-sm">
                    <bdi>{w.tools[t].name}</bdi>
                  </strong>
                  {w.tools[t].text}
                </p>
                <Switch on={now(t)} name={w.tools[t].name} onFlip={() => setSet({ ...set, [t]: !now(t) })} />
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 text-[13px]">
              {policy}
              <button
                type="button"
                onClick={() => {
                  tools.forEach((t) => seat.answer(t, now(t) ? "yes" : "no"));
                  done();
                }}
                className={button}
              >
                {w.save}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <p className="min-w-0 flex-1 basis-[320px] text-[13px] leading-relaxed">
              {w.tools[first].ask} {policy}
            </p>
            <div className="flex w-full gap-3 sm:w-auto">
              <button
                type="button"
                onClick={(e) => {
                  if (e.timeStamp - answeredAt.current < 600) return;
                  answeredAt.current = e.timeStamp;
                  seat.answer(first, "yes");
                }}
                className={button}
              >
                {w.yes}
              </button>
              <button type="button" onClick={() => setSet({})} className={button}>
                {w.modify}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
