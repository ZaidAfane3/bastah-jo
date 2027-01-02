"use client";

import Link from "next/link";
import { AI_APP_IDS, AI_APPS, type AiAppId } from "./aiApps";
import { AppAccess } from "./AppAccess";
import { aiOf, APPS, appPath, type AppId, type StoreApp } from "./appsList";
import { SHOW_CLAUDE_ICON } from "./claudeConnect";
import type { ConnectionsState } from "./claudeConnections";
import { AiAppBody, aiAt } from "./ClaudeSettings";
import { brandName, type Lang } from "./content";
import { dkBtn, TextLink } from "./dash/Button";
import { DkIcon } from "./dash/Icon";
import { PageHead } from "./dash/PageHead";
import { DashboardBar } from "./DashboardBar";
import { analyticsWorks, GoogleAnalyticsForm, useGoogleAnalytics, type AnalyticsState } from "./GoogleAnalyticsForm";
import { agoText } from "./jordanTime";
import { MetaPixelForm, usePixelSettings, type PixelState } from "./MetaPixelForm";
import { usePageTitle } from "./pageTitle";
import { planLockWords } from "./PlanLock";
import { payPlanHref } from "./planPay";
import type { PlanId } from "./plans";
import { usePrefs } from "./Prefs";
import { Skeleton } from "./Skeleton";
import { connectionWords, onlyOf, useConnections } from "./useConnections";
import { whyRefused } from "./whyRefused";
import { thumbArea } from "./touchArea";

/* «ربط التطبيقات» / "Connect Apps" (owner, 29 Dec 2026): a card for each app (appsList.ts), and a page for each one
   (/apps/<id>) with what it does and, on the same page, where he connects it (the AI apps: ClaudeSettings.tsx, Google Analytics:
   GoogleAnalyticsForm.tsx, Meta Pixel: MetaPixelForm.tsx). This is the only place they are connected (owner, 30 Dec 2026). */

const words = {
  en: {
    page: "Connect Apps", title: "Your store's ", accent: "apps", note: "Connect the apps you use to your store.",
    ready: "Ready to connect", on: "Connected", off: "Turned off", rest: "Paused for now", back: "All apps", connect: "Connect", manage: "Manage connections", paused: "It can't read your store until your plan has this feature.", about: "Overview", gets: "What you get",
    access: "What it can see", help: "Need help?", helpLine: "Bastah's team answers your questions about any app.", ask: "Contact support", others: "Other apps",
  },
  ar: {
    page: "ربط التطبيقات", title: "تطبيقات ", accent: "متجرك", note: "اربط متجرك بالتطبيقات التي تستخدمها.",
    ready: "جاهز للربط", on: "متصل", off: "غير مفعّل", rest: "متوقف مؤقتًا", back: "كل التطبيقات", connect: "ربط", manage: "إدارة الاتصالات", paused: "لا يستطيع قراءة متجرك حتى تشمل باقتك هذه الميزة.", about: "نبذة", gets: "ما الذي تحصل عليه",
    access: "ما الذي يراه", help: "تحتاج مساعدة؟", helpLine: "يجيب فريق بسطة عن أسئلتك حول أي تطبيق.", ask: "تواصل مع الدعم", others: "تطبيقات أخرى",
  },
};

/* the apps' own logos, in their own colours */
const analyticsLogo = (
  <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" aria-hidden="true">
    <rect x="16" y="2" width="6" height="20" rx="3" fill="#F9AB00" />
    <rect x="9" y="9" width="6" height="13" rx="3" fill="#E37400" />
    <circle cx="5" cy="19" r="3" fill="#E37400" />
  </svg>
);
const metaLogo = (
  <svg viewBox="0 0 24 24" className="h-[54%] w-[54%]" fill="#0081FB" aria-hidden="true">
    <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" />
  </svg>
);
/* eslint-disable-next-line @next/next/no-img-element -- a small fixed logo, the company's own drawing as it is */
const aiLogo = (id: AiAppId) => <img src={AI_APPS[id].mark} alt="" className="h-[54%] w-[54%]" />;
const LOGOS: Record<AppId, React.ReactNode> = {
  claude: SHOW_CLAUDE_ICON ? aiLogo("claude") : <DkIcon name="chat" size={28} />,
  chatgpt: aiLogo("chatgpt"),
  perplexity: aiLogo("perplexity"),
  "meta-pixel": metaLogo,
  "google-analytics": analyticsLogo,
};

