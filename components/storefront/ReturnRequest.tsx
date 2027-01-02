"use client";

/* The store's return page (?account=returns, drawn by ShopperPages.tsx AccountView): a customer sends back products of one
   delivered order. It opens in one of three ways (server/returns.ts checks each):
   - from his orders while signed in: "#o=<order number>";
   - from the private link in the order's "delivered" email (app/return sends it on here): "#r=<token>" (after the "#", so no server or other site sees it);
   - with neither: he types the order's number and a code goes to the email saved on that order. What the page says is the
     same whether that order exists or not.
   He picks the products and how many, says why, tells the store more, may add photos, reads the store's return policy and
   sends. The page then follows the request. The form (owner's RN3 design, 27 Dec 2026: returnForm.css) is a glass card on a
   green sheet with the days left, in Bastah's colours and the store's fonts; the rest is in the store's own (--sf-*). */

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { sendChange } from "../sendChange";
import { type Msg } from "../message";
import { useBoxErrors, useSaid, useSending } from "../useSending";
import { FileDrop } from "../FileDrop";
import { pickPicture } from "../designer/image";
import { codeDigits } from "../digits";
import { PaymentMark } from "../PaymentMethodIcon";
import { PIC_SIZES, pictureProps } from "../picture";
import { longCode, LongCodeInput, longReady } from "../LongCode";
import { imageRules } from "../safe";
import { colourName } from "../safeOrder";
import { lineName } from "../productWords";
import { dateText, weekdayName } from "../jordanTime";
import { DkIcon, type DkIconName } from "../dash/Icon";
import { fromFils, toFils } from "../storeNumbers";
import { piecesPaid, RETURN_NOTE_MAX, RETURN_PHOTOS, RETURN_REASONS, returnDaysLeft, returnHad, returnNoteOk, type ReturnReason, type ReturnState } from "../returnRules";
import { daysWords, RETURN_REASON_WORDS, RETURN_STATE_CUSTOMER } from "../returnsContent";
import type { CustomerOrder } from "@/server/returns";
import { dropWords, useKeptWords } from "./keptWords";
import { Jod } from "../Jod";
import "./returnForm.css";

type Lang = "ar" | "en";
export type ReturnPolicy = { title: string; text: string } | null;

