"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { card, head } from "./ClaudeSettings";
import { useMsg } from "./message";
import { brandName, type Lang } from "./content";
import { CopyButton } from "./CopyButton";
import { DashboardBar } from "./DashboardBar";
import { PayPlanShape } from "./DashSkeleton";
import { dkBtn } from "./dash/Button";
import { toast } from "./dash/Toast";
import { demoActive } from "./demoSandbox";
import { dateText, storeToday } from "./jordanTime";
import { Jod } from "./Jod";
import { merchantCall, onServer } from "./merchantApi";
import { jodText, moneyText } from "./moneyText";
import { useLeaveGuard } from "./leaveGuard";
import { getNotifications, onNotificationsChange } from "./notifications";
import { usePageTitle } from "./pageTitle";
import { PaymentMark, PaymentMethodIcon } from "./PaymentMethodIcon";
import { PLAN_ICON, PlansLink } from "./PlanCard";
import { refreshPlan } from "./planClient";
import { cleanReference, cliqTimeNote, REFERENCE_MAX, type PlanPayInfo, type PlanRequest } from "./planPay";
import { answerNotice, askedAmount, changedSince, firstSeen, fixedDay, payState, pickedPlan, samplePay, showPlan, type PayState } from "./planPayPage";
import { PLAN_NAMES, planPhrase, type PlanId } from "./plans";
import { usePrefs } from "./Prefs";
import { field, SettingsTop, TwoTone } from "./Settings";
import { Skeleton } from "./Skeleton";
import { StatefulButton } from "./StatefulButton";
import { bounceIfSuspended } from "./suspended";
import { useSaveState } from "./saveState";
import { receiptWords, TransferReceipt, useReceipt, type ReceiptUpload } from "./TransferReceipt";
import { whyRefused } from "./whyRefused";
import { RefusedReason, StatusMark } from "./payLook";
import { thumbArea } from "./touchArea";

/* Paying for a plan by CliQ, /settings/plan (owner, 28 Dec 2026; the rules: planPay.ts): he picks a plan and sees what
   the payment does, sends the money from his bank's app, uploads the transfer's receipt (TransferReceipt.tsx), and only then
   types its number and sends his request. It waits here until Bastah's staff confirm it in Diwan. The plans page, "Renew", "Upgrade" and the plan emails all lead here
   (payPlanHref). In the tour and for a guest it is a sample: nothing is sent, and no CliQ name is shown. */

const API = "/api/plan/pay";

