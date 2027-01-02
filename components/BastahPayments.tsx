"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { Msg } from "./message";
import { BastahLogo } from "./BastahLogo";
import { brandName, type Lang } from "./content";
import { dkBtn } from "./dash/Button";
import { EmptyState } from "./dash/EmptyState";
import { DashboardBar } from "./DashboardBar";
import { PaymentsShape } from "./DashSkeleton";
import { demoActive } from "./demoSandbox";
import { Jod } from "./Jod";
import { dateText } from "./jordanTime";
import { merchantCall, onServer } from "./merchantApi";
import { getNotifications, onNotificationsChange } from "./notifications";
import { usePageTitle } from "./pageTitle";
import { boughtText, paymentHref, PAYMENTS_PAGE, receiptHref, type BastahPayment, type PaidStatus, type PaymentsAnswer } from "./paidToBastah";
import { BoughtIcon, RefusedReason, StatusChip, StatusMark } from "./payLook";
import { hasPayLogo, PaymentMark, type PaymentMethod } from "./PaymentMethodIcon";
import { PHOTO_CREDITS_HREF } from "./photoCredits";
import { payPlanHref } from "./planPay";
import { usePrefs } from "./Prefs";
import { ReceiptLink } from "./ReceiptLink";
import { SettingsTop } from "./Settings";
import { Skeleton } from "./Skeleton";
import { payThemeHref } from "./themePay";
import { receiptWords } from "./TransferReceipt";
import { whyRefused } from "./whyRefused";

/* «دفعاتك لبسطة» / "Payments to Bastah" (owner, 30 Dec 2026), a tab of Settings: every plan month, theme and pack of photo credits he paid for, and
   the CliQ transfers staff have not answered or did not confirm; one opens on its own (?payment=) with its details, the
   transfer receipt he uploaded and,
   once paid, a receipt he can print. Only his own store's (server/bastahPayments.ts). In the tour the list is made up. */

const copy = {
  en: {
    page: "Payments to Bastah",
    status: { received: "Paid", waiting: "Being checked", refused: "Not confirmed" },
    number: "Payment number", bought: "What you bought", amount: "Amount", paidOn: "Paid on", sentOn: "Sent on", method: "Paid by", ref: "Transfer number", file: receiptWords.en.title, store: "Store", state: "Status", why: "Reason",
    methods: { cliq: "CliQ", card: "Card", cash: "Cash", bank: "Transfer" } as Record<string, string>,
    receipt: "Payment receipt", request: "Payment request", print: "Print the receipt", back: "All payments", again: "Send it again",
    waitingNote: "It gets its payment number once Bastah's team confirms the transfer.",
    none: "No payments yet", noneHint: "When you pay for a plan or a theme, it shows here with its number and receipt.", see: "See your plan",
    gone: "This payment isn't in your store's payments.", failed: "Your payments couldn't be loaded. Check your connection and try again.", retry: "Try again", loading: "Loading",
    help: "Is something wrong with this payment?", support: "Contact support",
  },
  ar: {
    page: "دفعاتك لبسطة",
    status: { received: "مدفوعة", waiting: "قيد التحقق", refused: "لم تُؤكَّد" },
    number: "رقم الدفعة", bought: "ما اشتريته", amount: "المبلغ", paidOn: "تاريخ الدفع", sentOn: "تاريخ الإرسال", method: "طريقة الدفع", ref: "رقم التحويل", file: receiptWords.ar.title, store: "المتجر", state: "الحالة", why: "السبب",
    methods: { cliq: "كليك", card: "بطاقة", cash: "نقدًا", bank: "تحويل" } as Record<string, string>,
    receipt: "إيصال دفع", request: "طلب دفع", print: "طباعة الإيصال", back: "كل الدفعات", again: "أرسله من جديد",
    waitingNote: "يظهر رقم الدفعة حين يؤكد فريق بسطة وصول التحويل.",
    none: "لا توجد دفعات بعد", noneHint: "حين تدفع ثمن باقة أو ثيم، تظهر الدفعة هنا برقمها وإيصالها.", see: "شاهد باقتك",
    gone: "هذه الدفعة ليست ضمن دفعات متجرك.", failed: "تعذّر تحميل دفعاتك. تحقق من اتصالك وحاول مجددًا.", retry: "حاول مجددًا", loading: "جارٍ التحميل",
    help: "هل هناك خطأ في هذه الدفعة؟", support: "تواصل مع الدعم",
  },
};

