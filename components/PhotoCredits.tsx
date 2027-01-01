"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { card, head } from "./ClaudeSettings";
import { countNum } from "./arCount";
import { brandName, type Lang } from "./content";
import { DashboardBar } from "./DashboardBar";
import { dkBtn } from "./dash/Button";
import { DkIcon } from "./dash/Icon";
import { toast } from "./dash/Toast";
import { dateText } from "./jordanTime";
import { Jod } from "./Jod";
import { useLeaveGuard } from "./leaveGuard";
import { merchantCall, onServer } from "./merchantApi";
import { useMsg } from "./message";
import { jodText, moneyText } from "./moneyText";
import { getNotifications, onNotificationsChange } from "./notifications";
import { usePageTitle } from "./pageTitle";
import { CreditCounts, creditWords } from "./PhotoCreditsCard";
import { creditsAnswer, creditsChanged, creditsShown, creditsState, joinLines, NO_REFUND, offers, photosText, type CreditKind, type CreditRequest, type CreditsState, type Lines, type PhotoCreditsInfo } from "./photoCredits";
import { copy as payCopy, Line, Ways } from "./PayPlan";
import { cleanReference, cliqTimeNote, REFERENCE_MAX } from "./planPay";
import { usePrefs } from "./Prefs";
import { field, SettingsTop, TwoTone } from "./Settings";
import { Skeleton } from "./Skeleton";
import { StatefulButton } from "./StatefulButton";
import { bounceIfSuspended } from "./suspended";
import { useSaveState } from "./saveState";
import { receiptWords, TransferReceipt, useReceipt, type ReceiptUpload } from "./TransferReceipt";
import { whyRefused } from "./whyRefused";
import { CREDIT_ICON, creditTone, RefusedReason, StatusGlyph, StatusMark } from "./payLook";

/* «رصيد الصور» / "Photo credits", /settings/photo-credits (owner, 30 Dec 2026; the rules: photoCredits.ts): the photos he
   has, then a pack to buy by CliQ as a plan is paid (PayPlan.tsx, whose parts and words are used here): he sends the money,
   uploads the transfer's receipt, types its number, and the credits are his once Bastah's staff confirm it. Under it, every
   credit he got, used or got back. */

const API = "/api/photo-credits";

const words = {
  en: {
    pick: "Pick a pack",
    waitingText: "We received your request. Your credits will be added after we confirm the payment.",
    pack: "Photo credits",
    confirmed: "Your transfer was confirmed",
    added: (photos: string) => `Credits for ${photos} were added.`,
    priceChanged: (price: string) => `The price of this pack is now ${price}. If you already sent the old amount, write to support.`,
    since: (photos: string, asked: string) => `Your last request was for ${photos} at ${asked}, and that offer has changed. If you already sent the money, write to support before you send the request again.`,
    gone: "This pack isn't sold any more. Pick another one. If you already sent the money, write to support.",
    off: "“Improve photo” was turned off a moment ago, so credits can't be bought now. If you already sent the money, write to support.",
    closedText: "You can buy credits here soon.",
    history: "Your credits so far",
    kinds: { added: "Credits you bought", used: "A photo you made", returned: "Came back: the photo couldn't be made", adjusted: "Changed by Bastah" } satisfies Record<CreditKind, string>,
    balance: (n: string) => `Left: ${n}`,
    none: "Nothing yet. What you buy and use shows here.",
    older: "Show older",
    failedOlder: "The older ones couldn't be loaded. Try again.",
  },
  ar: {
    pick: "اختر عدد الصور",
    waitingText: "استلمنا طلبك. سيُضاف رصيدك بعد أن نؤكد الدفعة.",
    pack: "رصيد الصور",
    confirmed: "تأكد وصول تحويلك",
    added: (photos: string) => `أُضيف رصيد ${photos}.`,
    priceChanged: (price: string) => `أصبح سعر هذا العدد ${price}. إن كنت قد حوّلت المبلغ القديم، راسل الدعم.`,
    since: (photos: string, asked: string) => `كان طلبك الأخير عن ${photos} بمبلغ ${asked}، وقد تغيّر هذا العرض. إن كنت قد حوّلت المبلغ، راسل الدعم قبل أن ترسل الطلب مرة أخرى.`,
    gone: "لم يعد هذا العدد معروضًا. اختر عددًا آخر. إن كنت قد حوّلت المبلغ، راسل الدعم.",
    off: "أُوقفت «حسّن الصورة» قبل لحظات، فلا يمكن شراء رصيد الآن. إن كنت قد حوّلت المبلغ، راسل الدعم.",
    closedText: "سيتاح شراء الرصيد من هنا قريبًا.",
    history: "سجل رصيدك",
    kinds: { added: "رصيد اشتريته", used: "صورة أنشأتها", returned: "عاد إلى رصيدك: تعذّر إنشاء الصورة", adjusted: "تعديل من بسطة" } satisfies Record<CreditKind, string>,
    balance: (n: string) => `المتبقي: ${n}`,
    none: "لا شيء بعد. يظهر هنا ما تشتريه وما تستخدمه.",
    older: "عرض الأقدم",
    failedOlder: "تعذّر تحميل الأقدم. حاول مجددًا.",
  },
};