/* its words and the two parts below are the theme checkout's too (ThemePayPanel.tsx) */
export const copy = {
  en: {
    page: "Pay for your plan",
    pick: "Pick your plan",
    month: "/ month",
    yours: "Your plan now",
    compare: "Compare the plans",
    start: "It starts once Bastah's team confirms your transfer.",
    renew: "One more month of your plan.",
    change: "It starts the day your transfer is confirmed.",
    starts: (now: string, day: string) => `You keep ${now} until its last paid day. This one starts on ${day}.`,
    nextTitle: "Your next plan is paid",
    next: (plan: string, from: string, until: string) => `${plan} starts by itself on ${from}, when your plan now ends, and is paid until ${until}. You can pay again from that day.`,
    nextWaits: "It wasn't sent: you already paid for your next plan.",
    paidUntil: (day: string) => `Paid until ${day}`,
    until: "With this payment, paid until",
    ifToday: "if confirmed today",
    ways: "Way to pay",
    card: "Visa or Mastercard",
    soon: "Coming soon",
    pay: "Send it by CliQ",
    payLead: "Send the amount from your bank's app, then come back and upload the transfer receipt.",
    cliq: "Bastah's CliQ name",
    holder: "Account holder",
    amount: "Amount",
    store: "Your store number",
    storeHint: "Write it in the transfer note",
    copy: { cliq: "Copy the CliQ name", amount: "Copy the amount", store: "Copy your store number" },
    ref: "Transfer number",
    refHint: "Your bank's app shows it after the transfer.",
    refBad: `Type the transfer number, 3 to ${REFERENCE_MAX} characters.`,
    paid: "I've paid",
    sending: "Sending",
    sent: "Sent",
    priceChanged: (price: string) => `The price of this plan is now ${price}. If you already sent the old amount, write to support.`,
    priceSince: (asked: string, price: string) => `Your last request was for ${asked}, and this plan's price is now ${price}. If you already sent ${asked}, write to support before you send the request again.`,
    cliqChanged: "Bastah's CliQ name changed: the new one is above. If you already sent the money to the old one, write to support.",
    notDone: "It wasn't sent. Try again.",
    leave: "Your payment request wasn't sent yet. Leave without sending it?",
    otherWaits: "It wasn't sent: another request of yours is already waiting.",
    confirmed: "Your transfer was confirmed",
    waiting: "Waiting for confirmation",
    waitingText: "Bastah's team confirms your payment once they see the transfer. The answer will be in your notifications.",
    plan: "Plan",
    sentAt: "Sent",
    another: "Send another request",
    replaces: "Your new request replaces the one that is waiting. If you already sent the money, don't send it again: just correct the number or the receipt.",
    back: "Back to my waiting request",
    decided: "It wasn't sent: Bastah's team already answered the request it would replace.",
    refused: "Your last transfer wasn't confirmed",
    refusedText: "Check the transfer number and the amount, then upload the receipt and send the request again.",
    closed: "Paying here isn't open yet",
    closedText: "You can pay for your plan here soon.",
    sample: "This is a sample: nothing is sent.",
    sampleCliq: "Bastah's CliQ name shows here",
    sampleName: "The account holder's name shows here",
    loading: "Loading",
    failed: "This page couldn't be loaded. Try again.",
    retry: "Try again",
  },
  ar: {
    page: "دفع باقتك",
    pick: "اختر باقتك",
    month: "/ شهريًا",
    yours: "باقتك الآن",
    compare: "قارن بين الباقات",
    start: "تبدأ حين يؤكد فريق بسطة وصول تحويلك.",
    renew: "شهر إضافي من باقتك.",
    change: "تبدأ يوم تأكيد تحويلك.",
    starts: (now: string, day: string) => `تبقى على ${now} حتى آخر يوم مدفوع فيها، ثم تبدأ هذه الباقة في ${day}.`,
    nextTitle: "باقتك التالية مدفوعة",
    next: (plan: string, from: string, until: string) => `تبدأ ${plan} وحدها في ${from} بعد انتهاء باقتك الحالية، وهي مدفوعة حتى ${until}. يمكنك الدفع من جديد ابتداءً من ذلك اليوم.`,
    nextWaits: "لم يُرسل: سبق أن دفعت باقتك التالية.",
    paidUntil: (day: string) => `مدفوعة حتى ${day}`,
    until: "بهذه الدفعة تصبح مدفوعة حتى",
    ifToday: "إن تأكد التحويل اليوم",
    ways: "طريقة الدفع",
    card: "فيزا أو ماستركارد",
    soon: "قريبًا",
    pay: "حوّل عبر كليك",
    payLead: "حوّل المبلغ من تطبيق بنكك، ثم عد إلى هنا وارفع إيصال التحويل.",
    cliq: "اسم بسطة على كليك",
    holder: "اسم صاحب الحساب",
    amount: "المبلغ",
    store: "رقم متجرك",
    storeHint: "اكتبه في ملاحظة التحويل",
    copy: { cliq: "نسخ اسم كليك", amount: "نسخ المبلغ", store: "نسخ رقم متجرك" },
    ref: "رقم التحويل",
    refHint: "يظهر في تطبيق بنكك بعد التحويل.",
    refBad: `اكتب رقم التحويل، من 3 إلى ${REFERENCE_MAX} خانة.`,
    paid: "دفعت",
    sending: "جارٍ الإرسال",
    sent: "أُرسل",
    priceChanged: (price: string) => `أصبح سعر هذه الباقة ${price}. إن كنت قد حوّلت المبلغ القديم، راسل الدعم.`,
    priceSince: (asked: string, price: string) => `كان طلبك الأخير بمبلغ ${asked}، وأصبح سعر هذه الباقة ${price}. إن كنت قد حوّلت ${asked}، راسل الدعم قبل أن ترسل الطلب مرة أخرى.`,
    cliqChanged: "تغيّر اسم بسطة على كليك، والاسم الجديد في الأعلى. إن كنت قد حوّلت إلى الاسم القديم، راسل الدعم.",
    notDone: "لم يُرسل. حاول مجددًا.",
    leave: "لم يُرسل طلب الدفع بعد. هل تريد الخروج دون إرساله؟",
    otherWaits: "لم يُرسل: لديك طلب آخر بانتظار التأكيد.",
    confirmed: "تأكد وصول تحويلك",
    waiting: "بانتظار التأكيد",
    waitingText: "يؤكد فريق بسطة دفعتك حين يصله التحويل. ستجد الرد في إشعاراتك.",
    plan: "الباقة",
    sentAt: "أُرسل",
    another: "أرسل طلبًا آخر",
    replaces: "يحل طلبك الجديد محل الطلب المنتظر. إن كنت قد حوّلت المبلغ، فلا ترسله مرة أخرى: صحّح الرقم أو الإيصال فقط.",
    back: "العودة إلى طلبي المنتظر",
    decided: "لم يُرسل: سبق أن رد فريق بسطة على الطلب الذي كان سيحل محله.",
    refused: "لم يتأكد تحويلك الأخير",
    refusedText: "راجع رقم التحويل والمبلغ، ثم ارفع الإيصال وأرسل الطلب مرة أخرى.",
    closed: "الدفع من هنا غير متاح بعد",
    closedText: "سيتاح دفع الباقة من هنا قريبًا.",
    sample: "هذا مثال: لا يُرسل شيء.",
    sampleCliq: "يظهر هنا اسم بسطة على كليك",
    sampleName: "يظهر هنا اسم صاحب الحساب",
    loading: "جارٍ التحميل",
    failed: "تعذّر تحميل هذه الصفحة. حاول مجددًا.",
    retry: "حاول مجددًا",
  },
};

