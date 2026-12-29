"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { Lang } from "../content";
import type { Choice, ConsentSeat, ConsentTool } from "./consent";

/* The cookie bar of a store that has a tool turned on, for who is asked first or opened it from the footer (consent.ts; the
   owner's design, 29 Dec 2026): a card in the store's own colours turned round (dark in a light store), floating at the foot
   of the screen, with a short line, «التفاصيل» / "Details", «رفض» / "Decline" and «قبول» / "Accept". Details opens a switch for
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
        ask: "We use Google Analytics cookies to see how many people visit and what they buy. Accept to help us improve, or decline and Google gets nothing.",
        text: "Google gets the pages you open here, how you came, how long you stay, your cart and your orders, with your browser details and IP address. Never your name, phone, email or address.",
      },
      advertising: {
        name: "Meta Pixel, for advertising",
        ask: "We use Meta Pixel cookies for advertising: to measure our Facebook and Instagram ads and choose who sees them. Decline and Meta gets nothing.",
        text: "Meta gets the pages you open here, your cart and your orders, with your browser details and IP address. It may link them to your account and use them to show you ads. Never your name, phone, email or address.",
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
        ask: "نستخدم كوكيز Google Analytics لنعرف عدد الزوار وما يشترونه. اقبل لتساعدنا على التحسين، أو ارفض ولن يصل إلى Google أي شيء.",
        text: "تصل إلى Google الصفحات التي تفتحها هنا وكيف وصلت ومدة بقائك وسلتك وطلباتك، مع بيانات متصفحك وعنوان IP. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
      advertising: {
        name: "بكسل ميتا، لأغراض إعلانية",
        ask: "نستخدم كوكيز بكسل ميتا لأغراض إعلانية: لنقيس إعلاناتنا على فيسبوك وإنستغرام ونختار من يراها. ارفض ولن يصل إلى ميتا أي شيء.",
        text: "تصل إلى ميتا الصفحات التي تفتحها هنا وسلتك وطلباتك، مع بيانات متصفحك وعنوان IP. وقد تربطها بحسابك وتستخدمها لتعرض لك إعلانات. ولا يصلها أبدًا اسمك أو رقم هاتفك أو بريدك أو عنوانك.",
      },
    } satisfies Record<ConsentTool, { name: string; ask: string; text: string }>,
  },
} satisfies Record<Lang, unknown>;

/* on the card the store's two colours change places: its text's is the ground, its ground's the ink */
const ring = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-bg)]";
const pill = `inline-flex min-h-[46px] flex-1 items-center justify-center rounded-full border px-6 text-sm font-bold transition hover:opacity-80 sm:flex-none ${ring}`;
const filled = `${pill} border-[var(--sf-bg)] bg-[var(--sf-bg)] text-[var(--sf-text)]`;
const outlined = `${pill} border-[color-mix(in_srgb,var(--sf-bg)_50%,transparent)] text-[var(--sf-bg)]`;
const link = `font-semibold underline underline-offset-4 ${ring}`;

function Switch({ on, name, onFlip }: { on: boolean; name: string; onFlip: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={onFlip} className={`grid h-11 w-14 flex-none place-items-center ${ring}`}>
      <span className={`flex h-7 w-12 items-center rounded-full border border-[var(--sf-bg)] p-[3px] transition-colors ${on ? "justify-end bg-[var(--sf-bg)]" : "justify-start"}`}>
        <span className={`h-5 w-5 rounded-full ${on ? "bg-[var(--sf-text)]" : "bg-[var(--sf-bg)]"}`} />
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
      className="pointer-events-none sticky z-[45] p-3 outline-none sm:p-6"
      style={{ bottom: above ? "calc(56px + env(safe-area-inset-bottom))" : "env(safe-area-inset-bottom)" }}
    >
      <div className="pointer-events-auto max-h-[70svh] max-w-[700px] overflow-y-auto rounded-[20px] bg-[var(--sf-text)] p-5 text-[var(--sf-bg)] shadow-[0_16px_40px_-12px_rgb(0_0_0/0.45)]">
        {open ? (
          <div className="grid gap-4">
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
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4 sm:flex-nowrap">
            <p className="min-w-0 basis-full text-sm leading-relaxed sm:flex-1 sm:basis-0">
              {w.tools[first].ask}{" "}
              <button type="button" onClick={() => setSet({})} className={link}>
                {w.details}
              </button>
            </p>
            <div className="flex w-full flex-none gap-2.5 sm:w-auto">
              <button type="button" onClick={say("no")} className={outlined}>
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