const LEAVE = { en: payCopy.en.leave, ar: payCopy.ar.leave };
/* the tour and a guest have no photos to improve, so nothing to buy */
const NONE: PhotoCreditsInfo = { on: false, limit: 0, used: 0, credits: 0, cliq: { cliq: "", name: "" }, storeNumber: "", packs: [], request: null, history: [], next: null };

export function PhotoCredits() {
  const { lang } = usePrefs();
  const title = creditWords[lang].title;
  const [state, setState] = useState<CreditsState>({ is: "loading" });
  const [attempt, setAttempt] = useState(0);
  /* the reads and changes are counted: an answer older than what is shown is dropped */
  const turn = useRef(0);
  const from = useRef(0);
  const shown = useRef<CreditRequest | null>(null);
  useEffect(() => {
    if (state.is === "ready") shown.current = state.info.request;
  }, [state]);
  usePageTitle(`${brandName(lang)} | ${title}`);

  const read = useCallback(async () => {
    const mine = ++turn.current;
    const r = await merchantCall(API, "GET");
    if (mine < from.current) return;
    if (r?.status === 401) void bounceIfSuspended();
    const next = creditsState(r);
    if (next.is === "ready") {
      from.current = mine;
      setState(next);
    } else setState((s) => (s.is === "ready" ? s : next));
  }, []);

  useEffect(() => {
    if (!onServer()) {
      setState({ is: "ready", info: NONE });
      return;
    }
    setState({ is: "loading" });
    from.current = turn.current + 1;
    void read();
    /* back from his bank's app, or Bastah answered meanwhile */
    const back = () => document.visibilityState === "visible" && void read();
    document.addEventListener("visibilitychange", back);
    let told: string | null = null;
    const opened = Date.now();
    const off = onNotificationsChange(() => {
      const id = creditsAnswer(getNotifications(), shown.current, opened);
      if (!id || id === told) return;
      told = id;
      void read();
    });
    return () => {
      document.removeEventListener("visibilitychange", back);
      off();
    };
  }, [attempt, read]);

  /* never sold to him and off now (a tour and a guest too): the page is not his to see, as its card in Settings isn't */
  const router = useRouter();
  const hidden = state.is === "ready" && !creditsShown(state.info);
  useEffect(() => {
    if (hidden) router.replace("/settings");
  }, [hidden, router]);

  const setRequest = (request: CreditRequest) => {
    from.current = ++turn.current;
    setState((s) => (s.is === "ready" ? { is: "ready", info: { ...s.info, request } } : s));
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="settings" subtabs={[title]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[860px] px-5 py-8 md:px-10">
        <SettingsTop page="credits" />
        {state.is === "failed" ? (
          <section role="alert" className={`${card} flex flex-wrap items-center justify-between gap-3 text-sm`}>
            <span className="min-w-0 text-muted">{whyRefused(lang, state.said) || payCopy[lang].failed}</span>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={dkBtn("ghost")}>{payCopy[lang].retry}</button>
          </section>
        ) : state.is === "loading" || hidden ? (
          <div role="status" className="grid gap-[18px]">
            <span className="sr-only">{payCopy[lang].loading}</span>
            {["h-[78px]", "h-[78px]", "h-64"].map((h, i) => (
              <div key={i} className={card}>
                <Skeleton className="h-5 w-40 max-w-full" />
                <Skeleton className={`mt-5 w-full ${h}`} />
              </div>
            ))}
          </div>
        ) : (
          <PhotoCreditsBody lang={lang} info={state.info} onSent={setRequest} onStale={() => void read()} />
        )}
      </main>
    </div>
  );
}

/** What is under the tabs once it is read */
export function PhotoCreditsBody({ lang, info, onSent, onStale }: { lang: Lang; info: PhotoCreditsInfo; onSent: (r: CreditRequest) => void; onStale: () => void }) {
  const c = payCopy[lang];
  const w = words[lang];
  const cw = creditWords[lang];
  const top = useRef<HTMLHeadingElement>(null);
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const up = useReceipt(lang, !onServer());
  /* the page as he first saw it: he may have paid by it */
  const [first, setFirst] = useState<PhotoCreditsInfo>(info);
  /* "Send another request": the waiting one the form is open to replace */
  const [another, setAnother] = useState<string | null>(null);
  const { request } = info;
  const waits = request?.status === "waiting" ? request : null;
  const replaced = waits && waits.id === another ? waits : null;
  if (another !== null && !replaced) {
    /* answered meanwhile, or replaced from another tab. Refused: what he typed is what he sends now. */
    setAnother(null);
    if (request?.status !== "refused") {
      setTyped("");
      up.set(null);
    }
  }
  /* what he pressed is gone once another view is drawn: the focus goes to its heading */
  const view = waits && !replaced ? "waiting" : "form";
  const was = useRef(view);
  useEffect(() => {
    if (was.current !== view) top.current?.focus();
    was.current = view;
  }, [view]);
  const turn = (to: CreditRequest | null) => {
    setTyped("");
    /* the same transfer, usually with a wrong number: its receipt stays */
    up.set(to?.receipt ?? null);
    setAnother(to?.id ?? null);
    setPicked(to?.credits ?? null);
  };
  const [sending, setSending] = useState(false);
  const open = info.on || !!replaced;
  const packs = offers(info, replaced);
  /* until he picks: the pack of the request that was not confirmed, while it is still sold */
  const opensOn = picked ?? (request && request.status !== "received" ? request.credits : null);
  const pack = packs.find((p) => p.credits === opensOn) ?? packs[0] ?? null;
  const formShown = view === "form" && open && !!info.cliq.cliq && !!pack;
  const leaveForm = useLeaveGuard(formShown && (typed.trim() !== "" || up.busy || (up.receipt !== null && up.receipt.id !== replaced?.receipt?.id)), sending, LEAVE);
  const sent = (r: CreditRequest) => {
    setTyped("");
    up.set(null);
    setFirst(info);
    setAnother(null);
    setPicked(null);
    onSent(r);
  };
  const refused = request?.status === "refused" ? request : null;
  const note = (is: "refused" | "received", title: string, children: React.ReactNode) => (
    <section role="status" className={`${card} flex items-start gap-3 ${is === "received" ? "!border-success/20 !bg-success-tint" : ""}`}>
      <StatusMark is={is} />
      <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
        <h2 className="text-[15px] !font-bold">{title}</h2>
        {children}
      </div>
    </section>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
      <section aria-labelledby="credits-have" className={card}>
        <h2 id="credits-have" className={`${head} mb-4`}>
          <DkIcon name="image" size={22} />
          {cw.title}
        </h2>
        <CreditCounts lang={lang} info={info} />
        <p className="mt-3 text-[13px] leading-relaxed text-muted">{info.on ? cw.order : cw.off}</p>
      </section>
      {refused &&
        note(
          "refused",
          c.refused,
          <>
            {refused.reason && <RefusedReason>{refused.reason}</RefusedReason>}
            <p className="mt-2 text-muted">
              {c.ref}: <bdi className="break-all">{refused.reference}</bdi>. {info.on && c.refusedText}
            </p>
          </>,
        )}
      {request?.status === "received" && note("received", w.confirmed, <p className="mt-1 text-muted">{w.added(photosText(request.credits, lang))}</p>)}
      {waits && !replaced && <Waiting lang={lang} request={waits} topRef={top} onAnother={info.cliq.cliq ? () => turn(waits) : null} />}
      {replaced && (
        <section className={`${card} flex items-start gap-3`}>
          <StatusMark is="waiting" />
          <div className="min-w-0 text-[13px] leading-relaxed">
            <p>{c.replaces}</p>
            <p className="mt-1 text-muted">
              {c.ref}: <bdi className="break-all">{replaced.reference}</bdi>
            </p>
            <button type="button" onClick={() => leaveForm(() => turn(null))} className={dkBtn("ghost", "sm", "mt-3")}>{c.back}</button>
          </div>
        </section>
      )}
      {view === "form" && open && pack && (
        <>
          <Packs lang={lang} packs={packs} picked={pack.credits} topRef={top} onPick={setPicked} />
          {info.cliq.cliq ? (
            <Pay
              key={pack.credits}
              lang={lang}
              info={info}
              pack={pack}
              replaces={replaced?.id}
              typed={typed}
              onType={setTyped}
              up={up}
              changed={creditsChanged(first, info, pack)}
              since={refused && !info.packs.some((p) => p.credits === refused.credits && p.price === refused.amount) ? w.since(photosText(refused.credits, lang), jodText(refused.amount, lang)) : ""}
              onSending={setSending}
              onSent={sent}
              onStale={onStale}
            />
          ) : (
            <section className={`${card} flex items-center gap-4`}>
              <TwoTone name="info" size={28} />
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] !font-bold">{c.closed}</h2>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{w.closedText}</p>
              </div>
            </section>
          )}
        </>
      )}
      {(info.on || info.history.length > 0) && <History lang={lang} info={info} />}
    </div>
  );
}

