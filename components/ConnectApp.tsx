"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signedOutHere } from "./accounts";
import { aiAppAtHost, AI_APPS } from "./aiApps";
import { ACCESS_WORDS } from "./AppAccess";
import { BastahLogo } from "./BastahLogo";
import { CLAUDE_ICON, SHOW_CLAUDE_ICON } from "./claudeConnect";
import { answerState, onThisComputer, requestState, type RequestState } from "./claudeConnections";
import { brandName, type Lang } from "./content";
import { DkIcon } from "./dash/Icon";
import type { DkIconName } from "./dash/iconData";
import { demoActive, endDemo, signedInAs } from "./demoSandbox";
import { merchantCall, type Said } from "./merchantApi";
import { usePageTitle } from "./pageTitle";
import { PlanLock } from "./PlanLock";
import { LangSwitch, usePrefs } from "./Prefs";
import { signInAddress } from "./safe";
import { Skeleton } from "./Skeleton";
import { whyRefused } from "./whyRefused";

/* The page an AI app opens to ask a merchant for his store (app/connect, /connect?request=<id>; the routes:
   claudeConnect.ts): which app and which store, what it can and can't see, Allow and Cancel. His answer goes to the
   server, which gives the app's address to go on to. Signed out (a guest too), he signs in first and comes back here.
   ChatGPT and Perplexity ask here too (owner, 1 Jan 2027), each told by the address its answer goes to (aiApps.ts).
   It looks like Google's own "wants access to your account" page (owner, 28 Dec 2026): who asks, by its icon, the store,
   what it will see line by line, what it never sees, then Cancel and Allow.
   It is a page of its own, beside the dashboard's one tab (oneTab.ts), since Settings is often still open. */

const words = {
  en: {
    title: "Connect an AI app",
    ask: (app: React.ReactNode) => <>{app} wants to read your store</>,
    can: "If you allow it, it will be able to see:",
    goes: (host: React.ReactNode) => <>Access goes to {host}</>,
    here: "This is a program on this computer. Allow only if you just started connecting from Claude Code.",
    allow: "Allow",
    allowing: "Allowing…",
    cancel: "Cancel",
    cancelling: "Cancelling…",
    later: "You can disconnect it at any time in your dashboard, under Connect Apps.",
    lock: "Your plan doesn't have this yet, so the app can't be connected now.",
    loading: "Opening the request…",
    expired: "This request is no longer valid",
    expiredBody: "If you already pressed Allow, the app is connected: you will find it in Connect Apps. If not, go back to the AI app and start connecting again.",
    failed: "Couldn't open the request. Try again.",
    unsent: "Couldn't send your answer. Try again.",
    retry: "Try again",
  },
  ar: {
    title: "ربط تطبيق ذكاء اصطناعي",
    ask: (app: React.ReactNode) => <>{app} يطلب قراءة متجرك</>,
    can: "إذا سمحت له، يستطيع أن يرى:",
    goes: (host: React.ReactNode) => <>يذهب إذن القراءة إلى {host}</>,
    here: "هذا برنامج على هذا الكمبيوتر. اسمح له فقط إذا بدأت الربط للتو من Claude Code.",
    allow: "السماح",
    allowing: "جارٍ السماح…",
    cancel: "إلغاء",
    cancelling: "جارٍ الإلغاء…",
    later: "يمكنك فصله في أي وقت من لوحة التحكم، في «ربط التطبيقات».",
    lock: "باقتك لا تشمل هذه الميزة بعد، لذلك لا يمكن ربط التطبيق الآن.",
    loading: "جارٍ فتح الطلب…",
    expired: "لم يعد هذا الطلب صالحًا",
    expiredBody: "إذا ضغطت «السماح» من قبل فالتطبيق مرتبط، وستجده في «ربط التطبيقات». وإلا فارجع إلى تطبيق الذكاء الاصطناعي وابدأ الربط من جديد.",
    failed: "تعذّر فتح الطلب. حاول مجددًا.",
    unsent: "تعذّر إرسال إجابتك. حاول مجددًا.",
    retry: "حاول مجددًا",
  },
};