const card = "rounded-[28px] border border-fg/10 bg-card";
const Status = ({ lang, is }: { lang: Lang; is: PaidStatus }) => <StatusChip is={is}>{copy[lang].status[is]}</StatusChip>;
const Code = ({ children }: { children: string }) => <bdi dir="ltr" className="inline-block max-w-full break-all tabular-nums">{children}</bdi>;

export type PaymentsState = { is: "loading" } | { is: "failed"; said: Msg | null } | ({ is: "ready" } & PaymentsAnswer);

export function BastahPayments() {
  const { lang } = usePrefs();
  const c = copy[lang];
  const open = useSearchParams().get("payment");
  const [state, setState] = useState<PaymentsState>({ is: "loading" });
  usePageTitle(`${brandName(lang)} | ${c.page}`);
  const read = useCallback(async () => {
    if (!onServer()) {
      if (demoActive()) setState({ is: "ready", ...(await import("./demoData")).tourPayments(lang) });
      else setState({ is: "ready", store: { name: "", number: "" }, payments: [] });
      return;
    }
    const r = await merchantCall("/api/plan/payments", "GET");
    if (r?.status === 200 && Array.isArray(r.data.payments)) setState({ is: "ready", store: r.data.store, payments: r.data.payments });
    /* what is on the page already stays */
    else setState((s) => (s.is === "ready" ? s : { is: "failed", said: (l) => whyRefused(l, r) }));
  }, [lang]);
  useEffect(() => {
    void read();
    /* Bastah answered a transfer while the page is open: the bell hears of it, and the list follows */
    let last = getNotifications()[0]?.id;
    return onNotificationsChange(() => {
      const now = getNotifications()[0]?.id;
      if (now === last) return;
      last = now;
      void read();
    });
  }, [read]);
  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="settings" subtabs={[c.page]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[860px] px-5 py-8 md:px-10 print:max-w-none print:p-0">
        <div className="print:hidden">
          <SettingsTop page="payments" />
        </div>
        <PaymentsBody lang={lang} state={state} open={open} onRetry={() => (setState({ is: "loading" }), void read())} />
      </main>
    </div>
  );
}