function Packs({ lang, packs, picked, topRef, onPick }: { lang: Lang; packs: PhotoCreditsInfo["packs"]; picked: number; topRef: React.Ref<HTMLHeadingElement>; onPick: (credits: number) => void }) {
  const name = useId();
  return (
    <section aria-labelledby={`${name}-t`} className={card}>
      <h2 id={`${name}-t`} ref={topRef} tabIndex={-1} className={`${head} mb-4 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary`}>{words[lang].pick}</h2>
      <div role="radiogroup" aria-labelledby={`${name}-t`} className="grid gap-2.5 sm:grid-cols-3">
        {packs.map((p) => (
          <label key={p.credits} className="pl-pack relative flex cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-control bg-card px-4 py-3.5 hover:bg-soft has-[:checked]:border-dk-ink has-[:checked]:bg-dk-tint has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary sm:flex-col sm:items-start">
            <input type="radio" name={name} value={p.credits} checked={p.credits === picked} onChange={() => onPick(p.credits)} className="sr-only" />
            <span className="flex items-center gap-2.5">
              <DkIcon name="image" size={20} />
              <b className="text-[15px] font-bold">{photosText(p.credits, lang)}</b>
            </span>
            {p.credits === picked && <span aria-hidden className="pl-pick"><StatusGlyph is="received" draw /></span>}
            <span className="text-[12.5px] text-muted">
              <Jod n={p.price} lang={lang} curAs="span" numAs="span" numClass="text-[15px] font-semibold tabular-nums text-fg" />
            </span>
          </label>
        ))}
      </div>
      {/* said before he pays (owner's rule) */}
      <p className="mt-4 rounded-[14px] bg-soft px-4 py-3 text-[13px] leading-relaxed">{NO_REFUND[lang]}</p>
    </section>
  );
}