const API = "/api/connections/request";
type Busy = "allow" | "cancel" | null;

export function ConnectApp() {
  const { lang } = usePrefs();
  const [state, setState] = useState<RequestState>({ is: "loading" });
  const [busy, setBusy] = useState<Busy>(null);
  /* the answer that did not reach the server or was refused; null: none */
  const [unsent, setUnsent] = useState<{ said: Said } | null>(null);
  const id = useRef("");
  /* the ask on its way: one before it says nothing any more */
  const turn = useRef(0);
  const sending = useRef(false);

  usePageTitle(`${brandName(lang)} | ${words[lang].title}`);

  /* Signed out: he signs in and comes back to this same address (safe.ts dashboardNext). The server's "signed out" goes
     through his session's own check (accounts.ts), which leaves with the reason: opened on another device, or a suspended
     store's page. True: he is signed in after all. */
  const signIn = useCallback(async (asked: boolean): Promise<boolean> => {
    if (asked && signedInAs()) return signedOutHere();
    window.location.replace(signInAddress(`${window.location.pathname}${window.location.search}`));
    return false;
  }, []);

  /* `again`: asked a second time, his session being good after all */
  const read = useCallback(async (again = false): Promise<void> => {
    const mine = ++turn.current;
    const q = new URLSearchParams(window.location.search);
    id.current = q.get("request") ?? "";
    sending.current = false;
    setBusy(null);
    setUnsent(null);
    if (q.has("error") || !id.current) return setState({ is: "expired" });
    setState({ is: "loading" });
    /* the tour runs in this tab: it ends, and the page opens again as his own */
    if (demoActive()) return endDemo(window.location.pathname + window.location.search);
    if (!signedInAs()) return void signIn(false);
    const said = await merchantCall(`${API}?id=${encodeURIComponent(id.current)}`, "GET");
    if (mine !== turn.current) return;
    const next = requestState(said);
    if (next.is !== "signin") return setState(next);
    if (!(await signIn(true)) || mine !== turn.current) return;
    if (again) return setState({ is: "failed", said });
    return read(true);
  }, [signIn]);

  useEffect(() => {
    const asks = turn;
    void read();
    /* back from the app with the browser's Back: the request may be used by now */
    const back = (e: PageTransitionEvent) => e.persisted && void read();
    window.addEventListener("pageshow", back);
    return () => {
      asks.current++;
      window.removeEventListener("pageshow", back);
    };
  }, [read]);

  const answer = async (allow: boolean) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(allow ? "allow" : "cancel");
    setUnsent(null);
    const mine = turn.current;
    const r = await merchantCall(API, "POST", { id: id.current, allow });
    if (mine !== turn.current) return;
    const next = answerState(r);
    /* the buttons stay pressed until the app's page takes this one's place */
    if (next.is === "go") return window.location.assign(next.to);
    if (next.is === "signin") return void ((await signIn(true)) && mine === turn.current && read(true));
    sending.current = false;
    setBusy(null);
    if (next.is === "failed") return setUnsent({ said: r });
    if (next.is === "plan") return setState((s) => (s.is === "ready" ? { is: "ready", request: { ...s.request, allowed: false, from: next.from } } : s));
    setState(next);
  };

  return (
    <main className="dash grid min-h-screen grid-cols-[minmax(0,1fr)] place-items-center bg-page px-4 py-10 text-fg">
      <div data-lang-fade className="w-full max-w-[500px] rounded-[28px] bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-8">
        <header className="-mx-5 mb-7 flex items-center justify-between gap-3 border-b border-fg/10 px-5 pb-4 sm:-mx-8 sm:px-8">
          <BastahLogo height={44} />
          <LangSwitch />
        </header>
        <ConnectBody lang={lang} state={state} busy={busy} unsent={unsent} onAnswer={(allow) => void answer(allow)} onRetry={() => void read()} />
      </div>
    </main>
  );
}

/* what it will see, each with the dashboard's own icon for it, in the order of ACCESS_WORDS.sees */
const SEES: DkIconName[] = ["orders", "products", "reports"];

