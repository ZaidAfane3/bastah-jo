"use client";

import Link from "next/link";
import type { Lang } from "./content";
import { dkBtn } from "./dash/Button";
import { payPlanHref } from "./planPay";
import { usePlan } from "./planClient";
import { FEATURE_NAMES, planPhrase, type PlanFeature, type PlanId } from "./plans";

/* The calm "not in your plan" card (owner, 22 Dec 2026): which plan has the feature, one line on what it does or what
   stays as it was, and a button to the payment page with that plan picked (components/PayPlan.tsx). Nothing the merchant made is hidden by it: the page still shows it under the card. */

/** A two-tone padlock (the icon rule: a Dark line over one Lavender-tint shape) */
export function LockIcon({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <rect x="5" y="10" width="14" height="11" rx="2" fill="var(--icon-tint)" stroke="none" />
      <path d="M7 10h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM8 10V7a4 4 0 0 1 8 0v3M12 14.5v2" />
    </svg>
  );
}

export const planLockWords = {
  en: {
    title: (feature: PlanFeature, plan: PlanId | null) => `${FEATURE_NAMES[feature].en}: in ${plan ? planPhrase(plan, "en") : "a higher plan"}`,
    chip: (plan: PlanId | null) => (plan ? `In ${planPhrase(plan, "en")}` : "In a higher plan"),
    upgrade: "Upgrade",
    renew: "Renew",
    or: { upgrade: " or upgrade", renew: " or renew your plan" },
    ended: "Your plan's paid time has ended. Renew it and this comes back.",
  },
  ar: {
    title: (feature: PlanFeature, plan: PlanId | null) => `${FEATURE_NAMES[feature].ar}: ضمن ${plan ? planPhrase(plan, "ar") : "باقة أعلى"}`,
    chip: (plan: PlanId | null) => (plan ? `ضمن ${planPhrase(plan, "ar")}` : "ضمن باقة أعلى"),
    upgrade: "رقِّ باقتك",
    renew: "جدّد باقتك",
    or: { upgrade: " أو رقِّ باقتك", renew: " أو جدّد باقتك" },
    ended: "انتهت المدة المدفوعة من باقتك. جدّدها لتعود هذه الميزة.",
  },
};

/** What paying for `to` is: a higher plan, or his own once more when its paid days ended; null: there is none to pay for.
    Every button and every sentence beside one asks this, so they always say the same. */
export type PayKind = "upgrade" | "renew";
export const payKind = (to: PlanId | null, own?: PlanId | null): PayKind | null => (to ? (to === own ? "renew" : "upgrade") : null);
/** The button to pay for `to` */
export const payWord = (lang: Lang, to: PlanId | null, own?: PlanId | null) => planLockWords[lang][payKind(to, own) ?? "upgrade"];
/** The end of a sentence that offers it beside something else: " or upgrade", " or renew your plan", or nothing */
export const orPay = (lang: Lang, kind: PayKind | null) => (kind ? planLockWords[lang].or[kind] : "");

/** `renewText`: in place of `text` when his own plan has it and only its paid days ended */
export function PlanLock({ lang, feature, plan, text, renewText, className = "", style }: { lang: Lang; feature: PlanFeature; plan: PlanId | null; text?: string; renewText?: string; className?: string; style?: React.CSSProperties }) {
  const w = planLockWords[lang];
  const own = usePlan()?.plan;
  const said = payKind(plan, own) === "renew" ? [renewText ?? text, w.ended].filter(Boolean).join(" ") : text;
  return (
    <section role="note" className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[18px] border border-dk-line bg-card p-5 ${className}`} style={style}>
      <LockIcon size={28} />
      <div className="min-w-0 flex-1 basis-[220px]">
        <p className="text-[15px] font-bold text-fg">{w.title(feature, plan)}</p>
        {said && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{said}</p>}
      </div>
      <Link href={payPlanHref(plan)} className={dkBtn("ink", "sm")}>
        {payWord(lang, plan, own)}
      </Link>
    </section>
  );
}