type PayProps = {
  lang: Lang;
  info: PhotoCreditsInfo;
  pack: PhotoCreditsInfo["packs"][number];
  replaces?: string;
  typed: string;
  onType: (s: string) => void;
  up: ReceiptUpload;
  changed: "price" | "cliq" | null;
  /** his refused request was for a pack or a price that is not offered now */
  since: string;
  onSending: (on: boolean) => void;
  onSent: (r: CreditRequest) => void;
  onStale: () => void;
};

function Pay({ lang, info, pack, replaces, typed, onType, up, changed, since, onSending, onSent, onStale }: PayProps) {
  const c = payCopy[lang];
  const w = words[lang];
  const id = useId();
  const save = useSaveState();
  const [bad, setBad] = useState(false);
  const [problem, setProblem] = useMsg(lang);
  const box = useRef<HTMLInputElement>(null);
  /* longer than a transfer's number can be: said as it is pasted, never cut to fit */
  const wrong = bad || (typed.length > REFERENCE_MAX && !cleanReference(typed));
  const notes = [problem || (changed === "cliq" ? c.cliqChanged : changed === "price" ? w.priceChanged(jodText(pack.price, lang)) : ""), since].filter(Boolean);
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
    save.start();
    onSending(true);
    const r = await merchantCall(API, "POST", { credits: pack.credits, price: pack.price, reference, cliq: info.cliq.cliq, receipt: receipt.id, ...(replaces ? { replaces } : {}) });
    const said = r?.data.result;
    onSending(false);
    save.finish(said === "ok");
    if (r && said === "ok") {
      onSent(r.data.request as CreditRequest);
      /* maybe the answer kept from an earlier press: Bastah may have answered it meanwhile */
      if (r.before) onStale();
      return;
    }
    if (r?.status === 401) void bounceIfSuspended();
    /* what the page turns away from once it is read again is said over it */
    const over = said === "waiting" ? c.otherWaits : said === "decided" ? c.decided : said === "pack-gone" ? w.gone : said === "off" ? w.off : "";
    if (said === "invalid") setBad(true);
    else if (over) toast({ key: "credits-pay", tone: "bad", title: over, role: "alert" });
    else if (said === "no-receipt") up.set(null, (l) => receiptWords[l].again);
    else if (said === "cliq-changed") setProblem((l) => payCopy[l].cliqChanged);
    else setProblem((l) => (said === "price-changed" ? words[l].priceChanged(jodText(Number(r?.data.price), l)) : whyRefused(l, r) || payCopy[l].notDone));
    if (over || said === "not-open" || said === "price-changed" || said === "cliq-changed") onStale();
  };

  const alerts = notes.map((x) => <p key={x} role="alert" className="mt-3 text-[13px] leading-relaxed text-rose-700">{x}</p>);
  return (
    <section aria-labelledby={`${id}-t`} className={`${card} [animation-delay:60ms]`}>
      <Ways lang={lang} />
      <h2 id={`${id}-t`} className={`${head} mt-6`}>{c.pay}</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.payLead}</p>
      <dl className="mt-4 divide-y divide-dk-line rounded-[14px] border border-dk-line">
        <Line label={c.cliq} value={info.cliq.cliq} copyLabel={c.copy.cliq}><bdi dir="ltr" className="break-all">{info.cliq.cliq}</bdi></Line>
        <Line label={c.holder}><bdi>{info.cliq.name}</bdi></Line>
        <Line label={c.amount} value={moneyText(pack.price)} copyLabel={c.copy.amount}>
          <Jod n={pack.price} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />
        </Line>
        {info.storeNumber && (
          <Line label={c.store} hint={c.storeHint} value={info.storeNumber} copyLabel={c.copy.store}>
            <bdi dir="ltr" className="tabular-nums">{info.storeNumber}</bdi>
          </Line>
        )}
      </dl>
      <TransferReceipt lang={lang} up={up} next={box} className="mt-5" />
      {!receipt && alerts}
      {/* nothing to type or press before the receipt is in */}
      {receipt && (
        <form noValidate onSubmit={(e) => void send(e)} className="mt-5">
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
          {alerts}
          <StatefulButton type="submit" state={save.state} disabled={up.busy} loadingText={c.sending} successText={c.sent} className={dkBtn("ink", "md", "mt-4 min-h-11")}>
            {c.paid}
          </StatefulButton>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">{cliqTimeNote(lang, "credits")}</p>
        </form>
      )}
    </section>
  );
}

