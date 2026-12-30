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
import { onPages, onPopupSlot, popupSlot, popupSlotChanged, watchStarted } from "./MerchantPopup";
import { getNotifications, onNotificationsChange } from "./notifications";
import { pageTab } from "./pageStorage";
import { payPlanHref } from "./planPay";
import { boughtText, paymentHref, type AcceptedPayment } from "./paidToBastah";
import { PHOTO_CREDITS_HREF } from "./photoCredits";
import { usePrefs } from "./Prefs";
import { guideOn } from "./welcomeGuideState";
import { ConfirmedBurst } from "./payLook";

/* Bastah's team confirmed a CliQ transfer of his, for a plan, a theme or photo credits (owner, 30 Dec 2026): a pop-up says so once, with
   what he bought, and leads to the payment's details. As soon as it shows that is kept on the server (POST
   /api/plan/accepted), so it never comes back, on any device. Asked as the first page opens, and again each time the bell brings such news, so it
   shows on the page he has open.

   It takes its turn as the other pop-ups do (MerchantPopup.tsx popupSlot, PlanEndPopup.tsx), and never lands on something he
   started: then it is told on the next page. Never in the tour, the designer or on staff pages. */

const NOT_ON = ["/design", "/demo"];
const words = {
  en: { title: "Your payment is confirmed", plan: "Bastah confirmed your transfer, and your plan is active.", sent: "Bastah confirmed your transfer.", over: "Bastah confirmed your transfer. Your plan has ended since, so your store is closed until you renew.", renew: "Renew your plan", theme: "Bastah confirmed your transfer, and the theme is yours.", credits: "Bastah confirmed your transfer, and the photos were added to your credits.", bought: "What you bought", amount: "Amount", until: "Paid until", number: "Payment number", details: "Payment details", themes: "Open My themes", seeCredits: "Your photo credits", close: "Close" },
  ar: { title: "تأكدت دفعتك", plan: "أكد فريق بسطة وصول تحويلك، وباقتك فعّالة.", sent: "أكد فريق بسطة وصول تحويلك.", over: "أكد فريق بسطة وصول تحويلك. انتهت مدة باقتك بعدها، ومتجرك مغلق حتى تجددها.", renew: "جدد باقتك", theme: "أكد فريق بسطة وصول تحويلك، وأصبح الثيم لك.", credits: "أكد فريق بسطة وصول تحويلك، وأُضيفت الصور إلى رصيدك.", bought: "ما اشتريته", amount: "المبلغ", until: "مدفوعة حتى", number: "رقم الدفعة", details: "تفاصيل الدفعة", themes: "افتح ثيماتي", seeCredits: "رصيد صورك", close: "إغلاق" },
};

/* what this tab knows, whatever page is open: whose, whether it was asked, the one to tell, and those told here */
const known = { who: "", asked: false, asking: Promise.resolve(), news: "", next: null as AcceptedPayment | null, told: new Set<string>() };
const keyOf = (a: AcceptedPayment) => `${a.kind}:${a.id}`;
const newest = () => getNotifications().find((n) => n.kind === "paymentReceived" || n.kind === "themePaid" || n.kind === "creditsAdded")?.id ?? "";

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
}

/** It shows: kept on the server, and here meanwhile */
function keepTold(a: AcceptedPayment): void {
  known.told.add(keyOf(a));
  known.next = null;
  /* another one may wait behind it: asked on the next page */
  known.asked = false;
  void merchantCall("/api/plan/accepted", "POST", { kind: a.kind, id: a.id }, { leaving: true, fresh: true });
}

/** A page opened: calls `show` with a confirmed payment he was not told of, now or as soon as Bastah confirms one while the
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

export function AcceptedBox({ lang, a, onClose }: { lang: "en" | "ar"; a: AcceptedPayment; onClose: () => void }) {
  const w = words[lang];
  const p = a.payment;
  /* the plan it paid for ended by now (told late, or confirmed late: its month goes on from the plan's own last day); no
     `until`: the store has another plan or none now, so nothing is said of it */
  const over = !!a.until && a.until < storeToday();
  const rows: [string, React.ReactNode][] = [
    [w.bought, boughtText(p, lang)],
    [w.amount, <Jod key="a" n={p.amount} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />],
    ...(a.until ? [[w.until, dateText(a.until, lang, "day")] as [string, React.ReactNode]] : []),
    ...(p.number ? [[w.number, <bdi key="n" dir="ltr" className="tabular-nums">{p.number}</bdi>] as [string, React.ReactNode]] : []),
  ];
  return (
    <div data-bastah-popup data-payment-accepted>
      <DashModal
        title={w.title}
        onClose={onClose}
        labelId="payment-accepted-title"
        closeLabel={w.close}
        footer={
          <>
            {over && <Link href={payPlanHref(p.plan)} onClick={onClose} data-autofocus className={dkBtn("ink")}>{w.renew}</Link>}
            <Link href={paymentHref(p.key)} onClick={onClose} data-autofocus={over ? undefined : true} className={dkBtn(over ? "ghost" : "ink")}>{w.details}</Link>
            {p.theme && <Link href="/themes/mine" onClick={onClose} className={dkBtn("ghost")}>{w.themes}</Link>}
            {p.credits !== null && <Link href={PHOTO_CREDITS_HREF} onClick={onClose} className={dkBtn("ghost")}>{w.seeCredits}</Link>}
          </>
        }
      >
        {!over && <ConfirmedBurst />}
        <p className="text-sm leading-relaxed text-muted">{over ? w.over : a.kind === "plan" && !a.until ? w.sent : w[a.kind]}</p>
        <dl className="mt-4 divide-y divide-fg/10 rounded-[14px] bg-soft px-4">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-6 py-3 text-sm">
              <dt className="text-muted">{label}</dt>
              <dd className="text-end font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </DashModal>
    </div>
  );
}
