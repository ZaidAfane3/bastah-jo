"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Lang } from "./content";
import { dkBtn } from "./dash/Button";
import { DkIcon } from "./dash/Icon";
import { merchantCall, onServer } from "./merchantApi";
import { creditsShown, creditsState, PHOTO_CREDITS_HREF, photosText, type PhotoCreditsInfo } from "./photoCredits";
import { CountUp, StatusGlyph } from "./payLook";

/* «رصيد الصور» / "Photo credits" in Settings (owner, 30 Dec 2026; components/photoCredits.ts): the free photos left this
   month, the credits he bought, and the way to buy more (PhotoCredits.tsx). Not shown in the tour, nor while «حسّن الصورة»
   is off in Diwan, unless he has credits, a request or a record to see. */

export const creditWords = {
  en: {
    title: "Photo credits",
    free: "Free photos left this month",
    left: (n: number, of: number) => `${n} of ${of}`,
    credits: "Your credits",
    order: "“Improve photo” uses your plan's free photos first, then your credits. Credits don't expire, and they stay if you change your plan.",
    off: "“Improve photo” is off right now. Your credits stay as they are.",
    waiting: (photos: string) => `Your payment for ${photos} is waiting for confirmation.`,
    buy: "Buy credits",
    see: "See your request",
    history: "See your credits",
  },
  ar: {
    title: "رصيد الصور",
    free: "صورك المجانية المتبقية هذا الشهر",
    left: (n: number, of: number) => `${n} من ${of}`,
    credits: "رصيدك",
    order: "تستخدم «حسّن الصورة» صور باقتك المجانية أولًا، ثم رصيدك. لا تنتهي صلاحية الرصيد، ويبقى لك إن غيّرت باقتك.",
    off: "«حسّن الصورة» متوقفة الآن. يبقى رصيدك كما هو.",
    waiting: (photos: string) => `دفعتك عن ${photos} بانتظار التأكيد.`,
    buy: "اشترِ رصيدًا",
    see: "شاهد طلبك",
    history: "شاهد رصيدك",
  },
};

/** The two counts, on the card and on the page */
export function CreditCounts({ lang, info }: { lang: Lang; info: PhotoCreditsInfo }) {
  const w = creditWords[lang];
  const item = (label: string, value: React.ReactNode) => (
    <div className="rounded-[14px] bg-soft px-4 py-3.5">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="mt-1 text-[20px] font-bold leading-tight tabular-nums">{value}</dd>
    </div>
  );
  return (
    <dl className="grid gap-2.5 sm:grid-cols-2">
      {/* the words stay as they are for the whole number: only its digits run */}
      {item(w.credits, <CountUp n={info.credits}>{(shown) => photosText(info.credits, lang).replace(/[\d,]+/, shown)}</CountUp>)}
      {info.on && item(w.free, w.left(Math.max(0, info.limit - info.used), info.limit))}
    </dl>
  );
}

export function PhotoCreditsCard({ lang, className }: { lang: Lang; className: string }) {
  const w = creditWords[lang];
  const [info, setInfo] = useState<PhotoCreditsInfo | null>(null);
  useEffect(() => {
    if (!onServer()) return;
    let on = true;
    void merchantCall("/api/photo-credits", "GET").then((r) => {
      const s = creditsState(r);
      if (on && s.is === "ready") setInfo(s.info);
    });
    return () => void (on = false);
  }, []);
  if (!info || !creditsShown(info)) return null;
  const waits = info.request?.status === "waiting" ? info.request : null;
  return (
    <section id="photo-credits" aria-labelledby="photo-credits-title" className={`${className} scroll-mt-24`}>
      <h2 id="photo-credits-title" className="mb-5 flex items-center gap-3 text-[17px] !font-bold [&>svg:first-child]:-ms-1">
        <DkIcon name="image" size={22} />
        {w.title}
      </h2>
      <CreditCounts lang={lang} info={info} />
      <p className="mt-3 text-[13px] leading-relaxed text-muted">{info.on ? w.order : w.off}</p>
      {waits && <p role="status" className="mt-3 flex gap-2.5 rounded-[14px] bg-dk-warn-tint px-3.5 py-3 text-[13px] leading-relaxed text-fg"><StatusGlyph is="waiting" size={18} className="mt-0.5 text-dk-warn" />{w.waiting(photosText(waits.credits, lang))}</p>}
      <Link href={PHOTO_CREDITS_HREF} className={dkBtn(info.on && !waits ? "ink" : "ghost", "md", "mt-4")}>
        {waits ? w.see : info.on ? w.buy : w.history}
      </Link>
    </section>
  );
}