function Waiting({ lang, request, topRef, onAnother }: { lang: Lang; request: CreditRequest; topRef: React.Ref<HTMLHeadingElement>; onAnother: (() => void) | null }) {
  const c = payCopy[lang];
  const w = words[lang];
  const rows: [string, React.ReactNode][] = [
    [w.pack, photosText(request.credits, lang)],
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
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{w.waitingText}</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{cliqTimeNote(lang, "credits")}</p>
      <dl className="mt-4 divide-y divide-dk-line rounded-[14px] border border-dk-line text-[13.5px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="min-w-0 text-end font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {onAnother && <button type="button" onClick={onAnother} className={dkBtn("ghost", "md", "mt-4 min-h-11")}>{c.another}</button>}
    </section>
  );
}

function History({ lang, info }: { lang: Lang; info: PhotoCreditsInfo }) {
  const w = words[lang];
  /* the newest are read again with the page; the older ones he opened stay under them */
  const [read, setRead] = useState(info);
  const [lines, setLines] = useState<Lines>(info);
  if (read !== info) {
    setRead(info);
    setLines(joinLines(lines, info));
  }
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const older = async () => {
    if (busy || !lines.next) return;
    setBusy(true);
    setFailed(false);
    const from = lines.next;
    const r = await merchantCall(`${API}?before=${from}`, "GET");
    setBusy(false);
    if (r?.data.result !== "ok") return setFailed(true);
    const got = r.data as unknown as Lines;
    setLines((l) => (l.next === from ? { history: [...l.history, ...got.history], next: got.next } : l));
  };
  return (
    <section aria-labelledby="credits-history" className={card}>
      <h2 id="credits-history" className={`${head} mb-3`}>{w.history}</h2>
      {lines.history.length === 0 ? (
        <p className="text-[13px] text-muted">{w.none}</p>
      ) : (
        <ul className="divide-y divide-dk-line text-[13.5px]">
          {lines.history.map((l, i) => (
            <li key={l.id} className="pl-rise flex items-start gap-3 py-3" style={{ "--i": Math.min(i, 8) } as React.CSSProperties}>
              <DkIcon name={CREDIT_ICON[l.kind]} size={20} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{w.kinds[l.kind]}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">{dateText(l.at, lang, "stamp")}</p>
              </div>
              <div className="shrink-0 text-end tabular-nums">
                <p className={`font-semibold ${creditTone(l)}`}><bdi dir="ltr">{l.amount > 0 ? `+${l.amount}` : l.amount}</bdi></p>
                <p className="mt-0.5 text-[12.5px] text-muted">{w.balance(countNum(l.balance))}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {failed && <p role="alert" className="mt-2 text-[13px] text-rose-700">{w.failedOlder}</p>}
      {lines.next && <button type="button" onClick={() => void older()} disabled={busy} aria-busy={busy} className={dkBtn("ghost", "sm", "mt-3")}>{w.older}</button>}
    </section>
  );
}