const W = {
  ar: {
    title: "طلب إرجاع",
    yours: "حالة الإرجاع",
    back: "العودة إلى حسابي",
    loading: "جارٍ التحميل…",
    find: "اكتب رقم طلبك، ويصل رمز إلى البريد الذي طلبت به.",
    number: "رقم الطلب",
    numberBad: "اكتب رقم الطلب كما وصلك، مثل 1042.",
    send: "أرسل الرمز",
    sending: "جارٍ الإرسال",
    sent: "إذا كان الطلب {n} مسجَّلًا ببريد إلكتروني، فسيصل الرمز إليه خلال دقائق.",
    code: "الرمز المكوّن من 6 أرقام",
    codeLong: "الرمز الموجود في الرسالة",
    toLong: "رمزي فيه أحرف وأرقام",
    toDigits: "رمزي من 6 أرقام",
    longBad: "اكتب الرمز كما هو في الرسالة.",
    confirm: "تأكيد",
    checking: "جارٍ التحقق",
    wrong: "الرمز غير صحيح أو انتهت مدته.",
    codeBad: "اكتب الأرقام الستة.",
    again: "أرسل رمزًا جديدًا",
    againIn: "رمز جديد بعد {s} ث",
    other: "رقم طلب آخر",
    noEmail: "طلبت بلا بريد إلكتروني؟ تواصل مع المتجر ليفتح لك الإرجاع.",
    ended: "انتهت مدة هذا الرابط أو أنه غير صحيح. اكتب رقم طلبك ليصلك رمز.",
    lost: "لم يعد هذا الطلب مفتوحًا هنا. أرسل رمزًا إلى بريده لتكمل، وما اخترته وكتبته ما زال محفوظًا.",
    slow: "محاولات كثيرة. حاول بعد قليل.",
    net: "تعذّر الاتصال. حاول مرة أخرى.",
    retry: "حاول مرة أخرى",
    order: "الطلب {n}",
    until: "يمكنك طلب الإرجاع حتى {d}",
    which: "ماذا تريد أن ترجع؟",
    notThis: "لا يمكن إرجاعه",
    gone: "أُرجع من قبل",
    of: "{q} من {n}",
    less: "أقل",
    more: "أكثر",
    why: "ما السبب؟",
    note: "أخبر المتجر بالتفاصيل",
    photos: "صور (اختياري)",
    photosHint: "تساعد المتجر على الرد أسرع",
    addPhotos: "أضف صورًا للمنتج",
    photoBad: "تعذّرت قراءة هذه الصورة. جرّب صورة أخرى.",
    remove: "أزل الصورة",
    policy: "سياسة الإرجاع في هذا المتجر",
    noPolicy: "لم يكتب المتجر سياسة إرجاع. اسأله من يدفع توصيل الإرجاع قبل أن ترسل المنتج.",
    submit: "أرسل طلب الإرجاع",
    submitting: "جارٍ الإرسال",
    pick: "اختر منتجًا واحدًا على الأقل.",
    pickWhy: "اختر السبب.",
    noteBad: "اكتب للمتجر تفاصيل المشكلة.",
    total: "المجموع",
    totalAfter: "المجموع بعد الخصم",
    done: "وصل طلبك إلى المتجر",
    doneText: "سيراجعه المتجر، ونرسل لك بريدًا عند الرد.",
    doneNoMail: "سيراجعه المتجر، ويظهر الرد في هذه الصفحة.",
    follow: "طلب الإرجاع",
    steps: ["أُرسل", "قُبل", "وصل المتجر", "أُعيد المبلغ"],
    refuse: "سبب المتجر",
    backMoney: "أُعيد إليك",
    states: {
      off: "لا يستقبل هذا المتجر طلبات إرجاع هنا. تواصل معه مباشرة.",
      "not-delivered": "يمكنك طلب الإرجاع بعد استلام الطلب.",
      refunded: "أُعيد مبلغ هذا الطلب، فلا يوجد ما يُرجع.",
      cancelled: "أُلغي هذا الطلب، فلا يوجد ما يُرجع.",
      late: "انتهت مدة الإرجاع لهذا الطلب ({d} بعد التوصيل).",
      none: "لا يوجد في هذا الطلب ما يمكن إرجاعه.",
      many: "لكل طلب إرجاع واحد فقط. تواصل مع المتجر إن احتجت شيئًا آخر.",
    },
    failed: "لم يُرسل الطلب. حاول مرة أخرى.",
    changed: "تغيّر ما يمكن إرجاعه من هذا الطلب. راجع اختيارك ثم أرسله.",
    full: "تعذّر حفظ الصور الآن. أرسل الطلب بلا صور.",
  },
  en: {
    title: "Request a return",
    yours: "Your return",
    back: "Back to my account",
    loading: "Loading…",
    find: "Type your order number, and a code goes to the email you ordered with.",
    number: "Order number",
    numberBad: "Type the order number as you got it, such as 1042.",
    send: "Send the code",
    sending: "Sending",
    sent: "If order {n} was placed with an email, the code reaches it within minutes.",
    code: "The 6-digit code",
    codeLong: "The code from the email",
    toLong: "My code has letters and numbers",
    toDigits: "My code is 6 digits",
    longBad: "Type the code as it is in the email.",
    confirm: "Confirm",
    checking: "Checking",
    wrong: "The code is wrong or has expired.",
    codeBad: "Type the six digits.",
    again: "Send a new code",
    againIn: "New code in {s}s",
    other: "Another order number",
    noEmail: "Ordered without an email? Contact the store and it can open the return for you.",
    ended: "This link has ended or isn't right. Type your order number to get a code.",
    lost: "This order is no longer open here. Send a code to its email to go on. What you chose and wrote is still kept.",
    slow: "Too many tries. Try again shortly.",
    net: "Couldn't connect. Try again.",
    retry: "Try again",
    order: "Order {n}",
    until: "You can ask for a return until {d}",
    which: "What do you want to return?",
    notThis: "Can't be returned",
    gone: "Already returned",
    of: "{q} of {n}",
    less: "Fewer",
    more: "More",
    why: "Why?",
    note: "Tell the store more",
    photos: "Photos (optional)",
    photosHint: "They help the store answer sooner",
    addPhotos: "Add photos of the product",
    photoBad: "This picture couldn't be read. Try another one.",
    remove: "Remove the photo",
    policy: "This store's return policy",
    noPolicy: "This store hasn't written a return policy. Ask it who pays the return delivery before you send the product.",
    submit: "Send the return request",
    submitting: "Sending",
    pick: "Choose at least one product.",
    pickWhy: "Choose why.",
    noteBad: "Tell the store what the problem is.",
    total: "Total",
    totalAfter: "Total after the discount",
    done: "Your request reached the store",
    doneText: "The store will look at it, and you'll get an email with its answer.",
    doneNoMail: "The store will look at it, and its answer shows on this page.",
    follow: "Return request",
    steps: ["Sent", "Accepted", "At the store", "Money returned"],
    refuse: "The store's reason",
    backMoney: "Returned to you",
    states: {
      off: "This store doesn't take return requests here. Contact it directly.",
      "not-delivered": "You can ask for a return once you have received the order.",
      refunded: "This order was refunded, so there is nothing to return.",
      cancelled: "This order was cancelled, so there is nothing to return.",
      late: "The time to return this order has passed ({d} after delivery).",
      none: "Nothing in this order can be returned.",
      many: "Each order can have one return. Contact the store if you need anything else.",
    },
    failed: "The request wasn't sent. Try again.",
    changed: "What can be returned in this order has changed. Check your choice, then send it.",
    full: "The photos can't be kept right now. Send the request without photos.",
  },
} as const;