const rise = "animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]";
const box = `rounded-[28px] border border-fg/10 bg-card p-5 sm:p-6 ${rise}`;
const main = "mx-auto max-w-[1280px] px-5 pb-[60px] pt-[26px] md:px-7";

const Logo = ({ id, size }: { id: AppId; size: string }) => <span className={`grid flex-none place-items-center rounded-2xl border border-fg/10 bg-white ${size}`}>{LOGOS[id]}</span>;

/** Where an app stands: `null` while it isn't known (being read, or not read); `off`: he turned it off himself; `rest`:
    paused for every store. `from`: the plan that has it, for `plan`. */
type Stands = { is: "ready" | "on" | "plan" | "off" | "rest" | null; from: PlanId | null };
type AllStand = Record<AppId, Stands>;
/* an AI app stands by its own connections alone */
const aiStands = (all: ConnectionsState, ai: AiAppId): Stands => {
  const s = onlyOf(all, ai);
  return s.is !== "ready" ? { is: null, from: null } : { is: s.answer.apps.length ? "on" : s.answer.allowed ? "ready" : "plan", from: s.answer.from };
};
const analyticsStands = (s: AnalyticsState): Stands =>
  s.is !== "ready" ? { is: null, from: null } : { is: !s.allowed ? "plan" : !s.offered ? "rest" : analyticsWorks(s) ? "on" : s.id ? "off" : "ready", from: s.from };
/** Each app by its own answer */
const pixelStands = (s: PixelState): Stands =>
  s.is !== "ready" ? { is: null, from: null } : { is: !s.allowed ? "plan" : !s.live ? "rest" : !s.id ? "ready" : s.on ? "on" : "off", from: s.from };
const standsOf = (connections: ConnectionsState, analytics: AnalyticsState, pixel: PixelState): AllStand => ({
  ...(Object.fromEntries(AI_APP_IDS.map((ai) => [ai, aiStands(connections, ai)])) as Record<AiAppId, Stands>),
  "google-analytics": analyticsStands(analytics),
  "meta-pixel": pixelStands(pixel),
});
/** The same in words: a plan without it names the plan that has it */
const sayStands = (s: Stands, lang: Lang) => (s.is === "plan" ? planLockWords[lang].chip(s.from) : s.is && words[lang][s.is]);

/* connected is the green box a merchant's list says "Active" with (Reminders.tsx, InfoPages.tsx), for every app (owner, 29 Dec 2026) */
const onBox = "inline-block rounded-[7px] bg-success-fill px-[9px] py-0.5 text-xs font-semibold leading-[18px] text-fg";

/* the owner's picture of a card (29 Dec 2026): the logo, the name, a short line under it, a thin line, then what it does.
   His had stars and a price there: whether it can be connected stands in their place, as Bastah has no ratings of apps. */
