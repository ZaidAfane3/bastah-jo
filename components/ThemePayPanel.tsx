"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Lang } from "./content";
import { useMsg } from "./message";
import { dkBtn } from "./dash/Button";
import { toast } from "./dash/Toast";
import { dateText } from "./jordanTime";
import { Jod } from "./Jod";
import { merchantCall, onServer } from "./merchantApi";
import { jodText, moneyText } from "./moneyText";
import { getNotifications, onNotificationsChange } from "./notifications";
import { copy as planCopy, Line, Ways } from "./PayPlan";
import { cleanReference, cliqTimeNote, REFERENCE_MAX } from "./planPay";
import { payNote, usePublicSettings } from "./platformPublic";
import { field, TwoTone } from "./Settings";
import { Skeleton } from "./Skeleton";
import { StatefulButton } from "./StatefulButton";
import { bounceIfSuspended } from "./suspended";
import { useSaveState } from "./saveState";
import { askedThemeAmount, sampleThemePay, themeAnswerNotice, themeChanged, themePayState, type ThemePayInfo, type ThemePayState, type ThemeRequest, type ThemeSeen } from "./themePay";
import { btnInk } from "./themeLook";
import { receiptWords, TransferReceipt, type ReceiptUpload } from "./TransferReceipt";
import { findTheme, themeArrived, type ThemeInfo } from "./themes";
import { whyRefused } from "./whyRefused";
import { RefusedReason, StatusMark } from "./payLook";

/* Paying for a theme by CliQ inside the theme store's checkout (ThemeStore.tsx): as the plan's payment page does
   (PayPlan.tsx, whose parts and words are used here), he sends the money from his bank's app, uploads the transfer's
   receipt and types its number, and his request waits here until Bastah's staff confirm it in Diwan. Only then is the theme his. In the tour and
   for a guest it is a sample: nothing is sent, and no CliQ name is shown. */

const API = "/api/themes/pay";

const words = {
  en: {
    start: "The theme is yours once Bastah's team confirms your transfer.",
    priceChanged: (price: string) => `The price of this theme is now ${price}. If you already sent the old amount, write to support.`,
    priceSince: (asked: string, price: string) => `Your last request was for ${asked}, and this theme's price is now ${price}. If you already sent ${asked}, write to support before you send the request again.`,
    nowFree: "This theme is free now. If you already sent the money for it, write to support.",
    gone: "This theme was just taken out of the theme store, so it can't be bought now. If you already sent the money, write to support.",
    closedText: "You can pay for this theme here soon. You can still preview it.",
    theme: "Theme",
    other: (name: string) => `Your request for the ${name} theme is waiting for confirmation. You can buy this theme once it is answered.`,
    see: "See the request",
    again: "Send it again",
    refusedFor: (name: string) => `Your transfer for the ${name} theme wasn't confirmed`,
  },
  ar: {
    start: "يصبح الثيم لك حين يؤكد فريق بسطة وصول تحويلك.",
    priceChanged: (price: string) => `أصبح سعر هذا الثيم ${price}. إن كنت قد حوّلت المبلغ القديم، راسل الدعم.`,
    priceSince: (asked: string, price: string) => `كان طلبك الأخير بمبلغ ${asked}، وأصبح سعر هذا الثيم ${price}. إن كنت قد حوّلت ${asked}، راسل الدعم قبل أن ترسل الطلب مرة أخرى.`,
    nowFree: "أصبح هذا الثيم مجانيًا. إن كنت قد حوّلت ثمنه، راسل الدعم.",
    gone: "أُزيل هذا الثيم من متجر الثيمات للتو، لذلك لا يمكن شراؤه الآن. إن كنت قد حوّلت المبلغ، راسل الدعم.",
    closedText: "سيتاح دفع ثمن هذا الثيم من هنا قريبًا. ما زال بإمكانك معاينته.",
    theme: "الثيم",
    other: (name: string) => `طلبك لثيم ${name} بانتظار التأكيد. يمكنك شراء هذا الثيم بعد الرد عليه.`,
    see: "عرض الطلب",
    again: "أرسله مجددًا",
    refusedFor: (name: string) => `لم يتأكد تحويلك عن ثيم ${name}`,
  },
};

/** The checkout's words: the plan page's, with a theme's own where the plan is named */
export const themePayWords = (lang: Lang) => ({ ...planCopy[lang], ...words[lang], soonNote: cliqTimeNote(lang, "theme") });
/** What leaving with a receipt or a number not sent asks */
export const THEME_PAY_LEAVE = { en: planCopy.en.leave, ar: planCopy.ar.leave };

