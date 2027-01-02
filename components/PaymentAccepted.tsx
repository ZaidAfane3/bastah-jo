"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { TWO_STEP_ASK } from "./accounts";
import { dkBtn } from "./dash/Button";
import { DashModal } from "./DashModal";
import { demoActive, signedInAs } from "./demoSandbox";
import { isStaffPage } from "./diwan/nav";
import { heardAboutPending, onHeardAboutChange } from "./HeardAbout";
import { Jod } from "./Jod";
import { dateText, storeToday } from "./jordanTime";
import { merchantCall, onServer } from "./merchantApi";
import { onPages, onPopupSlot, popupSlot, popupSlotChanged, watchStarted } from "./popupSlot";
import { getNotifications, onNotificationsChange } from "./notifications";
import { pageTab } from "./pageStorage";
import { boughtText, paymentHref, type AcceptedPayment } from "./paidToBastah";
import { PHOTO_CREDITS_HREF } from "./photoCredits";
import { payPlanHref } from "./planPay";
import { usePrefs } from "./Prefs";
import { payThemeHref } from "./themePay";
import { guideOn } from "./welcomeGuideState";
import "./paymentAccepted.css";

/* Bastah's team confirmed a CliQ transfer of his, for a plan, a theme or photo credits (owner, 30 Dec 2026), or refused it
   (2 Jan 2027): a pop-up says so once, with what he bought, and leads to the payment's details; a refused one says why, and
   its first button sends it again. As soon as it shows that is kept on the server (POST
   /api/plan/accepted), so it never comes back, on any device. Asked as the first page opens, and again each time the bell brings such news, so it
   shows on the page he has open.

   It takes its turn as the other pop-ups do (popupSlot.ts popupSlot, PlanEndPopup.tsx), and never lands on something he
   started: then it is told on the next page. Never in the tour, the designer or on staff pages. */

const NOT_ON = ["/design", "/demo"];
const words = {
  en: { title: "Your payment is confirmed", plan: "Bastah confirmed your transfer, and your plan is active.", sent: "Bastah confirmed your transfer.", theme: "Bastah confirmed your transfer, and the theme is yours.", credits: "Bastah confirmed your transfer, and the photos were added to your credits.", bought: "What you bought", amount: "Amount", until: "Paid until", number: "Payment number", details: "Payment details", no: "Your transfer wasn't confirmed", noText: "Check the transfer number and the amount, then upload the receipt and send the request again.", reference: "Transfer number", why: "Reason", sentOn: "Sent on", again: "Send it again", themes: "Open My themes", seeCredits: "Your photo credits", close: "Close" },
  ar: { title: "تأكدت دفعتك", plan: "أكد فريق بسطة وصول تحويلك، وباقتك فعّالة.", sent: "أكد فريق بسطة وصول تحويلك.", theme: "أكد فريق بسطة وصول تحويلك، وأصبح الثيم لك.", credits: "أكد فريق بسطة وصول تحويلك، وأُضيفت الصور إلى رصيدك.", bought: "ما اشتريته", amount: "المبلغ", until: "مدفوعة حتى", number: "رقم الدفعة", details: "تفاصيل الدفعة", no: "لم يتأكد تحويلك", noText: "راجع رقم التحويل والمبلغ، ثم ارفع الإيصال وأرسل الطلب مرة أخرى.", reference: "رقم التحويل", why: "السبب", sentOn: "تاريخ الإرسال", again: "أرسله من جديد", themes: "افتح ثيماتي", seeCredits: "رصيد صورك", close: "إغلاق" },
};

/* what this tab knows, whatever page is open: whose, whether it was asked, the one to tell, and those told here */
const known = { who: "", asked: false, asking: Promise.resolve(), news: "", next: null as AcceptedPayment | null, told: new Set<string>() };
const keyOf = (a: AcceptedPayment) => `${a.kind}:${a.id}`;
const ANSWERS = ["paymentReceived", "themePaid", "creditsAdded", "planPaymentRefused", "themePaymentRefused", "creditsRefused"];
const newest = () => getNotifications().find((n) => ANSWERS.includes(n.kind))?.id ?? "";

