"use client";

import { useEffect, useRef, useState } from "react";
import { AppAccess } from "./AppAccess";
import { MCP_ADDRESS, type AppConnection } from "./claudeConnect";
import { connectionsState, tourConnections, type ConnectionsState } from "./claudeConnections";
import { brandName, type Lang } from "./content";
import { CopyButton } from "./CopyButton";
import { dkBtn } from "./dash/Button";
import { EmptyState } from "./dash/EmptyState";
import { DkIcon } from "./dash/Icon";
import { toast } from "./dash/Toast";
import { DashboardBar } from "./DashboardBar";
import { demoActive } from "./demoSandbox";
import { agoText, dateText } from "./jordanTime";
import { ConfirmBox } from "./LeaveAsk";
import { merchantCall, onServer } from "./merchantApi";
import { usePageTitle } from "./pageTitle";
import { PlanLock } from "./PlanLock";
import { usePublicSettings, useSettingsChecked } from "./platformPublic";
import { FEATURE_NAMES } from "./plans";
import { usePrefs } from "./Prefs";
import { SettingsTop, TwoTone } from "./Settings";
import { Skeleton } from "./Skeleton";
import { bounceIfSuspended } from "./suspended";
import { whyRefused } from "./whyRefused";

/* «بسطة في Claude» / "Bastah in Claude" (owner, 27 Dec 2026; claudeConnect.ts), a settings tab: the address a merchant
   pastes in Claude with its steps, what an AI app can read, and the apps connected to his store, each with Disconnect.
   A plan without it sees the lock in place of the address and the steps, and still the apps connected before. The tab is
   there while Diwan has it on; the page opened by its address says calmly that it isn't available yet.
   In the tour the list is made up (tourConnections) and Disconnect changes only this page; a guest's is empty. */

/* a button of Claude's, by its own English name in both languages */
const Name = ({ children }: { children: string }) => <bdi dir="ltr" lang="en">{children}</bdi>;
/* Claude's page where a connector is added (its help article 11175166) */
const CLAUDE_CONNECTORS = "https://claude.ai/customize/connectors";
function ClaudeLink({ children }: { children: string }) {
  const { lang } = usePrefs();
  return (
    <a href={CLAUDE_CONNECTORS} target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2">
      {children}
      <span className="sr-only"> {copy[lang].newTab}</span>
    </a>
  );
}