const RED = "#c0262d"; /* an error's red (not a store colour), readable on white */
const TINT = "color-mix(in srgb, var(--sf-primary) 10%, white)";
const card = "bg-white text-[var(--sf-cardtext,#1c1917)] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
const cardStyle: CSSProperties = { borderRadius: "min(var(--sf-r2), 22px)" };
const field = "h-12 w-full border border-black/35 bg-white px-4 text-[15px] text-[#1c1917] outline-none transition focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--sf-primary)_25%,transparent)]";
const ri: CSSProperties = { borderRadius: "var(--sf-ri)" };
const primaryBtn = "inline-flex min-h-12 items-center justify-center gap-2 px-6 py-3 text-[15px] font-bold transition hover:brightness-95 disabled:opacity-60";
const primaryStyle: CSSProperties = { background: "var(--sf-primary)", color: "var(--sf-on)", borderRadius: "var(--sf-pill)" };
const linkCls = "font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline disabled:no-underline disabled:opacity-50";
/* the site's own icon for a reason; a reason none of them fits has none */
const REASON_ICON: Partial<Record<ReturnReason, DkIconName>> = { damaged: "alert", wrong: "orders", different: "image", changed: "back" };
const STEP_AT: Record<ReturnState, number> = { requested: 0, accepted: 1, received: 2, refunded: 3, refused: 0, closed: 0 };

/** What he picked, wrote and attached for one order of one store: kept while a new code opens that order again */
export type Draft = { slug: string; number: number; picked: Record<number, number>; reason: ReturnReason | null; note: string; photos: string[] };
/* his choice with only what can still be returned */
const stillThere = (picked: Draft["picked"], o: CustomerOrder): Draft["picked"] =>
  Object.fromEntries(Object.entries(picked).flatMap(([i, q]) => (o.lines[Number(i)]?.ok ? [[i, Math.min(q, o.lines[Number(i)].left)]] : [])));
/** The kept draft for the order just opened, or null: never another order's, nor another store's */
export const draftFor = (d: Draft | null, slug: string, o: CustomerOrder): Draft | null => (d && d.slug === slug && d.number === o.number ? { ...d, picked: stillThere(d.picked, o) } : null);

type Reply = { /* 0: no answer came */ status: number; json: (Record<string, unknown> & { order?: CustomerOrder }) | null };
async function ask(slug: string, what: string, body: unknown): Promise<Reply> {
  const r = await sendChange(`/api/public/store/${encodeURIComponent(slug)}/return${what}`, "POST", body, /* only reads the order: always asked anew */ { fresh: what === "/open" });
  return { status: r.status, json: r.data as Reply["json"] };
}
const digits = (v: string) => v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");

export type Key = { token: string } | { number: number };
/** Sends the request. `order`: as it is now (sent, or why it can't be asked any more); `lost`: this page may not open the
    order any more (its link ended, or he signed out), so a new code has to; `error`: the words to say, the form stays */
export async function sendReturn(slug: string, who: Key, d: Draft): Promise<{ order: CustomerOrder } | { lost: true } | { error: "net" | "slow" | "full" | "photoBad" | "noteBad" | "failed" }> {
  const lines = Object.entries(d.picked).flatMap(([i, q]) => (q > 0 ? [{ i: Number(i), q }] : []));
  const r = await ask(slug, "", { ...who, lines, reason: d.reason, note: d.note, ...(d.photos.length ? { photos: d.photos } : {}) });
  if (r.json?.result === "ok" && r.json.order) return { order: r.json.order };
  if (r.status === 404) return { lost: true };
  if (r.status === 409) {
    /* it can't be asked as this page shows it (sent already, his days ended, the store changed its choices): the order as it is now */
    const now = await ask(slug, "/open", who);
    return now.json?.order ? { order: now.json.order } : now.status === 404 ? { lost: true } : { error: now.status === 429 ? "slow" : "net" };
  }
  return { error: r.status === 0 ? "net" : r.status === 429 ? "slow" : r.json?.result === "full" ? "full" : r.json?.result === "photos" ? "photoBad" : r.json?.result === "note" ? "noteBad" : "failed" };
}
/* what the address says after its "#" */
function keyInAddress(): Key | null {
  const h = new URLSearchParams(window.location.hash.slice(1));
  const token = h.get("r") ?? "";
  if (/^[A-Za-z0-9_-]{43}$/.test(token)) return { token };
  const n = Number(h.get("o"));
  return Number.isSafeInteger(n) && n > 0 ? { number: n } : null;
}

/* what the pieces he chose were sold for, each less its share of the order's discount: what the server offers the merchant
   for them (returnNets), never more. `off`: a discount is in it, and the words beside it say so. */
function totalOf(order: CustomerOrder, chosen: [string, number][]) {
  let [paid, listed] = [0, 0];
  for (const [i, q] of chosen) {
    const l = order.lines[Number(i)];
    if (!l) continue;
    paid += piecesPaid(l.paid, q);
    listed += toFils(l.price) * q;
  }
  return { n: fromFils(paid), off: paid < listed };
}

