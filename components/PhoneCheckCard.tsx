"use client";

import { useState } from "react";
import { EmailCodeStep } from "./EmailCodeStep";
import { shownMobile } from "./phone";
import { checkPhoneCode, sendPhoneCode } from "./phoneCheck";
import { usePrefs } from "./Prefs";
import { whyRefused } from "./whyRefused";

/* Settings: whether the account's mobile is confirmed, and confirming it with a code by WhatsApp (server/phoneCheck.ts).
   Drawn only while WhatsApp codes are on. The number is changed in the account details above, which makes it unconfirmed
   again. */

const words = {
  en: {
    title: "Your mobile number",
    yes: "Confirmed",
    no: "Not confirmed",
    why: "Confirm it with a code on WhatsApp. If you forget your password, you can then get the code there too.",
    whyYes: "If you forget your password, you can get the code on WhatsApp too.",
    start: "Send a code on WhatsApp",
    sending: "Sending…",
    codeTitle: "Confirm your mobile number",
    later: "Not now",
    done: "Your number is confirmed.",
    failed: "We couldn't send the WhatsApp message. Try again in a moment.",
    slow: "Too many codes were sent to this number. Try again later.",
    locked: "Too many wrong tries. For your safety, wait an hour and try again.",
  },
  ar: {
    title: "رقم جوالك",
    yes: "مؤكّد",
    no: "غير مؤكّد",
    why: "أكّده برمز نرسله على واتساب. إذا نسيت كلمة المرور، يمكنك عندها استلام الرمز عليه أيضًا.",
    whyYes: "إذا نسيت كلمة المرور، يمكنك استلام الرمز على واتساب أيضًا.",
    start: "أرسل رمزًا على واتساب",
    sending: "جارٍ الإرسال…",
    codeTitle: "أكّد رقم جوالك",
    later: "ليس الآن",
    done: "تم تأكيد رقمك.",
    failed: "لم نتمكّن من إرسال رسالة واتساب. حاول مرة أخرى بعد قليل.",
    slow: "أُرسلت رموز كثيرة إلى هذا الرقم. حاول مرة أخرى لاحقًا.",
    locked: "محاولات خاطئة كثيرة. حفاظًا على أمانك، انتظر ساعة ثم حاول مرة أخرى.",
  },
};

/** `phone`: the account's saved number; `onChecked`: it was confirmed here */
export function PhoneCheckCard({ phone, checked, onChecked, className }: { phone: string; checked: boolean; onChecked: () => void; className: string }) {
  const { lang } = usePrefs();
  const w = words[lang];
  /* where the code went, partly hidden: its box is open */
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<Awaited<ReturnType<typeof sendPhoneCode>>["answer"] | null>(null);
  const finish = () => {
    setTo("");
    setDone(true);
    onChecked();
  };
  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const s = await sendPhoneCode(lang);
    setBusy(false);
    if (s.checked) return finish();
    if (s.answer === "ok") setTo(s.to);
    else setError(s.answer);
  };
  const why = !error ? "" : error === "slow-down" ? w.slow : error === "locked" ? w.locked : (typeof error === "object" && whyRefused(lang, error.refused)) || w.failed;

  if (to && !checked)
    return (
      <section id="phone-check" className={`${className} scroll-mt-24`}>
        <EmailCodeStep
          compact
          title={w.codeTitle}
          to={to}
          by="phone"
          backLabel={w.later}
          onSubmit={async (code) => {
            const r = await checkPhoneCode(code);
            if (r === "ok") finish();
            return r;
          }}
          onResend={async () => {
            const s = await sendPhoneCode(lang);
            if (s.checked) finish();
            return s.answer;
          }}
          onBack={() => setTo("")}
        />
      </section>
    );

  return (
    <section id="phone-check" className={`${className} scroll-mt-24`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{w.title}</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${checked ? "bg-success-tint text-success" : "bg-fg/10"}`}>{checked ? w.yes : w.no}</span>
      </div>
      <p className="mt-2 text-sm">
        <bdi dir="ltr" className="font-semibold">+962 {shownMobile(phone)}</bdi>
      </p>
      <p className="mt-1 text-sm text-muted">{checked ? w.whyYes : w.why}</p>
      {done && checked && <p role="status" className="mt-3 text-sm font-medium text-success">{w.done}</p>}
      {why && <p role="alert" className="mt-3 text-sm text-rose-600">{why}</p>}
      {!checked && (
        <button type="button" disabled={busy} onClick={() => void start()} className="mt-4 h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? w.sending : w.start}
        </button>
      )}
    </section>
  );
}