/** Who asks, by the mark of the app at `host`, the address its answer goes to, never by what it calls itself: Claude by
    its icon alone (its name is read out); another of Claude's apps ("Claude Code") by the icon and its name, since that one
    runs on his own computer; ChatGPT and Perplexity by their mark and name. An address of none of them: no mark. Only these
    can ask (server/connect/clients.ts). */
function Who({ app, host }: { app: string; host: string }) {
  const of = aiAppAtHost(host);
  if (!of || (of === "claude" && !SHOW_CLAUDE_ICON)) return <bdi>{app}</bdi>;
  if (of !== "claude")
    return (
      <>
        <span className="grid h-11 w-11 flex-none place-items-center rounded-xl border border-fg/10 bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element -- the company's own mark, as it is */}
          <img src={AI_APPS[of].mark} alt="" width={26} height={26} className="h-[26px] w-[26px]" />
        </span>
        <bdi>{app}</bdi>
      </>
    );
  const alone = app === "Claude";
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- Anthropic's file, shown exactly as it is */}
      <img src={CLAUDE_ICON} alt={alone ? app : ""} width={44} height={44} className="h-11 w-11 flex-none object-contain" />
      {!alone && <bdi>{app}</bdi>}
    </>
  );
}

const plain = "inline-flex min-h-11 flex-1 basis-[130px] items-center justify-center rounded-xl border border-fg/20 px-5 py-2 text-sm font-semibold transition hover:bg-soft aria-disabled:cursor-wait aria-disabled:opacity-60";

/** The request's own shape on a phone while it is read: who asks and for which store, the three things it may see, the box
    of what it never sees, then the buttons. As tall as they are, so the card does not move when they come. */
const AskShape = () => (
  <div aria-hidden="true" className="flex h-[863px] flex-col min-[410px]:h-[813px] ltr:h-[783px] ltr:max-[375px]:h-[842px] md:hidden">
    <div className="flex h-[41px] items-center justify-center gap-3 ltr:max-[375px]:h-[79px]">
      <Skeleton className="h-[41px] w-[41px]" />
      <Skeleton className="h-6 w-[190px] !rounded-md" />
    </div>
    <Skeleton className="mx-auto mt-[15px] h-[42px] w-[110px] shrink-0 !rounded-full ltr:h-[36px]" />
    <Skeleton className="mt-[30px] h-3.5 w-44 shrink-0 !rounded-md" />
    <div className="mt-[10px] divide-y divide-fg/10">
      {SEES.map((k) => (
        <div key={k} className="flex h-[103px] gap-3.5 pt-[17px] min-[410px]:rtl:h-[95px] ltr:h-[90px]">
          <Skeleton className="h-5 w-5 shrink-0 !rounded-md" />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-3.5 w-16 !rounded-md" />
            <Skeleton className="h-3 w-full !rounded-md" />
            <Skeleton className="h-3 w-1/2 !rounded-md" />
          </div>
        </div>
      ))}
    </div>
    <Skeleton className="mt-2 min-h-0 w-full flex-1" />
    <Skeleton className="mt-[18px] h-3 w-3/4 shrink-0 !rounded-md" />
    <Skeleton className="mt-[26px] h-3 w-full shrink-0 !rounded-md" />
    <Skeleton className="mt-3 h-3 w-1/2 shrink-0 !rounded-md" />
    <div className="mt-[26px] flex gap-3">
      <Skeleton className="h-[41px] flex-1" />
      <Skeleton className="h-[41px] flex-1" />
    </div>
  </div>
);