async function ask(): Promise<void> {
  const who = signedInAs() ?? "";
  known.asked = true;
  const r = await merchantCall("/api/plan/accepted", "GET");
  if ((signedInAs() ?? "") !== who) return;
  /* not answered: asked again on the next page */
  if (r?.status !== 200) return void (known.asked = false);
  const a = r.data.accepted as AcceptedPayment | null;
  /* one told a moment ago, not yet kept there: asked again on the next page, as another may wait behind it */
  const again = !!a && known.told.has(keyOf(a));
  if (again) known.asked = false;
  known.next = again ? null : a;
  /* the plan it paid for has ended by now (told late, or confirmed late): "confirmed" is no news on a closed store. His
     plan's end is what he is told (PlanEndPopup.tsx); the payment stays in the bell and on the payments page */
  if (known.next?.until && known.next.until < storeToday()) keepTold(known.next);
}

/** It shows, or is not worth telling any more: kept on the server, and here meanwhile */
function keepTold(a: AcceptedPayment): void {
  known.told.add(keyOf(a));
  known.next = null;
  /* another one may wait behind it: asked on the next page */
  known.asked = false;
  void merchantCall("/api/plan/accepted", "POST", { kind: a.kind, id: a.id }, { leaving: true, fresh: true });
}

/** A page opened: calls `show` with an answered payment he was not told of, now or as soon as Bastah answers one while the
    page is open, holding the tab's pop-up place from then on (the caller frees it). Returns the way to stop. */
export function waitForAccepted(path: string, show: (a: AcceptedPayment) => void): () => void {
  if (!onServer() || demoActive() || isStaffPage(path, window.location.search) || onPages(path, NOT_ON)) return () => {};
  const who = signedInAs() ?? "";
  if (known.who !== who) Object.assign(known, { who, asked: false, news: "", next: null, told: new Set() });
  let over = false;
  let watch = watchStarted();
  const look = () => {
    if (over || !known.next || popupSlot.open || popupSlot.doc || heardAboutPending() || pageTab.getItem(TWO_STEP_ASK) !== null || guideOn() || watch.busy()) return;
    const a = known.next;
    popupSlot.open = true;
    keepTold(a);
    show(a);
  };
  const askNow = () => {
    known.asking = ask();
    void known.asking.then(look);
  };
  const hear = () => {
    const id = newest();
    if (!id || id === known.news) return;
    known.news = id;
    /* what he did before the news is over: only what he starts from now on holds it back */
    watch.stop();
    watch = watchStarted();
    askNow();
  };
  known.news ||= newest();
  /* asked by the page before: its answer may still be on its way */
  if (known.asked) void known.asking.then(look);
  else askNow();
  const stops = [onHeardAboutChange(look), onPopupSlot(look), onNotificationsChange(hear)];
  return () => {
    over = true;
    watch.stop();
    stops.forEach((f) => f());
  };
}

export function PaymentAccepted() {
  const { lang } = usePrefs();
  const path = usePathname() ?? "";
  const [told, setTold] = useState<AcceptedPayment | null>(null);
  const holds = useRef(false);
  const free = () => {
    if (!holds.current) return;
    holds.current = popupSlot.open = false;
  };
  useLayoutEffect(() => {
    const stop = waitForAccepted(path, (a) => {
      holds.current = true;
      setTold(a);
    });
    return () => {
      stop();
      free();
      setTold(null);
    };
  }, [path]);
  if (!told) return null;
  const done = () => {
    setTold(null);
    free();
    popupSlotChanged();
  };
  return <AcceptedBox lang={lang} a={told} onClose={done} />;
}

/* one pen stroke: the shape is the check, the mask draws it from start to end */
const BigCheck = () => (
  <svg className="paid__check" viewBox="0 0 500 330" aria-hidden="true" focusable="false">
    <mask id="paid-stroke" maskUnits="userSpaceOnUse" x="0" y="-120" width="520" height="460">
      <path className="paid__ink" pathLength={1} d="M60 130C130 150 180 220 210 320C260 190 360 40 510 -100" />
    </mask>
    <path mask="url(#paid-stroke)" fill="currentColor" d="M58 158C84 128 112 116 138 122C164 150 184 186 200 226C254 108 352 2 494 -84C384 30 288 166 232 306C224 326 198 328 188 308C160 246 116 192 58 158Z" />
  </svg>
);