const copy = {
  en: {
    connect: "Connect Claude to your store",
    lead: "Then ask Claude about your orders, products and reports in your own words.",
    address: "Bastah's address for Claude",
    copy: "Copy the address",
    steps: [
      <>Open <ClaudeLink>Claude's connectors page</ClaudeLink>.</>,
      <>Press “<Name>Add</Name>”, then “<Name>Add custom connector</Name>”. Paste the address, press “<Name>Continue</Name>”, then “<Name>Add</Name>”.</>,
      <>Press “<Name>Connect</Name>”. Bastah's page opens. Sign in if it asks you.</>,
      <>Press “Allow” on Bastah's page.</>,
    ],
    chat: <>In a chat, turn it on from the “<Name>+</Name>” button, under “<Name>Connectors</Name>”.</>,
    newTab: "(opens in a new tab)",
    note: "Claude's free plan allows one connector of this kind. In a company team on Claude, only an owner can add it.",
    access: "What it can see",
    apps: "Connected AI apps",
    made: (d: string) => `Connected ${d}`,
    used: (d: string) => `Last used: ${d}`,
    unused: "Not used yet",
    off: "Disconnect",
    offing: "Disconnecting…",
    offLabel: (app: string, d: string) => `Disconnect ${app}, connected ${d}`,
    ask: (app: string) => `Disconnect ${app}?`,
    askNote: "It stops reading your store at once. To use it again, connect it again from the app.",
    cancel: "Cancel",
    done: (app: string) => `${app} is disconnected`,
    notDone: "Couldn't disconnect it. Try again.",
    none: "No AI app is connected yet",
    noneHint: "An app you connect shows here, and you can disconnect it at any time.",
    lock: "Ask Claude about your orders, products and reports.",
    lockApps: "The apps connected below can't read your store until your plan has this.",
    loading: "Loading your connected apps…",
    failed: "Couldn't load your connected apps. Check your connection and try again.",
    retry: "Try again",
    soon: "Bastah in Claude isn't available yet",
    soonHint: "You will find it here once it is ready.",
    stopped: "Bastah in Claude is off for now",
    stoppedHint: "Connected apps can't read your store while it is off. You can still disconnect them at any time.",
  },
  ar: {
    connect: "اربط Claude بمتجرك",
    lead: "ثم اسأل Claude عن طلباتك ومنتجاتك وتقاريرك بكلماتك.",
    address: "عنوان بسطة في Claude",
    copy: "نسخ العنوان",
    steps: [
      <>افتح <ClaudeLink>صفحة الموصلات في Claude</ClaudeLink>.</>,
      <>اضغط «<Name>Add</Name>» ثم «<Name>Add custom connector</Name>». الصق العنوان واضغط «<Name>Continue</Name>» ثم «<Name>Add</Name>».</>,
      <>اضغط «<Name>Connect</Name>». تفتح صفحة بسطة. سجّل الدخول إن طُلب منك.</>,
      <>اضغط «السماح» في صفحة بسطة.</>,
    ],
    chat: <>في المحادثة، فعّله من زر «<Name>+</Name>» ضمن «<Name>Connectors</Name>».</>,
    newTab: "(تفتح في تبويب جديد)",
    note: "تسمح الباقة المجانية في Claude بموصل واحد من هذا النوع. وفي فريق شركة على Claude، لا يضيفه إلا مالك الفريق.",
    access: "ما الذي يراه",
    apps: "تطبيقات الذكاء الاصطناعي المتصلة",
    made: (d: string) => `تاريخ الربط: ${d}`,
    used: (d: string) => `آخر استخدام: ${d}`,
    unused: "لم يُستخدم بعد",
    off: "فصل",
    offing: "جارٍ الفصل…",
    offLabel: (app: string, d: string) => `فصل ${app}، تاريخ الربط ${d}`,
    ask: (app: string) => `هل تريد فصل «${app}»؟`,
    askNote: "يتوقف عن قراءة متجرك فورًا. لاستخدامه من جديد، اربطه مرة أخرى من التطبيق.",
    cancel: "إلغاء",
    done: (app: string) => `تم فصل «${app}»`,
    notDone: "تعذّر الفصل. حاول مجددًا.",
    none: "لا توجد تطبيقات متصلة بعد",
    noneHint: "يظهر هنا كل تطبيق تربطه، ويمكنك فصله في أي وقت.",
    lock: "اسأل Claude عن طلباتك ومنتجاتك وتقاريرك.",
    lockApps: "لا تستطيع التطبيقات المتصلة أدناه قراءة متجرك حتى تشمل باقتك هذه الميزة.",
    loading: "جارٍ تحميل التطبيقات المتصلة…",
    failed: "تعذّر تحميل التطبيقات المتصلة. تحقق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
    soon: "بسطة في Claude غير متاحة بعد",
    soonHint: "ستجدها هنا حين تصبح جاهزة.",
    stopped: "بسطة في Claude متوقفة حاليًا",
    stoppedHint: "لا تستطيع التطبيقات المتصلة قراءة متجرك أثناء توقفها، ويمكنك فصلها في أي وقت.",
  },
};

const API = "/api/connections";
/* the settings pages' card (Settings.tsx) */
const card = "rounded-[28px] border border-fg/10 bg-card p-5 sm:p-6 animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]";
const head = "flex items-center gap-3 text-[17px] !font-bold";