const LEAVE = { en: copy.en.leave, ar: copy.ar.leave };

export function PayPlan() {
  const { lang } = usePrefs();
  const c = copy[lang];
  const asked = useSearchParams().get("plan");
  const [state, setState] = useState<PayState>({ is: "loading" });
  /* the tour or a guest: nothing is asked or sent */
  const [local, setLocal] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const top = useRef<HTMLHeadingElement>(null);
  /* the reads and changes are counted: an answer older than what is shown is dropped */
  const turn = useRef(0);
  const from = useRef(0);

  /* what he pressed is gone once this is drawn: the focus goes to what took its place */
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    top.current?.focus();
  }, [state]);

  usePageTitle(`${brandName(lang)} | ${c.page}`);

  /* his request as the page has it, for what listens outside the drawing */
  const shown = useRef<PlanRequest | null>(null);
  useEffect(() => {
    if (state.is !== "ready") return;
    const waited = shown.current?.status === "waiting";
    shown.current = state.info.request;
    /* sent or answered while the page was open: the plan every page shares is read again, as it says whether
       a transfer is being checked */
    if (waited !== (state.info.request?.status === "waiting")) void refreshPlan();
  }, [state]);

  const read = useCallback(async () => {
    const mine = ++turn.current;
    const r = await merchantCall(API, "GET");
    if (mine < from.current) return;
    if (r?.status === 401) void bounceIfSuspended();
    const next = payState(r);
    if (next.is === "ready") {
      from.current = mine;
      setState(next);
    } else setState((s) => (s.is === "ready" ? s : next));
  }, []);

  useEffect(() => {
    let alive = true;
    if (!onServer()) {
      setLocal(true);
      if (demoActive()) void import("./demoData").then(({ tourPlan }) => alive && setState({ is: "ready", info: samplePay("pro", tourPlan(0).paidUntil, storeToday()) }));
      else setState({ is: "ready", info: samplePay(null, null, storeToday()) });
      return () => void (alive = false);
    }
    setState({ is: "loading" });
    /* the reads made before "Try again" no longer count */
    from.current = turn.current + 1;
    void read();
    /* back from his bank's app, or Bastah answered meanwhile */
    const back = () => document.visibilityState === "visible" && void read();
    document.addEventListener("visibilitychange", back);
    /* the bell hears of Bastah's answer by itself: the page follows it (each notice once) */
    let told: string | null = null;
    const heard = () => {
      const id = answerNotice(getNotifications(), shown.current);
      if (!id || id === told) return;
      told = id;
      void read();
    };
    const off = onNotificationsChange(heard);
    return () => {
      document.removeEventListener("visibilitychange", back);
      off();
    };
  }, [attempt, read]);

  const setRequest = (request: PlanRequest) => {
    from.current = ++turn.current;
    setState((s) => (s.is === "ready" ? { is: "ready", info: { ...s.info, request } } : s));
    moved.current = true;
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="settings" subtabs={[c.page]} activeSub={0} />
      {/* as wide as the other settings pages, so the head and tabs stay put when he switches tab */}
      <main data-lang-fade className="mx-auto max-w-[860px] px-5 py-8 md:px-10">
        <SettingsTop page="plan" />
        <PayPlanBody
          lang={lang}
          state={state}
          asked={asked}
          local={local}
          topRef={top}
          onPick={showPlan}
          onSent={setRequest}
          onStale={() => void read()}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      </main>
    </div>
  );
}