/** What is on the card, in each state */
export function ConnectBody({ lang, state, busy = null, unsent = null, onAnswer, onRetry }: {
  lang: Lang; state: RequestState; busy?: Busy; unsent?: { said: Said } | null; onAnswer: (allow: boolean) => void; onRetry: () => void;
}) {
  const w = words[lang];
  /* signing in takes this page's place: it goes on waiting until then */
  if (state.is === "loading" || state.is === "signin")
    return (
      <div role="status">
        <span className="sr-only">{w.loading}</span>
        <Skeleton className="h-7 w-3/4 max-md:hidden" />
        <Skeleton className="mt-5 h-40 w-full max-md:hidden" />
        <Skeleton className="mt-5 h-11 w-full max-md:hidden" />
        <AskShape />
      </div>
    );
  if (state.is === "failed")
    return (
      <div>
        <p role="alert" className="text-sm leading-relaxed text-muted">{whyRefused(lang, state.said) || w.failed}</p>
        <div className="mt-5 flex">
          <button type="button" onClick={onRetry} className={plain}>{w.retry}</button>
        </div>
      </div>
    );
  if (state.is !== "ready")
    return (
      <div role="alert">
        <h1 className="text-xl font-bold leading-snug">{w.expired}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{w.expiredBody}</p>
      </div>
    );
  const { app, host, store, allowed, from } = state.request;
  const of = aiAppAtHost(host);
  /* the plan's feature is named after all three apps (plans.ts): here, after the one that asks */
  const inApp = of ? `${lang === "ar" ? "بسطة في" : "Bastah in"} ${AI_APPS[of].name}` : undefined;
  return (
    <div>
      <h1 className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 break-words text-center text-[22px] font-bold leading-snug">{w.ask(<Who app={app} host={host} />)}</h1>
      {store && (
        <p className="mx-auto mt-4 flex w-fit max-w-full items-center gap-2 rounded-full border border-fg/15 px-4 py-2 text-sm font-semibold">
          <DkIcon name="store" size={18} />
          <bdi className="min-w-0 truncate">{store}</bdi>
        </p>
      )}
      {allowed ? <Access lang={lang} /> : <PlanLock lang={lang} feature="claudeConnect" name={inApp} plan={from} text={w.lock} className="mt-6" />}
      <div id="connect-goes" className="mt-5 grid gap-3">
        {allowed && onThisComputer(host) && <p className="rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium leading-relaxed text-amber-900">{w.here}</p>}
        <p className="text-[13px] leading-relaxed text-muted">
          {w.goes(<bdi dir="ltr" className="break-all font-semibold text-fg">{host}</bdi>)}. {allowed && w.later}
        </p>
      </div>
      {unsent && <p role="alert" className="mt-4 text-sm font-semibold text-rose-600">{whyRefused(lang, unsent.said) || w.unsent}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => onAnswer(false)} aria-disabled={!!busy || undefined} aria-busy={busy === "cancel"} className={plain}>
          {busy === "cancel" ? w.cancelling : w.cancel}
        </button>
        {allowed && (
          <button type="button" onClick={() => onAnswer(true)} aria-describedby="connect-goes" aria-disabled={!!busy || undefined} aria-busy={busy === "allow"} className="inline-flex min-h-11 flex-1 basis-[130px] items-center justify-center rounded-xl bg-ink px-5 py-2 text-sm font-semibold text-onink transition hover:bg-deep aria-disabled:cursor-wait aria-disabled:opacity-60">
            {busy === "allow" ? w.allowing : w.allow}
          </button>
        )}
      </div>
    </div>
  );
}

/** What it will see, one line for each part of the store, then what it never gets */
function Access({ lang }: { lang: Lang }) {
  const w = ACCESS_WORDS[lang];
  return (
    <section className="mt-7">
      <h2 className="text-sm font-semibold">{words[lang].can}</h2>
      <ul className="mt-2 divide-y divide-fg/10">
        {w.sees.map((line, i) => {
          const cut = line.indexOf(": ");
          return (
            <li key={line} className="flex items-start gap-3.5 py-3.5">
              <DkIcon name={SEES[i]} size={22} className="mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">{line.slice(0, cut)}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{line.slice(cut + 2)}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 rounded-2xl bg-soft px-4 py-3.5">
        <h2 className="text-sm font-semibold">{w.never}</h2>
        <ul className="mt-2 grid gap-1.5">
          {w.hidden.map((line) => (
            <li key={line} className="flex items-start gap-2 text-[13px] leading-relaxed text-fg/80">
              <DkIcon name="close" size={14} className="mt-1" />
              {line}
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-4 text-[13px] font-semibold leading-relaxed">{w.reads}</p>
    </section>
  );
}