/** The return page's width: wider while the form is open. What stands above it (PausedReturns.tsx) takes the same. */
export const returnWidth = "mx-auto max-w-xl has-[.rqf-box]:max-w-[740px]";

export function ReturnRequest({ slug, lang, prices, policy, langSwitch, onClose }: { slug: string; lang: Lang; prices: Lang; policy: ReturnPolicy; /* the store's language button (LangSwitch.tsx), beside the way back */ langSwitch?: ReactNode; /* back to his account; left out: no way back (a paused store has nothing else to open) */ onClose?: () => void }) {
  const w = W[lang];
  const [key, setKey] = useState<Key | null>(null);
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [state, setState] = useState<"loading" | "find" | "order" | "net" | "slow">("loading");
  /* why the order number is asked: its link ended, or access ended while he filled in the form */
  const [ended, setEnded] = useState<"ended" | "lost" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [number, setNumber] = useState("");
  const [just, setJust] = useState(false);

  /* the address opened last: a slower answer about the one before it never shows over it */
  const opening = useRef(0);
  const open = async () => {
    const mine = ++opening.current;
    const k = keyInAddress();
    if (!k) return setState("find");
    setState("loading");
    const r = await ask(slug, "/open", k);
    if (mine !== opening.current) return;
    if (r.json?.order) {
      const o = r.json.order;
      setKey(k);
      setDraft((d) => draftFor(d, slug, o));
      setOrder(o);
      return setState("order");
    }
    if (r.status !== 404) return setState(r.status === 429 ? "slow" : "net");
    /* not signed in (or not his): his number is already in the form, and a code opens it */
    if ("number" in k) setNumber(String(k.number));
    setEnded("token" in k ? "ended" : null);
    setState("find");
  };
  useEffect(() => {
    void open();
    const onHash = () => void open();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps -- once per store: the address is read when it opens or changes

  const found = (token: string, o: CustomerOrder) => {
    setKey({ token });
    setJust(false);
    setDraft((d) => draftFor(d, slug, o));
    setOrder(o);
    setState("order");
    try {
      /* a reload opens the same order while the link lasts */
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#r=${token}`);
    } catch {
      /* the address stays; the page works */
    }
  };

  const asking = state === "order" && order?.state === "ok";
  return (
    <div className={returnWidth}>
      <div aria-hidden className="rqf-scene" />
      {onClose && (
        <div className="mb-2 flex items-center justify-between gap-3">
          <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
            <span aria-hidden>{lang === "ar" ? "→" : "←"}</span>
            {w.back}
          </button>
          {langSwitch}
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{state === "order" && order && returnHad(order.returns) ? w.yours : w.title}</h1>
        {asking && <p className="font-bold">{w.order.split("{n}")[0]}<bdi dir="ltr">#{order.number}</bdi></p>}
      </div>
      {state === "loading" ? (
        <p role="status" className="py-12 text-center text-sm opacity-60">{w.loading}</p>
      ) : state === "net" || state === "slow" ? (
        <div className="py-12 text-center text-sm">
          <p role="alert">{w[state]}</p>
          <button type="button" onClick={() => void open()} className={`${linkCls} mt-3 max-md:mt-1 max-md:min-h-11 max-md:px-4`}>{w.retry}</button>
        </div>
      ) : state === "find" ? (
        <Find slug={slug} lang={lang} ended={ended} number={number} setNumber={setNumber} onFound={found} />
      ) : (
        order &&
        key && (
          <OrderView
            key={order.returns.length} slug={slug} lang={lang} prices={prices} order={order} who={key} policy={policy} just={just} draft={draft}
            onLost={(d) => {
              setDraft(d);
              setNumber(String(d.number));
              setEnded("lost");
              setState("find");
              window.scrollTo({ top: 0, behavior: "auto" });
            }}
            onOrder={(o) => {
              /* a request of his own waits for the store: sent now, or saved before when its answer got lost on the way */
              setJust(o.returns[0]?.status === "requested");
              setDraft(null);
              setOrder(o);
              /* still asking: he stays by the button, where the page says what changed */
              if (o.state !== "ok") window.scrollTo({ top: 0, behavior: "auto" });
            }}
          />
        )
      )}
    </div>
  );
}

/* ---------------- the order number, then the code ---------------- */

export function Find({ slug, lang, ended, number, setNumber, onFound }: { slug: string; lang: Lang; ended: "ended" | "lost" | null; number: string; setNumber: (n: string) => void; onFound: (token: string, o: CustomerOrder) => void }) {
  const w = W[lang];
  const [step, setStep] = useState<"number" | "code">("number");
  const [code, setCode] = useState("");
  /* the code is one of letters and digits, sent when many were asked for (server/longCodes.ts). The answer never says
     so (it would tell whether the order exists): he says it, or pastes it. */
  const [long, setLong] = useState(false);
  /* (the number and the code can't change while they are sent: what the page says next is about them) */
  const form = useSending();
  const [error, setError] = useSaid([step, number, code, long], lang);
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    if (step === "code") codeBox.current?.focus({ preventScroll: true });
  }, [step, long]);
  const send = async () => {
    if (!Number(number)) return setError((l) => W[l].numberBad);
    setError("");
    const r = await form.send(() => ask(slug, "/code", { number, lang }));
    if (!r) return;
    if (r.json?.result !== "sent") return setError((l) => r.status === 429 ? W[l].slow : W[l].net);
    form.reset();
    setStep("code");
    setCode("");
    setWait(typeof r.json.again === "number" ? r.json.again : 60);
  };
  const check = async () => {
    if (!(long ? longReady(code) : /^\d{6}$/.test(code))) return setError((l) => long ? W[l].longBad : W[l].codeBad);
    setError("");
    const r = await form.send(() => ask(slug, "/verify", { number, code }));
    if (!r) return;
    if (r.json?.order && typeof r.json.token === "string") return onFound(r.json.token, r.json.order);
    setError((l) => r.status === 429 ? W[l].slow : r.status === 401 || r.status === 400 ? W[l].wrong : W[l].net);
  };
  return (
    <form
      ref={form.hold}
      noValidate
      className={`${card} p-6 sm:p-8`}
      style={cardStyle}
      onSubmit={(e) => {
        e.preventDefault();
        void (step === "number" ? send : check)();
      }}
    >
      {ended && step === "number" && <p role="status" className="mb-4 px-4 py-3 text-sm" style={{ background: TINT, ...ri }}>{w[ended]}</p>}
      {step === "number" ? (
        <>
          <p className="mb-5 text-sm leading-relaxed opacity-80">{w.find}</p>
          <label htmlFor="ret-number" className="mb-2 block text-sm font-bold">{w.number}</label>
          <input id="ret-number" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="1042" value={number} onChange={(e) => setNumber(digits(e.target.value))} aria-invalid={!!error || undefined} className={field} style={ri} />
        </>
      ) : (
        <>
          <p className="mb-5 text-sm leading-relaxed">{w.sent.replace("{n}", `\u2066#${number}\u2069`)}</p>
          <label htmlFor="ret-code" className="mb-2 block text-sm font-bold">{long ? w.codeLong : w.code}</label>
          {long ? (
            <LongCodeInput ref={codeBox} id="ret-code" value={code} onChange={setCode} aria-invalid={!!error || undefined} className={`${field} text-lg font-bold`} style={ri} />
          ) : (
          <input
            ref={codeBox} id="ret-code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" value={code}
            onChange={(e) => {
              if (/[a-z]/i.test(e.target.value)) {
                setLong(true);
                setCode(longCode(e.target.value));
              } else setCode(codeDigits(e.target.value));
            }} aria-invalid={!!error || undefined} className={`${field} text-center text-xl font-bold tracking-[0.5em]`} style={ri}
          />
          )}
          <button type="button" onClick={() => { setLong(!long); setCode(""); }} className={`${linkCls} mt-3 text-sm max-md:relative max-md:-mb-3 max-md:mt-1 max-md:min-h-11`}>{long ? w.toDigits : w.toLong}</button>
        </>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: RED }}>{error}</p>}
      <button type="submit" disabled={form.busy} data-save-state="" className={`${primaryBtn} mt-6 w-full`} style={primaryStyle}>
        {form.busy ? (step === "number" ? w.sending : w.checking) : step === "number" ? w.send : w.confirm}
      </button>
      {step === "code" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <button type="button" disabled={wait > 0 || form.busy} onClick={() => void send()} className={`${linkCls} max-md:min-h-11`}>{wait > 0 ? w.againIn.replace("{s}", String(wait)) : w.again}</button>
          <button type="button" onClick={() => setStep("number")} className="font-semibold max-md:min-h-11 opacity-70 hover:underline">{w.other}</button>
        </div>
      ) : null}
      <p className="mt-5 text-xs leading-relaxed opacity-70">{w.noEmail}</p>
    </form>
  );
}

/* ---------------- the order: what comes back, or the request being followed ---------------- */

function Picture({ src, className = "h-16 w-16" }: { src?: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...pictureProps(src, PIC_SIZES.thumb)} alt="" className={`${className} shrink-0 object-cover`} style={ri} />
  ) : (
    <span aria-hidden className={`${className} shrink-0`} style={{ background: TINT, ...ri }} />
  );
}

