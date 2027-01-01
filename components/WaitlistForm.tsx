"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Lang } from "./content";
import { FlagJO } from "./Flag";
import { CONTACT_HUMAN_MS, WAITLIST_LIMITS } from "./limits";
import { isJordanMobile, typedPhone } from "./phone";
import { hasErrors, RequiredMark, RequiredNote, requiredNote } from "./Required";
import { visitorEmail } from "./safeOrder";
import { sendChange } from "./sendChange";

/* The sign-up page's "Create account" tab while Diwan's Waitlist mode is on (platform setting waitlist, server/waitlist.ts):
   Bastah isn't open yet, so instead of an account the visitor leaves a name, an email, a mobile if they like and what
   they sell, and the team tells them when it opens (owner, 1 Jan 2027). POST /api/waitlist. Everything else on the page
   (signing in, guest mode) stays as it is. `onOpen`: Waitlist mode was turned off meanwhile (the server answers "open"):
   the page shows the usual sign-up form again. */

export const WAITLIST_WORDS = {
  en: {
    tab: "Join the waitlist",
    title: "Bastah opens soon",
    lead: "We're getting ready to open. Leave your details and we'll email you as soon as you can open your store. Meanwhile, look around the website and try the demo.",
    name: "Full name",
    namePh: "Your name",
    email: "Email",
    emailPh: "name@example.com",
    phone: "Mobile (optional)",
    phonePh: "7X XXX XXXX",
    sells: "What do you sell?",
    sellsPh: "For example: perfumes, clothes, homemade sweets",
    send: "Join the waitlist",
    sending: "Sending…",
    needName: "Write your name.",
    needEmail: "Write your email, so we can tell you.",
    badEmail: "That email doesn't look right.",
    badPhone: "Write a Jordanian mobile number, or leave it empty.",
    needSells: "Tell us what you sell, in a few words.",
    slow: "Too many tries from this connection. Wait a few minutes and try again.",
    failed: "That didn't go through. Check your connection and try again.",
    doneTitle: "You're on the list",
    done: "Thank you. We'll email {email} when Bastah opens.",
    alreadyTitle: "You're already on the list",
    already: "{email} is already on our waitlist, so there's nothing more to do. We'll contact you as soon as Bastah opens. We've kept the details you just sent.",
    again: "Use another email",
  },
  ar: {
    tab: "انضم إلى قائمة الانتظار",
    title: "بسطة تفتح قريبًا",
    lead: "نستعد للافتتاح. اترك بياناتك وسنراسلك بالبريد الإلكتروني فور أن تستطيع فتح متجرك. وإلى ذلك الحين، تصفّح الموقع وجرّب المنصة.",
    name: "الاسم الكامل",
    namePh: "اسمك",
    email: "البريد الإلكتروني",
    emailPh: "name@example.com",
    phone: "رقم الجوال (اختياري)",
    phonePh: "7X XXX XXXX",
    sells: "ماذا تبيع؟",
    sellsPh: "مثلًا: عطور، ملابس، حلويات منزلية",
    send: "انضم إلى قائمة الانتظار",
    sending: "جارٍ الإرسال…",
    needName: "اكتب اسمك.",
    needEmail: "اكتب بريدك الإلكتروني لنخبرك.",
    badEmail: "يبدو أن البريد الإلكتروني غير صحيح.",
    badPhone: "اكتب رقم جوال أردنيًا، أو اتركه فارغًا.",
    needSells: "أخبرنا بكلمات قليلة ماذا تبيع.",
    slow: "محاولات كثيرة من هذا الاتصال. انتظر بضع دقائق وحاول مجددًا.",
    failed: "لم يتم الإرسال. تحقّق من اتصالك وحاول مجددًا.",
    doneTitle: "أصبحت في القائمة",
    done: "شكرًا لك. سنراسلك على {email} عند افتتاح بسطة.",
    alreadyTitle: "أنت مسجّل في القائمة مسبقًا",
    already: "البريد {email} مسجّل مسبقًا في قائمة الانتظار، فلا داعي لفعل أي شيء آخر. سنتواصل معك فور افتتاح بسطة. وحفظنا البيانات التي أرسلتها الآن.",
    again: "استخدم بريدًا آخر",
  },
} as const;

type Box = "name" | "email" | "phone" | "sells";
type Why = "needName" | "needEmail" | "badEmail" | "badPhone" | "needSells";
const EMPTY: Record<Box, string> = { name: "", email: "", phone: "", sells: "" };

const inputClass =
  "h-12 w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
const bad = "!border-rose-500 focus:!ring-rose-500/25";

