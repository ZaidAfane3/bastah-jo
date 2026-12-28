"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signedOutHere } from "./accounts";
import { AppAccess } from "./AppAccess";
import { BastahLogo } from "./BastahLogo";
import { answerState, onThisComputer, requestState, type RequestState } from "./claudeConnections";
import { brandName, type Lang } from "./content";
import { DkIcon } from "./dash/Icon";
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
   It is a page of its own, beside the dashboard's one tab (oneTab.ts), since Settings is often still open. */

const words = {
  en: {
    title: "Connect an AI app",
    ask: (app: React.ReactNode, store: React.ReactNode) => (store ? <>{app} wants to read your store “{store}”</> : <>{app} wants to read your store</>),
    goes: (host: React.ReactNode) => <>Access goes to {host}</>,
    here: "This is a program on this computer. Allow only if you just started connecting from Claude Code.",
    allow: "Allow",
    allowing: "Allowing…",
    cancel: "Cancel",
    cancelling: "Cancelling…",
    later: "You can disconnect it at any time in Settings, under “Bastah in Claude”.",
    lock: "Your plan doesn't have this yet, so the app can't be connected now.",
    loading: "Opening the request…",
    expired: "This request is no longer valid",
    expiredBody: "If you already pressed Allow, the app is connected: you will find it in Settings. If not, go back to the AI app and start connecting again.",
    off: "Connecting AI apps isn't available yet",
    offBody: "Nothing was connected. You can close this page.",
    failed: "Couldn't open the request. Try again.",
    unsent: "Couldn't send your answer. Try again.",
    retry: "Try again",
  },
  ar: {
    title: "ربط تطبيق ذكاء اصطناعي",
    ask: (app: React.ReactNode, store: React.ReactNode) => (store ? <>يطلب {app} قراءة متجرك «{store}»</> : <>يطلب {app} قراءة متجرك</>),
    goes: (host: React.ReactNode) => <>يذهب إذن القراءة إلى {host}</>,
    here: "هذا برنامج على هذا الكمبيوتر. اسمح له فقط إذا بدأت الربط للتو من Claude Code.",
    allow: "السماح",
    allowing: "جارٍ السماح…",
    cancel: "إلغاء",
    cancelling: "جارٍ الإلغاء…",
    later: "يمكنك فصله في أي وقت من الإعدادات، في «بسطة في Claude».",
    lock: "باقتك لا تشمل هذه الميزة بعد، لذلك لا يمكن ربط التطبيق الآن.",
    loading: "جارٍ فتح الطلب…",
    expired: "لم يعد هذا الطلب صالحًا",
    expiredBody: "إذا ضغطت «السماح» من قبل فالتطبيق مرتبط، وستجده في الإعدادات. وإلا فارجع إلى تطبيق الذكاء الاصطناعي وابدأ الربط من جديد.",
    off: "ربط تطبيقات الذكاء الاصطناعي غير متاح بعد",
    offBody: "لم يُربط أي شيء. يمكنك إغلاق هذه الصفحة.",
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
    if (q.get("error") === "off") return setState({ is: "off" });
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
      <div data-lang-fade className="w-full max-w-[640px] rounded-3xl bg-card p-5 shadow-sm ring-1 ring-fg/10 sm:p-7">
        <header className="mb-6 flex items-center justify-between gap-3">
          <BastahLogo height={56} />
          <LangSwitch />
        </header>
        <ConnectBody lang={lang} state={state} busy={busy} unsent={unsent} onAnswer={(allow) => void answer(allow)} onRetry={() => void read()} />
      </div>
    </main>
  );
}

const plain = "inline-flex min-h-11 flex-1 basis-[130px] items-center justify-center rounded-xl border border-fg/20 px-5 py-2 text-sm font-semibold transition hover:bg-soft aria-disabled:cursor-wait aria-disabled:opacity-60";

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
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="mt-5 h-40 w-full" />
        <Skeleton className="mt-5 h-11 w-full" />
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
        <h1 className="text-xl font-bold leading-snug">{state.is === "off" ? w.off : w.expired}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{state.is === "off" ? w.offBody : w.expiredBody}</p>
      </div>
    );
  const { app, host, store, allowed, from } = state.request;
  return (
    <div>
      <div className="flex items-start gap-3">
        <DkIcon name="chat" size={28} className="mt-0.5" />
        <h1 className="min-w-0 break-words text-xl font-bold leading-snug">{w.ask(<bdi>{app}</bdi>, store && <bdi>{store}</bdi>)}</h1>
      </div>
      <div id="connect-goes" className="mt-3 grid gap-3">
        <p className="text-sm leading-relaxed text-muted">{w.goes(<bdi dir="ltr" className="break-all font-semibold text-fg">{host}</bdi>)}</p>
        {allowed && onThisComputer(host) && <p className="rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium leading-relaxed text-amber-900">{w.here}</p>}
      </div>
      {allowed ? <AppAccess lang={lang} className="mt-5" /> : <PlanLock lang={lang} feature="claudeConnect" plan={from} text={w.lock} className="mt-5" />}
      {unsent && <p role="alert" className="mt-4 text-sm font-semibold text-rose-600">{whyRefused(lang, unsent.said) || w.unsent}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {allowed && (
          <button type="button" onClick={() => onAnswer(true)} aria-describedby="connect-goes" aria-disabled={!!busy || undefined} aria-busy={busy === "allow"} className="inline-flex min-h-11 flex-1 basis-[130px] items-center justify-center rounded-xl bg-ink px-5 py-2 text-sm font-semibold text-onink transition hover:bg-deep aria-disabled:cursor-wait aria-disabled:opacity-60">
            {busy === "allow" ? w.allowing : w.allow}
          </button>
        )}
        <button type="button" onClick={() => onAnswer(false)} aria-disabled={!!busy || undefined} aria-busy={busy === "cancel"} className={plain}>
          {busy === "cancel" ? w.cancelling : w.cancel}
        </button>
      </div>
      {allowed && <p className="mt-4 text-[13px] leading-relaxed text-muted">{w.later}</p>}
    </div>
  );
}