/* two strokes, the second leaves the box */
const NO = [
  { ink: "M140 40C180 140 260 226 392 286", d: "M104 74C126 42 156 30 184 38C214 118 288 206 392 258C414 270 418 294 400 310C386 322 366 320 348 310C240 250 148 168 104 74Z" },
  { ink: "M480 -96C370 10 250 150 160 300", d: "M476 -92C392 24 292 160 206 292C192 314 160 320 138 306C116 292 116 268 132 246C236 110 352 2 476 -92Z" },
];
const BigCross = () => (
  <svg className="paid__check paid__no" viewBox="0 0 500 330" aria-hidden="true" focusable="false">
    {NO.map((s, i) => (
      <g key={s.ink}>
        <mask id={`paid-no-${i}`} maskUnits="userSpaceOnUse" x="0" y="-160" width="560" height="520">
          <path className="paid__ink" pathLength={1} d={s.ink} />
        </mask>
        <path mask={`url(#paid-no-${i})`} fill="currentColor" d={s.d} />
      </g>
    ))}
  </svg>
);

const facts = (rows: [string, React.ReactNode][]) => rows.map(([label, value]) => (
  <div key={label}>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
));

export function AcceptedBox({ lang, a, onClose }: { lang: "en" | "ar"; a: AcceptedPayment; onClose: () => void }) {
  const w = words[lang];
  const p = a.payment;
  const no = p.status === "refused";
  const title = no ? w.no : w.title;
  const ref: [string, React.ReactNode] = [w.reference, <bdi key="r" dir="ltr">{p.reference}</bdi>];
  /* no `until`: the store has another plan or none now, so nothing is said of it */
  const big: [string, React.ReactNode][] = [
    [w.amount, <Jod key="a" n={p.amount} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />],
    ...(no && p.reference ? [ref] : []),
    ...(a.until ? [[w.until, dateText(a.until, lang, "day")] as [string, React.ReactNode]] : []),
  ];
  const small: [string, React.ReactNode][] = [
    ...(no && p.reason ? [[w.why, <span key="w" dir="auto" className="whitespace-pre-line">{p.reason}</span>] as [string, React.ReactNode]] : []),
    [w.bought, boughtText(p, lang)],
    ...(no ? [[w.sentOn, dateText(p.day, lang, "day")] as [string, React.ReactNode]] : []),
    ...(p.number ? [[w.number, <bdi key="n" dir="ltr" className="tabular-nums">{p.number}</bdi>] as [string, React.ReactNode]] : []),
  ];
  return (
    <div data-bastah-popup data-payment-accepted>
      <DashModal bare className={`paid paid--check ${no ? "paid--no" : ""}`} title={title} onClose={onClose} labelId="payment-accepted-title" closeLabel={w.close}>
        {no ? <BigCross /> : <BigCheck />}
        <div className="paid__body">
          {/* the focus starts here, not on a button: a screen reader reads from the title, and no button opens with a ring */}
          <h2 id="payment-accepted-title" tabIndex={-1} data-autofocus>{title}</h2>
          <p className="paid__say">{no ? w.noText : a.kind === "plan" && !a.until ? w.sent : w[a.kind]}</p>
          <dl className="paid__big">{facts(big)}</dl>
          <dl className="paid__rows">{facts(small)}</dl>
          <div className="paid__acts">
            {no && <Link href={p.credits !== null ? PHOTO_CREDITS_HREF : p.theme ? payThemeHref(p.theme.id) : payPlanHref(p.plan)} onClick={onClose} className={dkBtn("ink")}>{w.again}</Link>}
            <Link href={paymentHref(p.key)} onClick={onClose} className={dkBtn(no ? "ghost" : "ink")}>{w.details}</Link>
            {!no && p.theme && <Link href="/themes/mine" onClick={onClose} className={dkBtn("ghost")}>{w.themes}</Link>}
            {!no && p.credits !== null && <Link href={PHOTO_CREDITS_HREF} onClick={onClose} className={dkBtn("ghost")}>{w.seeCredits}</Link>}
          </div>
        </div>
      </DashModal>
    </div>
  );
}