export function ClaudeSettings() {
  const { lang } = usePrefs();
  const c = copy[lang];
  const [state, setState] = useState<ConnectionsState>({ is: "loading" });
  /* the tour or a guest: nothing is asked or sent, and Diwan's switch is read from the public settings */
  const [local, setLocal] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const on = usePublicSettings().claude_connect.on;
  const checked = useSettingsChecked();
  const [ask, setAsk] = useState<AppConnection | null>(null);
  const [going, setGoing] = useState<string[]>([]);
  const list = useRef<HTMLHeadingElement>(null);
  /* the reads are counted; an answer to one before `from` is old: a newer one is shown, or a disconnect changed the list */
  const turn = useRef(0);
  const from = useRef(0);

  usePageTitle(`${brandName(lang)} | ${FEATURE_NAMES.claudeConnect[lang]}`);

  useEffect(() => {
    if (!onServer()) {
      setLocal(true);
      setState({ is: "ready", answer: { allowed: true, from: null, apps: demoActive() ? tourConnections() : [] } });
      return;
    }
    let alive = true;
    let waiting = 0;
    const read = async () => {
      const mine = ++turn.current;
      waiting++;
      const r = await merchantCall(API, "GET");
      waiting--;
      if (!alive || mine < from.current) return;
      if (r?.status === 401) void bounceIfSuspended();
      const next = connectionsState(r);
      if (next.is !== "failed") {
        from.current = mine;
        return setState(next);
      }
      /* a failure is said only when nothing is shown and no other answer is on its way */
      if (!waiting) setState((s) => (s.is === "loading" ? next : s));
    };
    setState({ is: "loading" });
    void read();
    /* back from Claude, where he just connected it */
    const back = () => document.visibilityState === "visible" && void read();
    document.addEventListener("visibilitychange", back);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", back);
    };
  }, [attempt]);

  const disconnect = async (a: AppConnection) => {
    if (going.includes(a.id)) return;
    if (!local) {
      setGoing((g) => [...g, a.id]);
      const r = await merchantCall(API, "POST", { disconnect: a.id });
      setGoing((g) => g.filter((id) => id !== a.id));
      if (r?.status !== 200 || r.data.result !== "ok") {
        if (r?.status === 401) void bounceIfSuspended();
        if (connectionsState(r).is === "off") return setState({ is: "off" });
        toast({ key: "claude-off", tone: "bad", title: whyRefused(lang, r) || c.notDone, role: "alert" });
        return;
      }
    }
    from.current = ++turn.current;
    const left = (apps: AppConnection[]) => apps.filter((x) => x.id !== a.id);
    setState((s) => (s.is === "ready" ? { is: "ready", answer: { ...s.answer, apps: left(s.answer.apps) } } : s.is === "off" && s.apps ? { is: "off", apps: left(s.apps) } : s));
    toast({ key: "claude-off", title: c.done(a.app) });
    /* its button is gone: the focus goes to the list's name, unless he moved on meanwhile */
    requestAnimationFrame(() => (!document.activeElement || document.activeElement === document.body) && list.current?.focus());
  };

  const shown: ConnectionsState = !local ? state : !on ? { is: checked ? "off" : "loading" } : state;

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="settings" subtabs={[FEATURE_NAMES.claudeConnect[lang]]} activeSub={0} />
      {/* as wide as the other settings pages, so the head and tabs stay put when he switches tab */}
      <main data-lang-fade className="mx-auto max-w-[860px] px-5 py-8 md:px-10">
        <SettingsTop page="claude" />
        <ClaudeBody lang={lang} state={shown} going={going} listRef={list} onDisconnect={setAsk} onRetry={() => setAttempt((n) => n + 1)} />
      </main>
      {ask && (
        <ConfirmBox
          text={c.ask(ask.app)}
          note={c.askNote}
          yes={c.off}
          cancel={c.cancel}
          danger
          onAnswer={(yes) => {
            setAsk(null);
            if (yes) void disconnect(ask);
          }}
        />
      )}
    </div>
  );
}