const nameOf = (id: string, lang: Lang): string => findTheme(id)?.name[lang] ?? id;

export type ThemePaying = {
  state: ThemePayState;
  /** the tour or a guest: nothing is asked or sent */
  local: boolean;
  /** what each checkout showed first, which he may have paid by; until his request is sent */
  first: Map<string, ThemeSeen>;
  read: () => Promise<void>;
  setRequest: (r: ThemeRequest) => void;
};

/** His request for a theme, for the whole theme store: asked when the page opens, when he is back from his bank's app, and
    when the bell brings Bastah's answer. A theme confirmed meanwhile joins his themes at once. */
export function useThemePay(): ThemePaying {
  const [state, setState] = useState<ThemePayState>({ is: "loading" });
  const [local, setLocal] = useState(false);
  const [first] = useState(() => new Map<string, ThemeSeen>());
  /* the reads and changes are counted: an answer older than what is shown is dropped */
  const turn = useRef(0);
  const from = useRef(0);
  const shown = useRef<ThemeRequest | null>(null);
  const arrived = useRef("");

  useEffect(() => {
    if (state.is !== "ready") return;
    const r = (shown.current = state.info.request);
    if (r?.status !== "received" || arrived.current === r.id) return;
    arrived.current = r.id;
    first.delete(r.theme);
    void themeArrived(r.theme);
  }, [state, first]);

  const read = useCallback(async () => {
    const mine = ++turn.current;
    const r = await merchantCall(API, "GET");
    if (mine < from.current) return;
    if (r?.status === 401) void bounceIfSuspended();
    const next = themePayState(r);
    if (next.is === "ready") {
      from.current = mine;
      setState(next);
    } else setState((s) => (s.is === "ready" ? s : next));
  }, []);

  useEffect(() => {
    if (!onServer()) {
      setLocal(true);
      setState({ is: "ready", info: sampleThemePay() });
      return;
    }
    void read();
    const back = () => document.visibilityState === "visible" && void read();
    document.addEventListener("visibilitychange", back);
    /* the bell hears of Bastah's answer by itself: the page follows it (each notice once) */
    let told: string | null = null;
    const off = onNotificationsChange(() => {
      const id = themeAnswerNotice(getNotifications(), shown.current);
      if (!id || id === told) return;
      told = id;
      void read();
    });
    return () => {
      document.removeEventListener("visibilitychange", back);
      off();
    };
  }, [read]);

  const setRequest = useCallback((request: ThemeRequest) => {
    from.current = ++turn.current;
    setState((s) => (s.is === "ready" ? { is: "ready", info: { ...s.info, request } } : s));
  }, []);

  return { state, local, first, read, setRequest };
}

/** The request waiting for staff, or null */
export const waitingTheme = (pay: Pick<ThemePaying, "state">): ThemeRequest | null => (pay.state.is === "ready" && pay.state.info.request?.status === "waiting" ? pay.state.info.request : null);

/** Above the themes: his last transfer was not confirmed, with the reason; or one waits for a theme that has no card here
    any more (staff took it out of the store), which a card's own line can't say. `onOpen`: opens its checkout. */
export function ThemePayNotice({ lang, request, listed, onOpen }: { lang: Lang; request: ThemeRequest | null; listed: boolean; onOpen: () => void }) {
  const c = themePayWords(lang);
  const refused = request?.status === "refused";
  if (!request || !(refused || (request.status === "waiting" && !listed))) return null;
  const name = nameOf(request.theme, lang);
  return (
    <section role="status" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[20px] border border-dk-line bg-card p-4">
      <StatusMark is={refused ? "refused" : "waiting"} />
      <div className="min-w-0 flex-1 basis-[220px] text-[13px] leading-relaxed">
        <h2 className="text-[15px] !font-bold">{refused ? c.refusedFor(name) : `${c.waiting}: ${name}`}</h2>
        {refused ? request.reason && <RefusedReason>{request.reason}</RefusedReason> : <p className="mt-0.5 text-muted">{c.soonNote}</p>}
      </div>
      {/* a theme taken out of the store can't be paid for again */}
      {(!refused || listed) && (
        <button type="button" onClick={onOpen} className={dkBtn("ghost", "sm")}>
          {refused ? c.again : c.see}
        </button>
      )}
    </section>
  );
}