export function OrderView({ slug, lang, prices, order, who, policy, just, draft, onOrder, onLost }: { slug: string; lang: Lang; prices: Lang; order: CustomerOrder; who: Key; policy: ReturnPolicy; just: boolean; /* what he had in the form before a new code opened this order again */ draft: Draft | null; onOrder: (o: CustomerOrder) => void; onLost: (d: Draft) => void }) {
  const w = W[lang];
  const money = (n: number): ReactNode => <Jod n={n} lang={prices} curAs="span" />;
  const day = (t: number) => dateText(t, lang, "dayMonth");
  const [picked, setPicked] = useState<Draft["picked"]>(draft?.picked ?? {});
  const [reason, setReason] = useState<ReturnReason | null>(draft?.reason ?? null);
  const [note, setNote] = useState(draft?.note ?? "");
  const [photos, setPhotos] = useState<string[]>(draft?.photos ?? []);
  const [reading, setReading] = useState(false);
  /* what is missing or went wrong, each beside its own question; it goes once that changes */
  const [errors, setErrors] = useBoxErrors<{ why?: Msg; note?: Msg; photos?: Msg; send?: Msg }>({ why: reason, note, photos, send: [picked, reason, note, photos] }, lang);
  const id = useId();
  /* (nothing in the form changes while it is sent: what the store got is what he sees) */
  const form = useSending();
  const chosen = Object.entries(picked).filter(([, q]) => q > 0);
  /* what he chose and wrote comes back after a reload (keptWords.ts); his pictures don't */
  const words = `return:${slug}:${order.number}`;
  useKeptWords(order.state === "ok" ? words : null, { picked, reason, note }, !chosen.length && !reason && !note.trim(), (k) => {
    setPicked(k ? stillThere(k.picked, order) : {});
    setReason(k?.reason ?? null);
    setNote(k?.note ?? "");
    if (!k) setPhotos([]);
  });
  /* sent (its answer may have been lost), or it can't be asked any more */
  useEffect(() => {
    if (order.state !== "ok") dropWords(words);
  }, [order.state, words]);

  const add = async (files: File[]) => {
    setReading(true);
    setErrors({});
    let bad = false;
    for (const f of files.slice(0, RETURN_PHOTOS - photos.length)) {
      const p = await pickPicture(f, imageRules.ticket, 1600, "image/jpeg", 0.82).catch(() => null);
      if (p && "url" in p) setPhotos((l) => [...l, p.url].slice(0, RETURN_PHOTOS));
      else bad = true;
    }
    /* once every photo is in: a photo added after the error would take it away (useBoxErrors) */
    if (bad) setErrors({ photos: (l) => W[l].photoBad });
    setReading(false);
  };
  /* why it was not sent, with its question on the screen: left to the browser, the focus alone puts the first answer at the
     top of a phone's screen, and the question and the message are above it */
  const tell = (next: Parameters<typeof setErrors>[0]) => {
    setErrors(next);
    const k = (["why", "note", "photos", "send"] as const).find((x) => next[x]);
    if (!k) return;
    /* (once the message is drawn) */
    requestAnimationFrame(() => {
      const part = document.getElementById(`${id}-${k}`);
      if (!part) return;
      if (k === "why" || k === "note") part.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
      part.scrollIntoView({ block: part.offsetHeight < window.innerHeight ? "nearest" : "start" });
    });
  };
  const send = async () => {
    if (!chosen.length) return;
    const missing = { ...(reason ? {} : { why: (l: Lang) => W[l].pickWhy }), ...(returnNoteOk(note) ? {} : { note: (l: Lang) => W[l].noteBad }) };
    tell(missing);
    if (Object.keys(missing).length) return;
    const d: Draft = { slug, number: order.number, picked, reason, note, photos };
    const r = await form.send(() => sendReturn(slug, who, d));
    if (!r) return;
    if ("lost" in r) return onLost(d);
    if ("error" in r) {
      const why: Msg = (l) => W[l][r.error];
      return tell(r.error === "noteBad" ? { note: why } : r.error === "photoBad" ? { photos: why } : { send: why });
    }
    if (r.order.state === "ok") {
      setPicked((p) => stillThere(p, r.order));
      tell({ send: (l) => W[l].changed });
    }
    onOrder(r.order);
  };

  const days = order.until ? returnDaysLeft(order.today, order.until) : [];
  const total = totalOf(order, chosen);
  const said = (k: keyof typeof errors) => errors[k] && <p id={`${id}-${k}-e`} role="alert" className="rqf-error">{errors[k]}</p>;
  const told = (k: keyof typeof errors) => (errors[k] ? `${id}-${k}-e` : undefined);
  const nameOf = (i: number) => {
    const l = order.lines[i];
    return l ? lineName(l, lang) : "";
  };
  return (
    <div className="grid gap-5 max-md:grid-cols-[minmax(0,1fr)]">
      {just && order.state === "open" && (
        <div role="status" className={`${card} flex items-center gap-4 p-5`} style={cardStyle}>
          <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-xl font-bold motion-safe:animate-[sfRetPop_0.5s_cubic-bezier(0.34,1.56,0.64,1)_both]" style={{ background: "var(--sf-primary)", color: "var(--sf-on)" }}>✓</span>
          <div>
            <p className="font-extrabold">{w.done}</p>
            <p className="text-sm opacity-75">{order.mail ? w.doneText : w.doneNoMail}</p>
          </div>
        </div>
      )}
      {/* the requests of this order, newest first */}
      {order.returns.map((r, k) => {
        const at = STEP_AT[r.status];
        const off = r.status === "refused" || r.status === "closed";
        return (
          <section key={k} className={`${card} p-5`} style={cardStyle}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">{w.follow} · <bdi dir="ltr">#{order.number}</bdi></h2>
              <span className="px-3 py-1 text-xs font-bold" style={{ borderRadius: 999, background: off ? "#f1e5e4" : r.status === "refunded" ? "#daf8d8" : TINT }}>{RETURN_STATE_CUSTOMER[r.status][lang]}</span>
            </div>
            <ul className="mt-4 flex flex-wrap gap-3">
              {r.lines.map((l) => (
                <li key={l.i} className="flex min-w-0 max-w-full items-center gap-3 text-sm">
                  <Picture src={order.lines[l.i]?.image} className="h-14 w-14" />
                  <span className="min-w-0"><b className="block truncate max-md:whitespace-normal"><bdi className="cut-end max-md:whitespace-normal">{nameOf(l.i)}</bdi></b><span dir="ltr" className="opacity-65">×{l.q}</span></span>
                </li>
              ))}
            </ul>
            {!off && (
              <ol className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px] sm:text-xs">
                {w.steps.map((s, i) => (
                  <li key={s} className={i <= at ? "font-bold" : "opacity-60"} aria-current={i === at ? "step" : undefined}>
                    <span aria-hidden className="mb-1.5 block h-1.5 rounded-full bg-black/10"><span className="block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none" style={{ width: i <= at ? "100%" : 0, background: "var(--sf-primary)" }} /></span>
                    {s}
                  </li>
                ))}
              </ol>
            )}
            {r.refuse && <p dir="auto" className="mt-4 px-4 py-3 text-sm" style={{ background: "#f8f1f0", ...ri }}><b>{w.refuse}: </b>{r.refuse}</p>}
            {r.status === "refunded" && r.amount !== undefined && (
              <p className="mt-4 flex flex-wrap items-center gap-2 text-sm font-bold">{w.backMoney} {money(r.amount)} {r.pay && <PaymentMark method={r.pay} name={r.pay === "cash" ? (lang === "ar" ? "نقدًا" : "Cash") : lang === "ar" ? "كليك" : "CliQ"} />}</p>
            )}
          </section>
        );
      })}

      {/* why he can't ask now; nothing to add once every piece came back and its money too */}
      {order.state !== "ok" && order.state !== "open" && !(order.state === "refunded" && order.lines.every((l) => !l.left)) && (
        <p role="status" className={`${card} p-5 text-sm`} style={cardStyle}>
          {w.states[order.state].replace("{d}", daysWords(order.days, lang))}
        </p>
      )}

      {order.state === "ok" && (
        <div className="rqf-box">
          <section className="rqf">
            <div className="rqf-sheet">
              <div className="rqf-deadline">
                {order.until && <p>{w.until.replace("{d}", `${dateText(order.until - 1, lang, "weekday")} ${day(order.until - 1)}`)}</p>}
                {days.length > 0 && <ol className="rqf-days" aria-hidden>{days.map((d, k) => <li key={k} style={{ "--i": k } as CSSProperties}><small>{weekdayName((order.today + k + 4) % 7, lang, true)}</small>{d}</li>)}</ol>}
              </div>
            </div>
            <form
              ref={form.hold}
              noValidate
              className="rqf-card"
              onSubmit={(e) => {
                e.preventDefault();
                if (!form.busy && !reading) void send();
              }}
            >
              <fieldset>
                <legend>{w.which}</legend>
                <div className="rqf-products">
                  {order.lines.map((l) => {
                    const q = picked[l.i] ?? 0;
                    const set = (n: number) => setPicked((p) => ({ ...p, [l.i]: Math.max(0, Math.min(l.left, n)) }));
                    const more = [l.size, l.colour && colourName(l.colour as Parameters<typeof colourName>[0], lang)].filter(Boolean).join(" · ");
                    const face = (
                      <>
                        {l.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img {...pictureProps(l.image, PIC_SIZES.thumb)} alt="" className="rqf-photo" />
                        ) : (
                          <span aria-hidden className="rqf-photo"><DkIcon name="orders" size={26} plain /></span>
                        )}
                        <span className="min-w-0 flex-1">
                          <b className="line-clamp-2 max-md:line-clamp-none"><bdi>{lineName(l, lang)}</bdi></b>
                          {more && <small>{more}</small>}
                          <small>{money(l.price)}{l.left > 1 && l.ok && <> · <span className="whitespace-nowrap">{w.of.replace("{q}", String(q)).replace("{n}", String(l.left))}</span></>}</small>
                        </span>
                      </>
                    );
                    if (!l.ok) return <div key={l.i} className="rqf-piece is-off">{face}<span className="shrink-0 text-xs font-semibold">{l.left ? w.notThis : w.gone}</span></div>;
                    if (l.left === 1)
                      return (
                        <label key={l.i} className={`rqf-piece${q ? " is-chosen" : ""}`}>
                          <input type="checkbox" checked={q > 0} onChange={(e) => set(e.target.checked ? 1 : 0)} />
                          {face}
                          <span aria-hidden className="rqf-check"><DkIcon name="check" size={18} plain /></span>
                        </label>
                      );
                    return (
                      <div key={l.i} role="group" aria-label={lineName(l, lang)} className={`rqf-piece has-counter${q ? " is-chosen" : ""}`}>
                        {face}
                        <span className="rqf-counter">
                          <button type="button" onClick={() => set(q + 1)} disabled={q >= l.left} aria-label={w.more}>+</button>
                          <output aria-live="polite">{q}</output>
                          <button type="button" onClick={() => set(q - 1)} disabled={!q} aria-label={w.less}>−</button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset id={`${id}-why`} className="rqf-part" aria-describedby={told("why")}>
                <legend>{w.why}</legend>
                {said("why")}
                <div className="rqf-reasons">
                  {RETURN_REASONS.map((x) => {
                    const icon = REASON_ICON[x];
                    return (
                      <label key={x} className={reason === x ? "is-chosen" : undefined}>
                        <input type="radio" name={`${id}-reason`} value={x} checked={reason === x} onChange={() => setReason(x)} />
                        {icon && <DkIcon name={icon} size={22} plain />}
                        {RETURN_REASON_WORDS[x][lang]}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="rqf-more">
                <div id={`${id}-note`} className="rqf-part">
                  <label htmlFor={`${id}-text`} className="rqf-label">{w.note}</label>
                  <textarea id={`${id}-text`} dir="auto" required maxLength={RETURN_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={!!errors.note || undefined} aria-describedby={told("note")} />
                  {said("note")}
                </div>
                <div id={`${id}-photos`} className="rqf-part" role="group" aria-labelledby={`${id}-photos-l`}>
                  <p id={`${id}-photos-l`} className="rqf-label">{w.photos}</p>
                  {/* the app's upload box (drop, paste or choose), drawn as three squares */}
                  <FileDrop
                    lang={lang} accept="image/jpeg,image/png,image/webp" multiple busy={reading} onFiles={(f) => void add(f)} full={photos.length >= RETURN_PHOTOS}
                    filled={(pick) => (
                      <div className="rqf-photos">
                        {Array.from({ length: RETURN_PHOTOS }, (_, i) =>
                          photos[i] ? (
                            <span key={i} className="rqf-slot is-full">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={photos[i]} alt="" />
                              <button
                                type="button"
                                aria-label={`${w.remove} ${i + 1}`}
                                onClick={(e) => {
                                  const box = e.currentTarget.closest(".rqf-photos");
                                  setPhotos((l) => l.filter((_, k) => k !== i));
                                  /* the button goes with its photo: on to the empty square */
                                  requestAnimationFrame(() => box?.querySelector<HTMLElement>(".is-next")?.focus());
                                }}
                              >
                                <DkIcon name="close" size={15} plain />
                              </button>
                            </span>
                          ) : i === photos.length ? (
                            <button key={i} type="button" className="rqf-slot is-next" onClick={pick} disabled={reading} aria-busy={reading || undefined} aria-label={w.addPhotos}><DkIcon name="image" size={25} plain /></button>
                          ) : (
                            <span key={i} aria-hidden className="rqf-slot">+</span>
                          ),
                        )}
                      </div>
                    )}
                  />
                  {said("photos")}
                  <div className="rqf-hint"><b>{w.addPhotos}</b><bdi dir="ltr">{photos.length}/{RETURN_PHOTOS}</bdi><span>{w.photosHint}</span></div>
                </div>
              </div>

              {policy?.text.trim() && (
                <section className="rqf-policy">
                  <h2>{w.policy}</h2>
                  <div tabIndex={0} role="region" aria-label={policy.title}>
                    {policy.text.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => <p key={i} dir="auto">{l}</p>)}
                  </div>
                </section>
              )}
              <div className="rqf-end">
                {policy?.text.trim() ? <span /> : <p className="rqf-note"><DkIcon name="info" size={20} plain /><span>{w.noPolicy}</span></p>}
                {/* (why it was not sent is above the button: under it, it can be below a phone's screen) */}
                <div id={`${id}-send`} className="rqf-part">
                {said("send")}
                {/* why the button is grey: a phone has no mouse to show its title */}
                {!chosen.length && <p className="rqf-note mb-3 md:!hidden"><DkIcon name="info" size={20} plain /><span>{w.pick}</span></p>}
                <div className="rqf-send">
                  <p className="rqf-total" aria-live="polite"><span>{total.off ? w.totalAfter : w.total}</span><Jod n={total.n} lang={prices} /></p>
                  {/* nothing chosen: grey, and it can't be pressed (owner, 27 Dec 2026) */}
                  <button type="submit" disabled={!chosen.length || form.busy || reading} title={chosen.length ? undefined : w.pick} className={chosen.length ? undefined : "is-off"} data-save-state="">{form.busy ? w.submitting : w.submit}</button>
                </div>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