type BodyProps = {
  lang: Lang;
  state: PayState;
  asked: string | null;
  local?: boolean;
  topRef?: React.RefObject<HTMLHeadingElement | null>;
  onPick: (plan: PlanId) => void;
  onSent: (r: PlanRequest) => void;
  onStale: () => void;
  onRetry: () => void;
};

/** What is under the tabs, in each state */
export function PayPlanBody({ lang, state, asked, local = false, topRef, onPick, onSent, onStale, onRetry }: BodyProps) {
  const c = copy[lang];
  /* what he typed stays when he picks another plan, and the page as he first saw it: he may have paid by it */
  const [typed, setTyped] = useState("");
  const up = useReceipt(lang, local);
  const [first, setFirst] = useState<PlanPayInfo | null>(null);
  const seen = state.is === "ready" ? firstSeen(first, state.info) : first;
  if (seen !== first) setFirst(seen);
  /* "Send another request": the one that waits, while the form is open to replace it (null: its own screen shows) */
  const [another, setAnother] = useState<string | null>(null);
  const last = state.is === "ready" ? state.info.request : null;
  const waits = last?.status === "waiting" ? last : null;
  const replaced = waits && waits.id === another ? waits : null;
  if (another !== null && state.is === "ready" && !replaced) {
    /* answered meanwhile, or replaced from another tab. Refused: what he typed is what he sends now. */
    setAnother(null);
    if (last && last.status !== "refused") {
      setTyped("");
      up.set(null);
    }
  }
  /* what he pressed is gone once the other screen is drawn: the focus goes to its head */
  const turned = useRef(false);
  useEffect(() => {
    if (!turned.current) return;
    turned.current = false;
    topRef?.current?.focus();
  }, [another, topRef]);
  const turn = (to: PlanRequest | null) => {
    turned.current = true;
    setTyped("");
    /* the same transfer, usually with a wrong number: its receipt stays */
    up.set(to?.receipt ?? null);
    setAnother(to?.id ?? null);
    if (to) onPick(to.plan);
  };
  /* a receipt or a number not sent is asked about before the page is left. Watched here and not in the form: Back changes the
     plan in the address first, and a fresh form would take the question away with the last one. */
  const [sending, setSending] = useState(false);
  const formShown = state.is === "ready" && (!waits || !!replaced) && !!state.info.cliq.cliq;
  const leaveForm = useLeaveGuard(!local && formShown && (typed.trim() !== "" || up.busy || (up.receipt !== null && up.receipt.id !== replaced?.receipt?.id)), sending, LEAVE);
  const sent = (r: PlanRequest) => {
    setTyped("");
    up.set(null);
    setFirst(null);
    setAnother(null);
    onSent(r);
  };
  if (state.is === "failed")
    return (
      <section role="alert" className={`${card} flex flex-wrap items-center justify-between gap-3 text-sm`}>
        <span className="min-w-0 text-muted">{whyRefused(lang, state.said) || c.failed}</span>
        <button type="button" onClick={onRetry} className={dkBtn("ghost")}>
          {c.retry}
        </button>
      </section>
    );
  if (state.is === "loading")
    return (
      <div role="status">
        <span className="sr-only">{c.loading}</span>
        <div className="grid gap-[18px] max-md:hidden">
          <div className={card}>
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="mt-5 h-40 w-full" />
          </div>
          <div className={card}>
            <Skeleton className="h-5 w-40 max-w-full" />
            <Skeleton className="mt-5 h-48 w-full" />
          </div>
        </div>
        <div className="md:hidden">
          <PayPlanShape />
        </div>
      </div>
    );
  const { info } = state;
  const { request } = info;
  if (waits && !replaced) return <Waiting lang={lang} request={waits} renews={waits.plan === info.plan} starts={info.plans.find((p) => p.id === waits.plan)?.starts ?? null} local={local} topRef={topRef} onAnother={info.cliq.cliq ? () => turn(waits) : null} />;
  if (info.next)
    return (
      <section role="status" className={`${card} flex items-start gap-3`}>
        {PLAN_ICON}
        <div className="min-w-0 text-[13px] leading-relaxed">
          <h2 ref={topRef} tabIndex={-1} className="text-[15px] !font-bold outline-none">{c.nextTitle}</h2>
          <p className="mt-1 text-muted">{c.next(upperFirst(planPhrase(info.next.plan, lang)), dateText(info.next.from, lang, "day"), dateText(info.next.until, lang, "day"))}</p>
        </div>
      </section>
    );
  const picked = pickedPlan(asked, info);
  const plan = info.plans.find((p) => p.id === picked) ?? null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
      {replaced && (
        <section className={`${card} flex items-start gap-3`}>
          <StatusMark is="waiting" />
          <div className="min-w-0 text-[13px] leading-relaxed">
            <p>{c.replaces}</p>
            <p className="mt-1 text-muted">
              {c.ref}: <bdi className="break-all">{replaced.reference}</bdi>
            </p>
            <button type="button" onClick={() => leaveForm(() => turn(null))} className={dkBtn("ghost", "sm", "mt-3")}>
              {c.back}
            </button>
          </div>
        </section>
      )}
      {request?.status === "refused" && (
        <section role="status" className={`${card} flex items-start gap-3`}>
          <StatusMark is="refused" />
          <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
            <h2 className="text-[15px] !font-bold">{c.refused}</h2>
            {request.reason && <RefusedReason>{request.reason}</RefusedReason>}
            <p className="mt-2 text-muted">
              {c.ref}: <bdi className="break-all">{request.reference}</bdi>. {c.refusedText}
            </p>
          </div>
        </section>
      )}
      {request?.status === "received" && (
        <section role="status" className={`${card} flex items-start gap-3 !border-success/20 !bg-success-tint`}>
          <StatusMark is="received" />
          <div className="min-w-0 text-[13px] leading-relaxed">
            <h2 className="text-[15px] !font-bold">{c.confirmed}</h2>
            {info.plan && (
              <p className="mt-1 text-muted">
                {PLAN_NAMES[info.plan][lang]}{info.paidUntil && `${lang === "ar" ? "، " : ", "}${lowerFirst(c.paidUntil(dateText(info.paidUntil, lang, "day")))}`}
              </p>
            )}
          </div>
        </section>
      )}
      <Pick lang={lang} info={info} plan={plan} topRef={topRef} onPick={onPick} />
      {/* a fresh form for each plan: nothing said about the last one stays, only the receipt and the number */}
      {info.cliq.cliq ? plan && <Pay key={plan.id} lang={lang} info={info} plan={plan} local={local} replaces={replaced?.id} typed={typed} onType={setTyped} up={up} changed={changedSince(first, info, plan.id)} onSending={setSending} onSent={sent} onStale={onStale} /> : <Closed lang={lang} />}
    </div>
  );
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
type Offer = PlanPayInfo["plans"][number];