type Props = {
  lang: Lang;
  theme: ThemeInfo;
  pay: ThemePaying;
  /** the theme's picture and name, at the top of the checkout */
  tile: React.ReactNode;
  /** said over the form: it was free a moment ago */
  note?: string;
  typed: string;
  onType: (s: string) => void;
  /** the receipt he uploaded (TransferReceipt.tsx), held by the checkout as the number is */
  up: ReceiptUpload;
  /** a request on its way: the checkout stays open for its answer */
  onBusy: (on: boolean) => void;
  /** the server's price is another one */
  onPrice: (price: number) => void;
  onGone: () => void;
  /** the theme is his already (another tab, or staff confirmed it meanwhile) */
  onOwned: () => void;
  /** opens the checkout of the theme whose request waits */
  onSee: (theme: string) => void;
  /** the waiting request the form is open to replace (themeCheckout) */
  replaced: ThemeRequest | null;
  /** "Send another request": opens the form in place of this one; null: another was sent, the form closes */
  onAnother: (r: ThemeRequest | null) => void;
  /** back to the request that waits, once what he typed is asked about */
  onBack: () => void;
};

/** The body and the foot of the checkout for a theme that costs something, in each state */
export function ThemePay({ lang, theme, pay, tile, note, typed, onType, up, onBusy, onPrice, onGone, onOwned, onSee, replaced, onAnother, onBack }: Props) {
  const c = themePayWords(lang);
  const { state } = pay;
  const request = state.is === "ready" ? state.info.request : null;
  const waits = request?.status === "waiting" ? (request.theme === theme.id ? "mine" : "other") : null;
  const view = state.is !== "ready" ? state.is : replaced ? "form" : waits ?? (state.info.cliq.cliq ? "form" : "closed");

  /* a wrong number, say: while there is a CliQ name to send to, and the theme still costs something */
  const another = state.is === "ready" && !!state.info.cliq.cliq && theme.price > 0;
  /* what he pressed is gone once another view is drawn: the focus goes to its heading */
  const top = useRef<HTMLHeadingElement>(null);
  const was = useRef(view);
  useEffect(() => {
    if (was.current !== view && was.current !== "loading") top.current?.focus();
    was.current = view;
  }, [view]);
  const heading = "text-[15px] !font-bold rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary";
  const body = "flex-1 overflow-auto px-[22px] py-5";
  const foot = "border-t border-dk-line px-[22px] py-3.5";

  if (view === "form" && state.is === "ready")
    return <Form key={theme.id} {...{ lang, theme, pay, tile, note, typed, onType, up, onBusy, onPrice, onGone, onOwned, replaced, onAnother, onBack }} info={state.info} topRef={top} heading={heading} body={body} foot={foot} />;

  return (
    <>
      <div className={body}>
        {tile}
        <div className="mt-[22px]">
          {state.is === "loading" && (
            <div role="status">
              <span className="sr-only">{c.loading}</span>
              <Skeleton className="h-5 w-40 max-w-full" />
              <Skeleton className="mt-4 h-48 w-full" />
            </div>
          )}
          {state.is === "failed" && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="min-w-0 text-muted">{whyRefused(lang, state.said) || c.failed}</span>
              <button type="button" onClick={() => void pay.read()} className={dkBtn("ghost")}>{c.retry}</button>
            </div>
          )}
          {view === "closed" && (
            <div className="flex items-start gap-3">
              <TwoTone name="info" />
              <div className="min-w-0">
                <h2 ref={top} tabIndex={-1} className={heading}>{c.closed}</h2>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{c.closedText}</p>
              </div>
            </div>
          )}
          {request && waits === "other" && (
            <div className="flex items-start gap-3">
              <StatusMark is="waiting" />
              <div className="min-w-0">
                <h2 ref={top} tabIndex={-1} className={heading}>{c.waiting}</h2>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{c.other(nameOf(request.theme, lang))}</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{c.soonNote}</p>
              </div>
            </div>
          )}
          {request && waits === "mine" && (
            <>
              <h2 ref={top} tabIndex={-1} className={`${heading} flex items-center gap-2.5`}>
                <StatusMark is="waiting" />
                {c.waiting}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.waitingText}</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{c.soonNote}</p>
              <dl className="mt-4 divide-y divide-dk-line rounded-[14px] border border-dk-line text-[13.5px]">
                {(
                  [
                    [c.theme, theme.name[lang]],
                    [c.amount, <Jod key="a" n={request.amount} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />],
                    [c.ref, <bdi key="r" className="break-all">{request.reference}</bdi>],
                    ...(request.receipt ? [[receiptWords[lang].title, <bdi key="f" className="break-all">{request.receipt.name}</bdi>]] : []),
                    [c.sentAt, dateText(request.sentAt, lang, "stamp")],
                  ] as [string, React.ReactNode][]
                ).map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
                    <dt className="shrink-0 text-muted">{label}</dt>
                    <dd className="min-w-0 text-end font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      </div>
      {request && waits && (waits === "other" || another || pay.local) && (
        <footer className={`${foot} flex flex-wrap items-center gap-3`}>
          {waits === "other" ? (
            <button type="button" onClick={() => onSee(request.theme)} className={dkBtn("ghost", "md", "min-h-11")}>{c.see}</button>
          ) : (
            another && <button type="button" onClick={() => onAnother(request)} className={dkBtn("ghost", "md", "min-h-11")}>{c.another}</button>
          )}
          {pay.local && <span className="text-[12.5px] text-muted">{c.sample}</span>}
        </footer>
      )}
    </>
  );
}

type FormProps = Omit<Props, "onSee"> & { info: ThemePayInfo; topRef: React.Ref<HTMLHeadingElement>; heading: string; body: string; foot: string };

function Form({ lang, theme, pay, tile, note, typed, onType, up, onBusy, onPrice, onGone, onOwned, replaced, onAnother, onBack, info, topRef, heading, body, foot }: FormProps) {
  const c = themePayWords(lang);
  const { local, first } = pay;
  const id = useId();
  const save = useSaveState();
  const platform = usePublicSettings();
  const [bad, setBad] = useState(false);
  const [problem, setProblem] = useMsg(lang);
  const box = useRef<HTMLInputElement>(null);
  /* longer than a transfer's number can be: said as it is pasted, never cut to fit */
  const wrong = bad || (typed.length > REFERENCE_MAX && !cleanReference(typed));
  const now: ThemeSeen = { price: theme.price, cliq: info.cliq.cliq };
  useEffect(() => {
    if (!first.has(theme.id)) first.set(theme.id, { price: theme.price, cliq: info.cliq.cliq });
  }, [first, theme.id, theme.price, info.cliq.cliq]);
  const changed = themeChanged(first.get(theme.id), now);
  const refused = info.request?.status === "refused" && info.request.theme === theme.id ? info.request : null;
  const asked = askedThemeAmount(info.request, theme.id, theme.price);
  const price = jodText(theme.price, lang);
  /* what stands against sending: his last amount and the price now, said once */
  const against = problem || (changed === "cliq" ? c.cliqChanged : changed === "price" ? c.priceChanged(price) : "");
  const notes = [asked !== null && against === c.priceChanged(price) ? "" : against, asked === null ? "" : c.priceSince(jodText(asked, lang), price)].filter(Boolean);
  /* staff's own line beside CliQ in Diwan, when there is one */
  const staffNote = payNote(platform, "cliq", lang);

  const sent = (r: ThemeRequest) => {
    first.delete(theme.id);
    onType("");
    onAnother(null);
    pay.setRequest(r);
  };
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
    if (local) return sent({ id: "sample", theme: theme.id, amount: theme.price, reference, sentAt: new Date().toISOString(), status: "waiting", reason: "", receipt });
    save.start();
    onBusy(true);
    const r = await merchantCall(API, "POST", { theme: theme.id, price: theme.price, reference, cliq: info.cliq.cliq, receipt: receipt.id, ...(replaced ? { replaces: replaced.id } : {}) });
    onBusy(false);
    const said = r?.data.result;
    save.finish(said === "ok");
    if (r && said === "ok") {
      sent(r.data.request as ThemeRequest);
      /* maybe the answer kept from an earlier press: Bastah may have answered it meanwhile */
      if (r.before) void pay.read();
      return;
    }
    if (r?.status === 401) void bounceIfSuspended();
    if (said === "invalid") setBad(true);
    /* the checkout turns to the one that waits, so this is said over it */
    else if (said === "waiting" || said === "decided") toast({ key: "theme-pay", tone: "bad", title: said === "waiting" ? c.otherWaits : c.decided, role: "alert" });
    else if (said === "no-receipt") up.set(null, (l) => receiptWords[l].again);
    else if (said === "price-changed") {
      /* the new price is in the checkout, with what to do about the old one (`changed`; free now: ThemeStore.tsx) */
      const price = Number(r?.data.price);
      if (replaced && !(price > 0)) toast({ key: "theme-pay", tone: "bad", title: c.nowFree, role: "alert" });
      onPrice(price);
    } else if (said === "owned") onOwned();
    else if (said === "gone") {
      setProblem((l) => themePayWords(l).gone);
      onGone();
    } else if (replaced && said === "not-open") toast({ key: "theme-pay", tone: "bad", title: c.closed, role: "alert" });
    else setProblem((l) => said === "cliq-changed" ? themePayWords(l).cliqChanged : whyRefused(l, r) || themePayWords(l).notDone);
    /* the page is out of date: another tab sent one, or Bastah answered it, changed where to pay or closed paying */
    if (said === "waiting" || said === "decided" || said === "not-open" || said === "cliq-changed" || said === "owned") void pay.read();
  };

  return (
    /* the tour locks its forms (DemoBoot.tsx); its line stands beside the button here */
    <form noValidate data-demo-quiet onSubmit={(e) => void send(e)} className="flex min-h-0 flex-1 flex-col">
      <div className={body}>
        {tile}
        {note && <p role="alert" className="mt-3 text-[13px] leading-relaxed text-rose-700">{note}</p>}
        {replaced && (
          <div className="mt-4 flex items-start gap-3 rounded-[14px] border border-dk-line p-4">
            <StatusMark is="waiting" />
            <div className="min-w-0 text-[13px] leading-relaxed">
              <p>{c.replaces}</p>
              <p className="mt-1 text-muted">
                {c.ref}: <bdi className="break-all">{replaced.reference}</bdi>
              </p>
              <button type="button" onClick={onBack} className={dkBtn("ghost", "sm", "mt-3")}>
                {c.back}
              </button>
            </div>
          </div>
        )}
        {refused && (
          <div role="status" className="mt-4 flex items-start gap-3 rounded-[14px] border border-dk-line p-4">
            <StatusMark is="refused" />
            <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
              <h2 className="text-[15px] !font-bold">{c.refused}</h2>
              {refused.reason && <RefusedReason>{refused.reason}</RefusedReason>}
              <p className="mt-2 text-muted">
                {c.ref}: <bdi className="break-all">{refused.reference}</bdi>. {c.refusedText}
              </p>
            </div>
          </div>
        )}
        <div className="mt-[22px]">
          <Ways lang={lang} />
        </div>
        {staffNote && <p dir="auto" className="mt-2 text-xs text-muted">{staffNote}</p>}
        <h2 ref={topRef} tabIndex={-1} className={`${heading} mt-6`}>{c.pay}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{c.payLead} {c.start}</p>
        <dl className="mt-4 divide-y divide-dk-line rounded-[14px] border border-dk-line">
          <Line label={c.cliq} value={local ? undefined : info.cliq.cliq} copyLabel={c.copy.cliq}>
            {local ? <span className="font-normal text-muted">{c.sampleCliq}</span> : <bdi dir="ltr" className="break-all">{info.cliq.cliq}</bdi>}
          </Line>
          <Line label={c.holder}>{local ? <span className="font-normal text-muted">{c.sampleName}</span> : <bdi>{info.cliq.name}</bdi>}</Line>
          <Line label={c.amount} value={moneyText(theme.price)} copyLabel={c.copy.amount}>
            <Jod n={theme.price} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" />
          </Line>
          {info.storeNumber && (
            <Line label={c.store} hint={c.storeHint} value={info.storeNumber} copyLabel={c.copy.store}>
              <bdi dir="ltr" className="tabular-nums">{info.storeNumber}</bdi>
            </Line>
          )}
        </dl>
        <TransferReceipt lang={lang} up={up} next={box} className="mt-5" />
        {/* nothing to type or press before the receipt is in */}
        {receipt && <><label htmlFor={`${id}-ref`} className="mb-1.5 mt-5 block text-[13px] font-semibold">{c.ref}</label>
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
        <p id={`${id}-hint`} role={wrong ? "alert" : undefined} className={`mt-1.5 text-[12.5px] leading-relaxed ${wrong ? "text-rose-700" : "text-muted"}`}>{wrong ? c.refBad : c.refHint}</p></>}
      </div>
      {(receipt || notes.length > 0 || local) && <footer className={foot}>
        {/* beside the button, which stays in sight: the form above it scrolls */}
        {notes.map((x) => (
          <p key={x} role="alert" className="mb-3 text-[13px] leading-relaxed text-rose-700">{x}</p>
        ))}
        {receipt && <StatefulButton type="submit" state={save.state} disabled={up.busy} loadingText={c.sending} successText={c.sent} className={`${btnInk} h-12 w-full text-sm`}>
          {c.paid}
        </StatefulButton>}
        {(receipt || local) && <p className={`${receipt ? "mt-2" : ""} text-center text-[12.5px] leading-relaxed text-muted`}>{receipt && c.soonNote}{local && <span className="block">{c.sample}</span>}</p>}
      </footer>}
    </form>
  );
}