export function PaymentsBody({ lang, state, open, onRetry }: { lang: Lang; state: PaymentsState; open: string | null; onRetry: () => void }) {
  const c = copy[lang];
  if (state.is === "loading")
    return (
      <div role="status">
        <span className="sr-only">{c.loading}</span>
        <div className={`${card} grid gap-4 p-6 max-md:hidden`}>
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
        </div>
        <div className="md:hidden">
          <PaymentsShape />
        </div>
      </div>
    );
  if (state.is === "failed")
    return (
      <div role="alert" className={`${card} flex flex-wrap items-center justify-between gap-3 p-6 text-sm`}>
        <span className="text-muted">{state.said?.(lang) || c.failed}</span>
        <button type="button" onClick={onRetry} className={dkBtn("ghost")}>{c.retry}</button>
      </div>
    );
  if (open) {
    const p = state.payments.find((x) => x.key === open);
    return p ? <Details lang={lang} p={p} store={state.store} /> : <EmptyState icon="pay" title={c.gone} action={{ label: c.back, href: PAYMENTS_PAGE }} />;
  }
  if (!state.payments.length) return <EmptyState icon="pay" title={c.none} hint={c.noneHint} action={{ label: c.see, href: "/settings#plan" }} />;
  return (
    <ul aria-label={c.page} className={`${card} divide-y divide-fg/10 overflow-hidden`}>
      {state.payments.map((p, i) => (
        <li key={p.key} className="pl-rise" style={{ "--i": Math.min(i, 8) } as React.CSSProperties}>
          <Link href={paymentHref(p.key)} className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:px-6">
            <span className="flex-none">
              <BoughtIcon of={p.theme ? "theme" : p.credits !== null ? "credits" : p.plan ? "plan" : null} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">{boughtText(p, lang)}</span>
              <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[12.5px] text-muted">
                <span>{dateText(p.day, lang, "day")}</span>
                {p.number && <span>{c.number} <Code>{p.number}</Code></span>}
                {p.reference && <span>{c.ref} <Code>{p.reference}</Code></span>}
              </span>
            </span>
            <span className="flex flex-none flex-col items-end gap-1.5">
              <Jod n={p.amount} lang={lang} curAs="span" numAs="span" className="text-[14.5px]" numClass="font-semibold tabular-nums" />
              <Status lang={lang} is={p.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Details({ lang, p, store }: { lang: Lang; p: BastahPayment; store: PaymentsAnswer["store"] }) {
  const c = copy[lang];
  const paid = p.status === "received";
  const method = c.methods[p.method] ?? p.method;
  const known = p.method === "cliq" || p.method === "card" || p.method === "cash";
  /* `screen`: not on paper, where a link opens nothing */
  const rows: [label: string, value: React.ReactNode, screen?: boolean][] = [
    ...(p.number ? [[c.number, <Code key="n">{p.number}</Code>] as [string, React.ReactNode]] : []),
    [c.bought, boughtText(p, lang)],
    [c.amount, <Jod key="a" n={p.amount} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />],
    [paid ? c.paidOn : c.sentOn, dateText(p.day, lang, "day")],
    [c.method, known ? <PaymentMark key="m" method={p.method as PaymentMethod} name={method} size={hasPayLogo(p.method as PaymentMethod) ? 26 : 20} /> : method],
    ...(p.reference ? [[c.ref, <Code key="r">{p.reference}</Code>] as [string, React.ReactNode]] : []),
    ...(p.receipt ? [[c.file, <ReceiptLink key="f" lang={lang} receipt={p.receipt} href={receiptHref(p.receipt)} />, true] as [string, React.ReactNode, boolean]] : []),
    ...(store.name ? [[c.store, <span key="s"><bdi>{store.name}</bdi>{store.number && <> · <Code>{store.number}</Code></>}</span>] as [string, React.ReactNode]] : []),
    [c.state, <Status key="t" lang={lang} is={p.status} />],
    ...(p.reason ? [[c.why, <RefusedReason key="w" className="whitespace-pre-line">{p.reason}</RefusedReason>] as [string, React.ReactNode]] : []),
  ];
  return (
    <>
      <Link href={PAYMENTS_PAGE} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-fg print:hidden">
        <span aria-hidden className="rtl:-scale-x-100">←</span>
        {c.back}
      </Link>
      {/* what goes on paper: this alone (app/globals.css, data-paper) */}
      <section data-paper aria-labelledby="payment-title" className={`${card} p-6 sm:p-8 print:rounded-none print:border-0 print:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-fg/10 pb-5">
          <div className="flex items-center gap-3">
            <StatusMark is={p.status} size={40} className="print:!hidden" />
            <h2 id="payment-title" className="text-[19px] !font-bold">{paid ? c.receipt : c.request}</h2>
          </div>
          <BastahLogo height={40} />
        </div>
        <dl className="divide-y divide-fg/10">
          {rows.map(([label, value, screen]) => (
            <div key={label} className={`flex items-center justify-between gap-6 py-3.5 ${screen ? "print:hidden" : ""}`}>
              <dt className="flex-none text-[13px] text-muted">{label}</dt>
              <dd className="min-w-0 break-words text-end text-[14.5px] font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {p.status === "waiting" && <p className="mt-2 text-[13px] leading-relaxed text-muted">{c.waitingNote}</p>}
      </section>
      <div className="mt-[18px] flex flex-wrap items-center gap-x-4 gap-y-3 print:hidden">
        {paid && <button type="button" onClick={() => window.print()} className={dkBtn("ink")}>{c.print}</button>}
        {p.status === "refused" && !p.over && <Link href={p.credits !== null ? PHOTO_CREDITS_HREF : p.theme ? payThemeHref(p.theme.id) : payPlanHref(p.plan)} className={dkBtn("ink")}>{c.again}</Link>}
        <p className="text-[13px] text-muted">
          {c.help} <Link href="/support" className="font-semibold text-primary underline underline-offset-2">{c.support}</Link>
        </p>
      </div>
    </>
  );
}