function Pick({ lang, info, plan, topRef, onPick }: { lang: Lang; info: PlanPayInfo; plan: Offer | null; topRef?: React.Ref<HTMLHeadingElement>; onPick: (plan: PlanId) => void }) {
  const c = copy[lang];
  const name = useId();
  return (
    <section aria-labelledby={`${name}-t`} className={card}>
      <h2 id={`${name}-t`} ref={topRef} tabIndex={-1} className={`${head} mb-4 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
        {PLAN_ICON}
        {c.pick}
      </h2>
      <div role="radiogroup" aria-labelledby={`${name}-t`} className="grid gap-2.5 sm:grid-cols-3">
        {info.plans.map((p) => (
          <label key={p.id} className="relative flex cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-control bg-card px-4 py-3.5 transition-colors hover:bg-soft has-[:checked]:border-dk-ink has-[:checked]:bg-dk-tint has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary sm:flex-col sm:items-start">
            <input type="radio" name={name} value={p.id} checked={p.id === plan?.id} onChange={() => onPick(p.id)} className="sr-only" />
            <span className="min-w-0">
              <b className="block text-[15px] font-bold">{PLAN_NAMES[p.id][lang]}</b>
              {p.id === info.plan && <span className="block text-[12px] leading-snug text-muted">{c.yours}{info.paidUntil && <span className="block">{c.paidUntil(dateText(info.paidUntil, lang, "day"))}</span>}</span>}
            </span>
            <span className="text-[12.5px] text-muted">
              <Jod n={p.price} lang={lang} curAs="span" numAs="span" numClass="text-[15px] font-semibold tabular-nums text-fg" /> {c.month}
            </span>
          </label>
        ))}
      </div>
      {plan && (
        <div aria-live="polite" className="mt-4 rounded-[14px] bg-soft px-4 py-3.5 text-[13px] leading-relaxed">
          <p>
            {plan.kind === "start" ? c.start : plan.kind === "renew" ? c.renew : plan.starts && info.plan ? c.starts(planPhrase(info.plan, lang), dateText(plan.starts, lang, "day")) : c.change}
          </p>
          <p className="mt-1">
            <span className="text-muted">{c.until}</span> <b className="font-semibold">{dateText(plan.until, lang, "day")}</b>
            {!fixedDay(info, plan, storeToday()) && <span className="text-muted"> ({c.ifToday})</span>}
          </p>
        </div>
      )}
      <PlansLink lang={lang} compare className={`mt-4 inline-block rounded text-[13px] font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${thumbArea}`}>
        {c.compare}
      </PlansLink>
    </section>
  );
}

/** The ways to pay: CliQ, the one open now (its colour says it is picked), and a card and Apple Pay, off until Bastah can charge them (owner, 29 Dec 2026) */
export function Ways({ lang }: { lang: Lang }) {
  const c = copy[lang];
  const id = useId();
  const tile = "flex min-h-[72px] flex-col items-start justify-between gap-2 rounded-[14px] border px-4 py-3";
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-[13px] !font-semibold">{c.ways}</h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div role="radio" aria-checked tabIndex={0} className={`${tile} col-span-2 !justify-center border-dk-ink bg-dk-tint outline-none focus-visible:ring-2 focus-visible:ring-primary sm:col-span-1`}>
          <PaymentMark method="cliq" name="CliQ" size={26} />
        </div>
        <div role="radio" aria-checked={false} aria-disabled className={`${tile} cursor-not-allowed border-dashed border-control`}>
          <span className="flex items-center gap-2.5 opacity-60">
            <PaymentMark method="card" name={c.card} size={26} />
            <PaymentMethodIcon method="mastercard" size={26} className="!w-auto" />
          </span>
          <span className="text-[12px] text-muted">{c.soon}</span>
        </div>
        <div role="radio" aria-checked={false} aria-disabled className={`${tile} cursor-not-allowed border-dashed border-control`}>
          <span className="opacity-60"><PaymentMark method="apple" name="Apple Pay" size={26} /></span>
          <span className="text-[12px] text-muted">{c.soon}</span>
        </div>
      </div>
    </div>
  );
}

/** One line of what the transfer needs, with its copy button */
export function Line({ label, hint, value, copyLabel, children }: { label: string; hint?: string; value?: string; copyLabel?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <dt className="text-[12px] text-muted">{label}</dt>
        <dd className="mt-0.5 break-words text-[14.5px] font-semibold">
          {children}
          {hint && <span className="block text-[12px] font-normal text-muted">{hint}</span>}
        </dd>
      </div>
      {value && copyLabel && <CopyButton value={value} size="icon" label={copyLabel} />}
    </div>
  );
}

function Pay({ lang, info, plan, local, replaces, typed, onType, up, changed, onSending, onSent, onStale }: { lang: Lang; info: PlanPayInfo; plan: Offer; local: boolean; /* the waiting request this one takes the place of */ replaces?: string; typed: string; onType: (s: string) => void; up: ReceiptUpload; changed: "price" | "cliq" | null; onSending: (on: boolean) => void; onSent: (r: PlanRequest) => void; onStale: () => void }) {
  const c = copy[lang];
  const id = useId();
  const save = useSaveState();
  const [bad, setBad] = useState(false);
  const [problem, setProblem] = useMsg(lang);
  const box = useRef<HTMLInputElement>(null);
  /* longer than a transfer's number can be: said as it is pasted, never cut to fit */
  const wrong = bad || (typed.length > REFERENCE_MAX && !cleanReference(typed));
  const asked = askedAmount(info, plan.id);
  const now = jodText(plan.price, lang);
  /* what stands against sending: his last amount and the price now, said once */
  const against = problem || (changed === "cliq" ? c.cliqChanged : changed === "price" ? c.priceChanged(now) : "");
  const notes = [asked !== null && against === c.priceChanged(now) ? "" : against, asked === null ? "" : c.priceSince(jodText(asked, lang), now)].filter(Boolean);

  const { receipt } = up;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (save.state === "loading" || !receipt || up.busy) return;
    setProblem("");
    const reference = cleanReference(typed);
    if (!reference) {
      setBad(true);
      box.current?.focus();
      return;
    }
    if (local) return onSent({ id: "sample", plan: plan.id, amount: plan.price, reference, sentAt: new Date().toISOString(), status: "waiting", reason: "", receipt });
    save.start();
    onSending(true);
    const r = await merchantCall(API, "POST", { plan: plan.id, price: plan.price, reference, cliq: info.cliq.cliq, receipt: receipt.id, ...(replaces ? { replaces } : {}) });
    const said = r?.data.result;
    onSending(false);
    save.finish(said === "ok");
    if (r && said === "ok") {
      onSent(r.data.request as PlanRequest);
      /* maybe the answer kept from an earlier press: Bastah may have answered it meanwhile */
      if (r.before) onStale();
      return;
    }
    if (r?.status === 401) void bounceIfSuspended();
    if (said === "invalid") setBad(true);
    /* the page turns to the one that waits, so this is said over it */
    else if (said === "waiting" || said === "decided" || said === "next") toast({ key: "plan-pay", tone: "bad", title: said === "waiting" ? c.otherWaits : said === "next" ? c.nextWaits : c.decided, role: "alert" });
    else if (said === "no-receipt") up.set(null, (l) => receiptWords[l].again);
    else if (said === "cliq-changed") setProblem((l) => copy[l].cliqChanged);
    else setProblem((l) => said === "price-changed" ? copy[l].priceChanged(jodText(Number(r?.data.price), l)) : whyRefused(l, r) || copy[l].notDone);
    /* the page is out of date: another tab sent one, or Bastah answered it, changed the price or closed paying */
    if (said === "waiting" || said === "decided" || said === "next" || said === "not-open" || said === "price-changed" || said === "cliq-changed") onStale();
  };

  return (
    <section aria-labelledby={`${id}-t`} className={`${card} [animation-delay:60ms]`}>
      <Ways lang={lang} />
      <h2 id={`${id}-t`} className={`${head} mt-6`}>{c.pay}</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.payLead}</p>
      <dl className="mt-4 divide-y divide-dk-line rounded-[14px] border border-dk-line">
        <Line label={c.cliq} value={local ? undefined : info.cliq.cliq} copyLabel={c.copy.cliq}>
          {local ? <span className="font-normal text-muted">{c.sampleCliq}</span> : <bdi dir="ltr" className="break-all">{info.cliq.cliq}</bdi>}
        </Line>
        <Line label={c.holder}>{local ? <span className="font-normal text-muted">{c.sampleName}</span> : <bdi>{info.cliq.name}</bdi>}</Line>
        <Line label={c.amount} value={moneyText(plan.price)} copyLabel={c.copy.amount}>
          <Jod n={plan.price} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />
        </Line>
        {info.storeNumber && (
          <Line label={c.store} hint={c.storeHint} value={info.storeNumber} copyLabel={c.copy.store}>
            <bdi dir="ltr" className="tabular-nums">{info.storeNumber}</bdi>
          </Line>
        )}
      </dl>
      <TransferReceipt lang={lang} up={up} next={box} className="mt-5" />
      {!receipt && (
        <>
          {notes.map((x) => (
            <p key={x} role="alert" className="mt-3 text-[13px] leading-relaxed text-rose-700">{x}</p>
          ))}
          {local && <p className="mt-3 text-[12.5px] text-muted">{c.sample}</p>}
        </>
      )}
      {/* the tour locks its forms (DemoBoot.tsx); its line stands beside the button here. Nothing to type or press before the receipt is in. */}
      {receipt && <form noValidate data-demo-quiet onSubmit={(e) => void send(e)} className="mt-5">
        <label htmlFor={`${id}-ref`} className="mb-1.5 block text-[13px] font-semibold">{c.ref}</label>
        <input
          ref={box}
          id={`${id}-ref`}
          value={typed}
          onChange={(e) => (onType(e.target.value), setBad(false))}
          dir="ltr"
          autoComplete="off"
          aria-invalid={wrong || undefined}
          aria-describedby={`${id}-hint`}
          className={`${field} rtl:text-right ${wrong ? "!border-rose-600 focus:!ring-rose-600/20" : ""}`}
        />
        <p id={`${id}-hint`} role={wrong ? "alert" : undefined} className={`mt-1.5 text-[12.5px] leading-relaxed ${wrong ? "text-rose-700" : "text-muted"}`}>{wrong ? c.refBad : c.refHint}</p>
        {notes.map((x) => (
          <p key={x} role="alert" className="mt-3 text-[13px] leading-relaxed text-rose-700">{x}</p>
        ))}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <StatefulButton type="submit" state={save.state} disabled={up.busy} loadingText={c.sending} successText={c.sent} className={dkBtn("ink", "md", "min-h-11")}>
            {c.paid}
          </StatefulButton>
          {local && <span className="text-[12.5px] text-muted">{c.sample}</span>}
        </div>
        <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">{cliqTimeNote(lang, plan.kind === "renew" ? "renewal" : "plan", plan.starts)}</p>
      </form>}
    </section>
  );
}

/** `onAnother`: he typed a wrong number, say, and sends another request in this one's place (null: no CliQ name to send to) */
function Waiting({ lang, request, renews, starts, local, topRef, onAnother }: { lang: Lang; request: PlanRequest; renews: boolean; starts: string | null; local: boolean; topRef?: React.Ref<HTMLHeadingElement>; onAnother: (() => void) | null }) {
  const c = copy[lang];
  const rows: [string, React.ReactNode][] = [
    [c.plan, PLAN_NAMES[request.plan][lang]],
    [c.amount, <Jod key="a" n={request.amount} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />],
    [c.ref, <bdi key="r" className="break-all">{request.reference}</bdi>],
    ...(request.receipt ? [[receiptWords[lang].title, <bdi key="f" className="break-all">{request.receipt.name}</bdi>] as [string, React.ReactNode]] : []),
    [c.sentAt, dateText(request.sentAt, lang, "stamp")],
  ];
  return (
    <section className={card}>
      <h2 ref={topRef} tabIndex={-1} className={`${head} rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
        <StatusMark is="waiting" />
        {c.waiting}
      </h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.waitingText}</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{cliqTimeNote(lang, renews ? "renewal" : "plan", starts)}</p>
      <dl className="mt-4 divide-y divide-dk-line rounded-[14px] border border-dk-line text-[13.5px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="min-w-0 text-end font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {onAnother && (
          <button type="button" onClick={onAnother} className={dkBtn("ghost", "md", "min-h-11")}>
            {c.another}
          </button>
        )}
        {local && <span className="text-[12.5px] text-muted">{c.sample}</span>}
      </div>
    </section>
  );
}

/** No CliQ name in Diwan yet: no payment, only that it opens here soon */
function Closed({ lang }: { lang: Lang }) {
  const c = copy[lang];
  return (
    <section className={`${card} [animation-delay:60ms] flex items-center gap-4`}>
      <TwoTone name="info" size={28} />
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] !font-bold">{c.closed}</h2>
        <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{c.closedText}</p>
      </div>
    </section>
  );
}
