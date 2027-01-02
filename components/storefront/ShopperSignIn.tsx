"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Msg } from "../message";
import { useSaid, useSending } from "../useSending";
import { secondsText } from "../arCount";
import { codeDigits } from "../digits";
import { seeOpened } from "../seeOpened";
import { supportLinks, usePublicSettings } from "../platformPublic";
import { EMAIL_MAX } from "../limits";
import { longCode, LongCodeInput, longReady } from "../LongCode";
import { visitorEmail } from "../safeOrder";
import { I, meNow, post, RED, refreshShopper, TINT, type Lang } from "./ShopperAccount";
import { W } from "./shopperWords";
import { P, card, cardRadius, field, fieldRadius, primaryBtn, primaryStyle } from "./shopperLooks";

/* ---------------- sign-in: the email, then the code ---------------- */

export function SignIn({ lang, langSwitch, onDone, onClose }: { lang: Lang; /* the store's language button (LangSwitch.tsx) */ langSwitch?: ReactNode; onDone: () => void; onClose: () => void }) {
  const w = W[lang];
  const support = supportLinks(usePublicSettings());
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  /* the code is one of letters and digits, sent when many were asked for (server/longCodes.ts). The answer never says so
     (it would tell whether the email has an account): he says it, or pastes it. */
  const [long, setLong] = useState(false);
  /* (the email and the code can't change while they are sent: what the page says next is about them) */
  const form = useSending();
  const [error, setError] = useSaid([step, email, code, long], lang);
  /* a code sent whose answer was lost */
  const lost = useRef(false);
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  const emailBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    (step === "code" ? codeBox : emailBox).current?.focus({ preventScroll: true });
  }, [step, long]);
  /* what went wrong, and the button under it: over the keyboard on a phone */
  useEffect(() => {
    if (error) seeOpened(form.hold.current?.querySelector("[data-save-state]"));
  }, [error, form.hold]);
  const why = (status: number, result: unknown): Msg => (l) => (result === "slow-down" || status === 429 ? W[l].slow : result === "off" ? W[l].off : result === "invalid" ? W[l].errEmail : W[l].net);

  const send = async () => {
    setError("");
    if (!visitorEmail(email)) return setError((l) => W[l].errEmail);
    const r = await form.send(() => post("/api/shopper/code", { email, lang }));
    if (!r) return;
    if (r.json?.result !== "sent") return setError(why(r.status, r.json?.result));
    form.reset();
    setStep("code");
    setCode("");
    setWait(typeof r.json.resend === "number" ? r.json.resend : 60);
  };
  const check = async () => {
    setError("");
    if (!(long ? longReady(code) : /^\d{6}$/.test(code))) return setError((l) => long ? W[l].longBad : W[l].codeShort);
    const r = await form.send(() => post("/api/shopper/verify", { email, code }));
    if (!r) return;
    const ok = r.json?.result === "ok";
    /* no answer, now or the time before: that try may have signed him in and used the code up, so "wrong" would not be
       true. The server is asked who is signed in */
    const unsure = r.status === 0 || r.status >= 500;
    if (ok || unsure || lost.current) await refreshShopper();
    if (ok || ((unsure || lost.current) && meNow().status === "in")) return onDone();
    lost.current = unsure;
    setError(r.json?.result === "wrong" || r.json?.result === "invalid" ? (l) => W[l].wrong : why(r.status, r.json?.result));
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-2 flex items-center justify-between gap-3">
        <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
          <span className="rotate-180">{P.chevron}</span>
          {lang === "ar" ? "العودة إلى المتجر" : "Back to the store"}
        </button>
        {langSwitch}
      </div>
      <div className={`${card} p-5 sm:p-6`} style={cardRadius}>
        <span className="mb-3 grid h-10 w-10 place-items-center rounded-full" style={{ background: TINT }}>{I.user}</span>
        <h1 className="mb-2 text-xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{step === "email" ? w.signIn : w.codeTitle}</h1>
        {/* (not over the code on a phone: it would push Confirm, and what went wrong, under the keyboard) */}
        <p className={`mb-4 text-sm leading-relaxed opacity-75 ${step === "code" ? "max-md:hidden" : ""}`}>{w.together}</p>
        <form
          ref={form.hold}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.busy) void (step === "email" ? send() : check());
          }}
        >
          {step === "email" ? (
            <>
              <label htmlFor="shopper-email" className="mb-2 block text-sm font-bold">{w.email}</label>
              <input
                ref={emailBox}
                id="shopper-email"
                dir="ltr"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={EMAIL_MAX}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!error || undefined}
                aria-describedby="shopper-email-hint"
                className={`${field} text-start`}
                style={fieldRadius}
              />
              <p id="shopper-email-hint" className="mt-2 text-xs opacity-60 max-md:opacity-75">{w.emailHint}</p>
            </>
          ) : (
            <>
              <p className="mb-4 text-sm leading-relaxed [overflow-wrap:anywhere]">{w.codeSent.replace("{email}", `\u2066${visitorEmail(email)}\u2069`)}</p>
              <label htmlFor="shopper-code" className="mb-2 block text-sm font-bold">{long ? w.codeLong : w.code}</label>
              {long ? (
                <LongCodeInput ref={codeBox} id="shopper-code" value={code} onChange={setCode} aria-invalid={!!error || undefined} className={`${field} text-lg font-bold`} style={fieldRadius} />
              ) : (
                <input
                  ref={codeBox}
                  id="shopper-code"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="••••••"
                  value={code}
                  onChange={(e) => {
                    if (/[a-z]/i.test(e.target.value)) {
                      setLong(true);
                      setCode(longCode(e.target.value));
                    } else setCode(codeDigits(e.target.value));
                  }}
                  aria-invalid={!!error || undefined}
                  className={`${field} text-center text-xl font-bold tracking-[0.5em]`}
                  style={fieldRadius}
                />
              )}
              <button type="button" onClick={() => { setLong(!long); setCode(""); }} className="mt-3 min-h-8 text-sm max-md:relative max-md:-mb-2 max-md:mt-1 max-md:min-h-11 font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">{long ? w.toDigits : w.toLong}</button>
            </>
          )}
          {error && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: RED }}>{error}</p>}
          {/* (aria-disabled, not disabled: that would drop the keyboard's place) */}
          <button type="submit" aria-disabled={form.busy} data-save-state="" className={`${primaryBtn} mt-5 w-full aria-disabled:opacity-60`} style={primaryStyle}>
            {form.busy ? (step === "email" ? w.sending : w.checking) : step === "email" ? w.sendCode : w.confirm}
          </button>
        </form>
        {step === "code" ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            <button type="button" disabled={wait > 0 || form.busy} onClick={() => void send()} className="min-h-8 font-bold max-md:min-h-11 text-[var(--sf-primarytext,var(--sf-primary))] hover:underline disabled:font-medium disabled:text-sf-text/50 disabled:no-underline">
              {wait > 0 ? w.resendIn.replace("{s}", secondsText(wait, lang)) : w.resend}
            </button>
            <button type="button" disabled={form.busy} onClick={() => setStep("email")} className="min-h-8 font-semibold max-md:min-h-11 opacity-70 hover:underline">{w.changeEmail}</button>
            {/* the answer is the same whether a code went or not (it would tell who has an account), so this is always here */}
            {support.mailto && <p className="mt-2 w-full text-xs leading-relaxed opacity-75 [overflow-wrap:anywhere]">{w.noCode} <a href={support.mailto} dir="ltr" className="inline-block font-bold underline">{support.email}</a></p>}
          </div>
        ) : (
          <p className="mt-4 text-xs leading-relaxed opacity-60 max-md:opacity-75">{w.madeByOrder}</p>
        )}
      </div>
    </div>
  );
}