function Cards({ apps, lang, all }: { apps: StoreApp[]; lang: Lang; all: AllStand }) {
  const said = (a: StoreApp) => {
    const s = all[a.id];
    /* not known: the line stays empty, at its height */
    return !s.is ? "\u00a0" : s.is === "on" ? <span className={onBox}>{sayStands(s, lang)}</span> : sayStands(s, lang);
  };
  return (
    <ul className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
      {apps.map((a, i) => (
        <li key={a.id} style={{ animationDelay: `${i * 60}ms` }} className={rise}>
          <Link href={appPath(a.id)} className="block h-full rounded-[28px] border border-fg/10 bg-card p-5 transition-colors hover:border-primary/40 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-x-3.5 max-sm:[&>:first-child]:row-span-2 sm:p-6">
            <Logo id={a.id} size="h-14 w-14" />
            <span className="mt-4 block text-[17px] font-bold max-sm:mt-0 max-sm:self-end">
              <bdi>{a.name[lang]}</bdi>
            </span>
            <span className="mt-2 flex h-[22px] items-center text-sm max-sm:mt-0.5">{said(a)}</span>
            <span className="mt-3.5 block border-t border-fg/10 pt-3.5 text-sm max-sm:col-span-2 leading-relaxed text-fg/80">{a.line[lang]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Apps() {
  const { lang } = usePrefs();
  const w = words[lang];
  const { state } = useConnections(lang);
  const analytics = useGoogleAnalytics();
  const pixel = usePixelSettings();
  usePageTitle(`${brandName(lang)} | ${w.page}`);
  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="apps" subtabs={[w.page]} activeSub={0} />
      <main data-lang-fade className={main}>
        <PageHead icon="grid" eyebrow={w.page} title={w.title} accent={w.accent} note={w.note} />
        <Cards apps={APPS} lang={lang} all={standsOf(state, analytics.state, pixel.state)} />
      </main>
    </div>
  );
}

/** One app's page: its name, what it does and its button beside a picture, then what he gets, help, and the other apps */
export function AppPage({ app }: { app: StoreApp }) {
  const { lang } = usePrefs();
  const w = words[lang];
  const { id } = app;
  const ai = aiOf(id);
  const { state: connections, going, home, askOff, retry, box: question } = useConnections(lang);
  const analytics = useGoogleAnalytics();
  const pixel = usePixelSettings();
  const all = standsOf(connections, analytics.state, pixel.state);
  const stands = all[id];
  /* the connections are the AI apps', each page with its own: another app's shows none of them */
  const state = ai && onlyOf(connections, ai);
  const made = state?.is === "ready" ? state.answer.apps : [];
  /* of several, the newest use; 0: none was used */
  const lastUsed = Math.max(0, ...made.map((a) => (a.usedAt ? Date.parse(a.usedAt) : 0)));
  const busy = made.length === 1 && going.includes(made[0].id);
  usePageTitle(`${brandName(lang)} | ${app.name[lang]}`);
  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="apps" subtabs={[w.page]} activeSub={0} />
      <main data-lang-fade className={main}>
        <Link href="/apps" className={`inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-fg ${thumbArea}`}>
          <span aria-hidden className="rtl:-scale-x-100">←</span>
          {w.back}
        </Link>

        <section className={`mt-4 grid items-center gap-7 min-[900px]:grid-cols-2 ${box}`}>
          <div>
            <div className="flex items-center gap-4">
              <Logo id={id} size="h-16 w-16" />
              <h1 ref={home} tabIndex={-1} className="rounded-md text-[28px] font-bold leading-tight outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <bdi>{app.name[lang]}</bdi>
              </h1>
            </div>
            <div className="mt-4 flex h-6">
              {stands.is && <span className={stands.is === "on" ? onBox : `rounded-full px-3 py-1 text-xs font-semibold leading-4 ${["off", "rest"].includes(stands.is) ? "bg-silver text-fg/70" : "bg-lavender/25 text-primary"}`}>{sayStands(stands, lang)}</span>}
            </div>
            {/* so one he removed inside Claude is easy to notice: an app may not tell Bastah it was removed */}
            {made.length > 0 && <p className="mt-2 text-[13px] text-muted">{lastUsed ? connectionWords[lang].used(agoText(lastUsed, lang)) : connectionWords[lang].unused}</p>}
            <p className="mt-3 max-w-[460px] leading-relaxed text-muted">{app.line[lang]}</p>
            {made.length > 0 && state?.is === "ready" && !state.answer.allowed && <p className="mt-2 max-w-[460px] text-sm font-semibold leading-relaxed">{w.paused}</p>}
            {state?.is === "loading" && <Skeleton className="mt-5 h-[38px] w-40 !rounded-full max-md:h-[44px] max-md:w-[160px]" />}
            {state?.is === "failed" && (
              <div role="alert" className="mt-4 max-w-[460px]">
                <p className="text-sm font-semibold leading-relaxed">{whyRefused(lang, state.said) || connectionWords[lang].failed}</p>
                {/* the button goes while it is read again: the focus waits on the app's name */}
                <button
                  type="button"
                  onClick={() => {
                    home.current?.focus();
                    retry();
                  }}
                  className={dkBtn("ink", "md", "mt-4 min-w-[160px] justify-center")}
                >
                  {connectionWords[lang].retry}
                </button>
              </div>
            )}
            {ai && state?.is === "ready" && (
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {/* connected before, and his plan no longer has it: the way back to it stays beside Disconnect */}
                {made.length > 0 && !state.answer.allowed && (
                  <Link href={payPlanHref(state.answer.from)} className={dkBtn("ink", "md", "min-w-[160px] justify-center")}>
                    {planLockWords[lang].upgrade}
                  </Link>
                )}
                {/* one connection is ended here; several are listed, each with its own Disconnect, further down */}
                {made.length === 1 && (
                  <button type="button" onClick={() => !busy && askOff(made[0])} aria-disabled={busy || undefined} className={dkBtn("bad", "md", "min-w-[160px] justify-center aria-disabled:cursor-wait aria-disabled:opacity-60")}>
                    {connectionWords[lang][busy ? "offing" : "off"]}
                  </button>
                )}
                {made.length !== 1 && (
                  <Link href={stands.is === "plan" ? payPlanHref(state.answer.from) : made.length ? aiAt(ai).apps : aiAt(ai).connect} className={dkBtn(made.length && !state.answer.allowed ? "ghost" : "ink", "md", "min-w-[160px] justify-center")}>
                    {made.length ? w.manage : stands.is === "plan" ? planLockWords[lang].upgrade : w.connect}
                  </Link>
                )}
              </div>
            )}
          </div>
          {/* the app joined to Bastah */}
          <div aria-hidden="true" className="dark-pattern relative flex h-[200px] max-sm:h-[140px] items-center justify-center overflow-hidden rounded-[20px] bg-dk-ink min-[900px]:h-[260px]">
            <Logo id={id} size="h-20 w-20" />
            <span className="w-16 border-t-2 border-dashed border-lavender sm:w-24" />
            {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed logo */}
            <img src="/brand/bastah-app-icon-lavender.svg" alt="" className="h-20 w-20 rounded-2xl" />
          </div>
        </section>

        {/* set up here, on its own page */}
        {ai && state && <AiAppBody ai={ai} lang={lang} state={state} going={going} onDisconnect={askOff} />}
        {id === "google-analytics" && (
          <div className="mt-[18px]">
            <GoogleAnalyticsForm lang={lang} state={analytics.state} onRetry={analytics.retry} onSaved={analytics.onSaved} />
          </div>
        )}
        {id === "meta-pixel" && (
          <div className="mt-[18px]">
            <MetaPixelForm lang={lang} state={pixel.state} onRetry={pixel.retry} onSaved={pixel.keep} />
          </div>
        )}

        <div className="mt-[18px] grid items-start gap-[18px] min-[900px]:grid-cols-[minmax(0,1fr)_300px]">
          <section className={box}>
            <h2 className="text-[17px] !font-bold">{w.about}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{app.about[lang]}</p>
            <h2 className="mt-6 text-[17px] !font-bold">{w.gets}</h2>
            <ul className="mt-3 grid gap-2.5">
              {app.gets[lang].map((x) => (
                <li key={x} className="flex items-start gap-2 text-sm leading-relaxed">
                  <DkIcon name="check" size={16} className="mt-1" />
                  {x}
                </li>
              ))}
            </ul>
            {ai && (
              <>
                <h2 className="mt-6 text-[17px] !font-bold">{w.access}</h2>
                <AppAccess lang={lang} className="mt-3" />
              </>
            )}
          </section>
          <aside className={box}>
            <h2 className="flex items-center gap-2.5 text-[15px] !font-bold">
              <DkIcon name="headset" size={20} />
              {w.help}
            </h2>
            <p className="mb-3 mt-2 text-sm leading-relaxed text-muted">{w.helpLine}</p>
            <TextLink href="/support">{w.ask}</TextLink>
          </aside>
        </div>

        <h2 className="mb-4 mt-9 text-xl !font-bold">{w.others}</h2>
        <Cards apps={APPS.filter((a) => a.id !== id)} lang={lang} all={all} />
      </main>
      {question}
    </div>
  );
}
