"use client";

import { useEffect, useRef, useState } from "react";
import { EmailCodeStep } from "./EmailCodeStep";
import { shownMobile } from "./phone";
import { checkPhoneCode, sendPhoneCode, type PhoneSend } from "./phoneCheck";
import { usePrefs } from "./Prefs";
import { PASSWORD } from "./safe";
import { useSaveHold } from "./saveHold";
import { codeField } from "./TwoStepSettings";
import { whyRefused } from "./whyRefused";

/* Settings: whether the account's mobile is confirmed, and confirming it with a code by WhatsApp (server/phoneCheck.ts).
   Drawn only while WhatsApp codes are on. The account's password comes first (app/api/account/phone): a confirmed number
   can get a forgotten password's code, so an open screen alone must not confirm one. The number is changed in the account details above, which makes it unconfirmed
   again. */

const words = {
  en: {
    title: "Your mobile number",
    yes: "Confirmed",
    no: "Not confirmed",
    why: "Confirm it with a code on WhatsApp. If you forget your password, you can then get the code there too.",
    whyYes: "If you forget your password, you can get the code on WhatsApp too.",
    password: "Your password",
    needed: "Type your password.",
    wrong: "The password isn't right.",
    tries: "Too many tries. Wait a few minutes and try again.",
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
    password: "كلمة المرور",
    needed: "اكتب كلمة المرور.",
    wrong: "كلمة المرور غير صحيحة.",
    tries: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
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
  /* kept while the code's box is open, for "Send a new code" */
  const [password, setPassword] = useState("");
  const passwordBox = useRef<HTMLInputElement>(null);
  const hold = useSaveHold<HTMLFormElement>(busy);
  const [error, setError] = useState<PhoneSend["answer"] | "needed" | "wrong-password" | "tries" | null>(null);
  const passwordBad = error === "needed" || error === "wrong-password";
  useEffect(() => {
    if (passwordBad) passwordBox.current?.focus();
  }, [passwordBad]);
  /* opened with a link to it (#phone-check, as the notices about the number have): it is drawn only once the server
     answered, so the browser itself found nothing to scroll to */
  useEffect(() => {
    if (window.location.hash !== "#phone-check") return;
    document.getElementById("phone-check")?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  const close = () => {
    setTo("");
    setPassword("");
  };
  const finish = () => {
    close();
    setError(null);
    setDone(true);
    onChecked();
  };
  /* a refusal before any code: about the password, or about the sending */
  const refused = (s: PhoneSend) => setError(s.password === "wrong" ? "wrong-password" : s.password ? "needed" : s.answer === "slow-down" && !s.to ? "tries" : s.answer);
  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!password) return setError("needed");
    setBusy(true);
    setError(null);
    const s = await sendPhoneCode(lang, password);
    setBusy(false);
    if (s.checked) return finish();
    if (s.answer === "ok") setTo(s.to);
    else refused(s);
  };
  const why = !error ? "" : error === "needed" ? w.needed : error === "wrong-password" ? w.wrong : error === "tries" ? w.tries : error === "slow-down" ? w.slow : error === "locked" ? w.locked : (typeof error === "object" && whyRefused(lang, error.refused)) || w.failed;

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
            const s = await sendPhoneCode(lang, password);
            if (s.checked) finish();
            /* the password was changed meanwhile: asked for again */
            else if (s.password) {
              close();
              refused(s);
            }
            return s.answer;
          }}
          onBack={close}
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
      {!checked && (
        <form ref={hold} onSubmit={(e) => void start(e)} noValidate className="mt-4">
          <label htmlFor="phone-check-password" className="mb-1.5 block text-xs font-semibold text-muted">{w.password}</label>
          <input
            ref={passwordBox}
            id="phone-check-password"
            type="password"
            autoComplete="current-password"
            maxLength={PASSWORD.max}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            aria-required
            aria-invalid={passwordBad || undefined}
            aria-describedby={why ? "phone-check-why" : undefined}
            className={`${codeField} block max-w-xs`}
          />
          {why && <p id="phone-check-why" role="alert" className="mt-3 text-sm text-rose-600">{why}</p>}
          <button type="submit" disabled={busy} className="mt-4 h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? w.sending : w.start}
          </button>
        </form>
      )}
    </section>
  );
}