export function WaitlistForm({ lang, onOpen }: { lang: Lang; onOpen?: () => void }) {
  const w = WAITLIST_WORDS[lang];
  const id = useId();
  const [form, setForm] = useState(EMPTY);
  const [errs, setErrs] = useState<Partial<Record<Box, Why>>>({});
  const [note, setNote] = useState<"slow" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState<{ email: string; already: boolean } | null>(null);
  /* a box no person sees: a script that fills every box is answered as if it joined, and nothing is kept */
  const [trap, setTrap] = useState("");
  const opened = useRef(0);
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => void (opened.current = Date.now()), []);

  const check = (): Partial<Record<Box, Why>> => ({
    ...(form.name.trim().length >= 2 ? {} : { name: "needName" as const }),
    ...(visitorEmail(form.email) ? {} : { email: form.email.trim() ? ("badEmail" as const) : ("needEmail" as const) }),
    ...(!form.phone.trim() || isJordanMobile(form.phone) ? {} : { phone: "badPhone" as const }),
    ...(form.sells.trim().length >= 2 ? {} : { sells: "needSells" as const }),
  });

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const box = e.currentTarget;
    const found = check();
    setErrs(found);
    setNote(null);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => box.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setBusy(true);
    /* the server takes a form sent sooner than this for a script's: a quick person waits the rest of it out */
    const early = CONTACT_HUMAN_MS - (Date.now() - opened.current);
    if (early > 0) await new Promise((go) => setTimeout(go, early));
    const email = visitorEmail(form.email);
    const r = await sendChange("/api/waitlist", "POST", {
      name: form.name.trim(),
      email,
      phone: form.phone.trim(),
      sells: form.sells.trim(),
      lang,
      website: trap,
      took: Date.now() - opened.current,
    });
    setBusy(false);
    if (r.ok && r.data?.result === "ok") {
      setJoined({ email, already: r.data?.already === true });
      setForm(EMPTY);
      requestAnimationFrame(() => done.current?.focus());
      return;
    }
    if (r.status === 409 && r.data?.result === "open") return onOpen?.();
    const fields = ((r.data?.fields ?? []) as string[]).filter((f): f is Box => f in EMPTY);
    if (r.status === 400 && fields.length) {
      const why: Record<Box, Why> = { name: "needName", email: "badEmail", phone: "badPhone", sells: "needSells" };
      setErrs(Object.fromEntries(fields.map((f) => [f, why[f]])));
      return;
    }
    setNote(r.status === 429 ? "slow" : "failed");
  };

  if (joined) {
    return (
      <div ref={done} tabIndex={-1} role="status" className="mt-8 rounded-2xl bg-success-fill/40 p-6 text-center outline-none">
        <h2 className="text-lg font-bold">{joined.already ? w.alreadyTitle : w.doneTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed">
          {(joined.already ? w.already : w.done).split("{email}")[0]}
          <bdi dir="ltr" className="font-semibold">{joined.email}</bdi>
          {(joined.already ? w.already : w.done).split("{email}")[1]}
        </p>
        <button type="button" onClick={() => setJoined(null)} className="mt-4 text-sm font-semibold text-primary underline-offset-2 hover:underline">
          {w.again}
        </button>
      </div>
    );
  }

  const field = (k: Box) => ({
    id: `${id}-${k}`,
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = k === "phone" ? typedPhone(e.target.value) : e.target.value;
      setForm((f) => ({ ...f, [k]: v }));
      if (errs[k]) setErrs((x) => ({ ...x, [k]: undefined }));
    },
    "aria-invalid": !!errs[k],
    "aria-describedby": errs[k] ? `${id}-${k}-err` : undefined,
  });
  const err = (k: Box) => {
    const why = errs[k];
    return why ? <p id={`${id}-${k}-err`} className="mt-1.5 text-xs text-rose-600">{w[why]}</p> : null;
  };
  const label = (k: Box, text: string, required = true) => (
    <label htmlFor={`${id}-${k}`} className="mb-2 block text-sm font-semibold">
      {text}
      {required && <RequiredMark />}
    </label>
  );

  return (
    <form onSubmit={(e) => void submit(e)} className="mt-8 space-y-5 max-sm:mt-6" noValidate>
      <div>
        <h2 className="text-xl font-extrabold tracking-tight">{w.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{w.lead}</p>
      </div>
      <RequiredNote text={requiredNote[lang]} show={hasErrors(errs)} />
      <div aria-hidden className="sr-only">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </label>
      </div>
      <div>
        {label("name", w.name)}
        <input {...field("name")} maxLength={WAITLIST_LIMITS.name} autoComplete="name" placeholder={w.namePh} aria-required className={`${inputClass} ${errs.name ? bad : ""}`} />
        {err("name")}
      </div>
      <div>
        {label("email", w.email)}
        <input {...field("email")} type="email" dir="ltr" maxLength={WAITLIST_LIMITS.email} autoComplete="email" placeholder={w.emailPh} aria-required className={`${inputClass} ${errs.email ? bad : ""}`} />
        {err("email")}
      </div>
      <div>
        {label("phone", w.phone, false)}
        <span dir="ltr" className={`flex h-12 items-center overflow-hidden rounded-xl border border-control bg-card text-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 ${errs.phone ? "!border-rose-500" : ""}`}>
          <span className="flex h-full items-center gap-2 border-e border-fg/15 bg-soft/60 px-3 font-semibold">
            <FlagJO />
            +962
          </span>
          <input {...field("phone")} type="tel" inputMode="tel" autoComplete="tel-national" placeholder={w.phonePh} className="h-full flex-1 bg-transparent px-3 outline-none max-sm:w-0 placeholder:text-muted/70" />
        </span>
        {err("phone")}
      </div>
      <div>
        {label("sells", w.sells)}
        <input {...field("sells")} maxLength={WAITLIST_LIMITS.sells} placeholder={w.sellsPh} aria-required className={`${inputClass} ${errs.sells ? bad : ""}`} />
        {err("sells")}
      </div>
      <button
        type="submit"
        disabled={busy}
        className="h-12 w-full rounded-xl bg-ink text-sm font-semibold text-onink transition enabled:hover:-translate-y-0.5 enabled:hover:bg-deep disabled:cursor-wait disabled:opacity-70"
      >
        {busy ? w.sending : w.send}
      </button>
      {note && (
        <p role="alert" className="text-center text-sm text-rose-600">
          {w[note]}
        </p>
      )}
    </form>
  );
}