/** What is under the tabs, in each state */
export function ClaudeBody({ lang, state, going = [], listRef, onDisconnect, onRetry }: {
  lang: Lang; state: ConnectionsState; going?: string[]; listRef?: React.Ref<HTMLHeadingElement>; onDisconnect: (a: AppConnection) => void; onRetry: () => void;
}) {
  const c = copy[lang];
  if (state.is === "off" && state.apps?.length)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
        <EmptyState icon="chat" title={c.stopped} hint={c.stoppedHint} />
        <Apps lang={lang} apps={state.apps} going={going} listRef={listRef} onDisconnect={onDisconnect} />
      </div>
    );
  if (state.is === "off") return <EmptyState icon="chat" title={c.soon} hint={c.soonHint} />;
  if (state.is === "failed")
    return (
      <section role="alert" className={`${card} flex flex-wrap items-center justify-between gap-3 text-sm`}>
        <span className="min-w-0 text-muted">{whyRefused(lang, state.said) || c.failed}</span>
        <button type="button" onClick={onRetry} className="min-h-11 rounded-xl px-4 py-2 font-semibold text-primary ring-1 ring-primary/30 hover:bg-primary/5">
          {c.retry}
        </button>
      </section>
    );
  if (state.is === "loading")
    return (
      <div role="status" className="grid gap-[18px]">
        <span className="sr-only">{c.loading}</span>
        <div className={card}>
          <Skeleton className="h-5 w-48 max-w-full" />
          <Skeleton className="mt-5 h-[62px] w-full" />
          <Skeleton className="mt-5 h-24 w-full" />
        </div>
        <div className={card}>
          <Skeleton className="h-5 w-40 max-w-full" />
          <Skeleton className="mt-5 h-32 w-full" />
        </div>
      </div>
    );
  const { allowed, from, apps } = state.answer;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
      {allowed ? <Connect lang={lang} /> : <PlanLock lang={lang} feature="claudeConnect" plan={from} text={apps.length ? `${c.lock} ${c.lockApps}` : c.lock} />}
      <section className={`${card} [animation-delay:60ms]`}>
        <h2 className={`${head} mb-4`}>
          <TwoTone name="shield" />
          {c.access}
        </h2>
        <AppAccess lang={lang} />
      </section>
      {/* a plan without it and nothing connected: no list to show */}
      {(allowed || apps.length > 0) && <Apps lang={lang} apps={apps} going={going} listRef={listRef} onDisconnect={onDisconnect} />}
    </div>
  );
}

function Connect({ lang }: { lang: Lang }) {
  const c = copy[lang];
  return (
    <section className={card}>
      <h2 className={head}>
        <DkIcon name="link" size={22} />
        {c.connect}
      </h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.lead}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[14px] bg-soft px-3.5 py-3">
        <div className="min-w-0 flex-1 basis-[200px]">
          <p className="text-[12px] font-semibold text-muted">{c.address}</p>
          <p dir="ltr" className="mt-0.5 break-all font-mono text-[13.5px] font-semibold rtl:text-right">{MCP_ADDRESS}</p>
        </div>
        <CopyButton value={MCP_ADDRESS} label={c.copy} />
      </div>
      <ol className="mt-5 grid gap-3">
        {c.steps.map((step, i) => (
          <li key={i} className="flex items-start gap-3 text-sm leading-relaxed">
            <span aria-hidden className="grid h-6 w-6 flex-none place-items-center rounded-full bg-dk-tint text-[12px] font-bold text-dk-brand-ink">{i + 1}</span>
            <span className="min-w-0">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm leading-relaxed text-muted">{c.chat}</p>
      <p className="mt-5 flex items-start gap-2.5 rounded-[14px] bg-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
        <span className="mt-0.5">
          <TwoTone name="info" size={20} />
        </span>
        {c.note}
      </p>
    </section>
  );
}

function Apps({ lang, apps, going, listRef, onDisconnect }: { lang: Lang; apps: AppConnection[]; going: string[]; listRef?: React.Ref<HTMLHeadingElement>; onDisconnect: (a: AppConnection) => void }) {
  const c = copy[lang];
  return (
    <section aria-labelledby="claude-apps" className={`${card} [animation-delay:120ms]`}>
      <h2 id="claude-apps" ref={listRef} tabIndex={-1} className={`${head} mb-4 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
        <DkIcon name="chat" size={22} />
        {c.apps}
      </h2>
      {apps.length === 0 ? (
        <EmptyState compact icon="chat" title={c.none} hint={c.noneHint} />
      ) : (
        <ul className="divide-y divide-fg/10">
          {apps.map((a) => {
            const made = dateText(a.madeAt, lang, "dayShort");
            const busy = going.includes(a.id);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-[170px]">
                  <p className="break-words text-sm font-semibold"><bdi>{a.app}</bdi></p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12.5px] leading-relaxed text-muted">
                    <span>{c.made(made)}</span>
                    <span>{a.usedAt ? c.used(agoText(Date.parse(a.usedAt), lang)) : c.unused}</span>
                  </p>
                </div>
                {/* never `disabled` while it goes: the keyboard would lose its place */}
                <button type="button" onClick={() => !busy && onDisconnect(a)} aria-disabled={busy || undefined} aria-label={busy ? undefined : c.offLabel(a.app, made)} className={dkBtn("bad", "sm", "min-h-11 aria-disabled:cursor-wait aria-disabled:opacity-60 sm:min-h-9")}>
                  {busy ? c.offing : c.off}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
