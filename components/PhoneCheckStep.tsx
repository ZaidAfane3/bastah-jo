"use client";

import { useEffect, useRef, useState } from "react";
import { EmailCodeStep, StepIcon } from "./EmailCodeStep";
import { checkPhoneCode, keepPhoneStep, phoneStep, sendPhoneCode, type PhoneSend } from "./phoneCheck";
import { usePrefs } from "./Prefs";

/* The sign-up's last step, while WhatsApp codes are on: the account is made and signed in, and its number can be confirmed
   with a code by WhatsApp (phoneCheck.ts). It opens as soon as the account is made and sends the code itself. Loaded again,
   it comes back with the code already sent: a new one would end the one on his phone. Whatever comes of it, he goes on. */

const words = {
  en: { sending: "Sending a 6-digit code to your number on WhatsApp…", going: "Loading…" },
  ar: { sending: "جارٍ إرسال رمز من 6 أرقام إلى رقمك على واتساب…", going: "جارٍ التحميل…" },
};

type Sent = { to: string; sent: boolean; locked: boolean };

/** `onDone`: confirmed, left for later, or nothing to confirm */
export function PhoneCheckStep({ title, hint, backLabel, onDone }: { title: string; hint: string; backLabel: string; onDone: () => void }) {
  const { lang } = usePrefs();
  const w = words[lang];
  const [at, setAt] = useState<Sent | null>(() => {
    const k = phoneStep();
    return k?.to ? { to: k.to, sent: k.sent === true, locked: k.locked === true } : null;
  });
  const [going, setGoing] = useState(false);
  const over = useRef(false);
  const end = () => {
    over.current = true;
    setGoing(true);
    onDone();
  };
  const keep = (s: PhoneSend): Sent => {
    const now = { to: s.to, sent: s.answer === "ok", locked: s.answer === "locked" };
    const k = phoneStep();
    if (k && !over.current) keepPhoneStep({ ...k, ...now });
    return now;
  };
  useEffect(() => {
    if (at) return;
    void sendPhoneCode(lang).then((s) => {
      if (over.current) return;
      /* asked only when there is a number to name and it isn't confirmed already */
      if (s.checked || s.password || !s.to) end();
      else setAt(keep(s));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (at && !going)
    return (
      <EmailCodeStep
        title={title}
        to={at.to}
        sent={at.sent}
        locked={at.locked}
        by="phone"
        hint={hint}
        backLabel={backLabel}
        onSubmit={async (code) => {
          const r = await checkPhoneCode(code);
          if (r === "ok") end();
          return r;
        }}
        onResend={async () => {
          const s = await sendPhoneCode(lang);
          /* confirmed meanwhile, in another tab; or the sign-up was too long ago: later, in Settings */
          if (s.checked || s.password) end();
          else if (s.answer === "ok") keep(s);
          return s.answer;
        }}
        onBack={end}
      />
    );
  return (
    <div className="space-y-6">
      <div>
        <StepIcon by="phone" />
        <h1 className="mt-4 text-2xl font-extrabold">{title}</h1>
        <p role="status" className="mt-2 text-sm text-muted">{going ? w.going : w.sending}</p>
      </div>
      {!going && (
        <div className="flex flex-col items-start gap-3 text-sm max-sm:gap-0 max-sm:[&>button]:min-h-[44px]">
          <button type="button" onClick={end} className="font-semibold text-muted underline-offset-4 hover:text-fg hover:underline">
            {backLabel}
          </button>
          <p className="text-xs text-muted">{hint}</p>
        </div>
      )}
    </div>
  );
}
