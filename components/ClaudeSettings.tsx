"use client";

import { useState } from "react";
import { AI_APP_SETUP, AI_APPS, type AiAppId } from "./aiApps";
import { MCP_ADDRESS, type AppConnection } from "./claudeConnect";
import type { ConnectionsState } from "./claudeConnections";
import type { Lang } from "./content";
import { CopyButton } from "./CopyButton";
import { dkBtn } from "./dash/Button";
import { DkIcon } from "./dash/Icon";
import { agoText, dateText } from "./jordanTime";
import { usePrefs } from "./Prefs";
import { TwoTone } from "./Settings";
import { SetupShape } from "./DashSkeleton";
import { Skeleton } from "./Skeleton";
import { connectionWords } from "./useConnections";

/* «بسطة في Claude» / "Bastah in Claude" (owner, 27 Dec 2026; claudeConnect.ts), on Claude's page of Connect Apps (Apps.tsx,
   /apps/claude) and nowhere else (owner, 30 Dec 2026), and the same for ChatGPT and Perplexity on theirs (1 Jan 2027): the
   address a merchant pastes in the app with its steps, and that app's connections to his store, each with Disconnect. In the
   tour the list is made up (tourConnections) and Disconnect changes only this page. */

/* a name or a button of an AI app, in its own English in both languages */
const Name = ({ children }: { children: string }) => <bdi dir="ltr" lang="en">{children}</bdi>;
/* the page of the app's site where Bastah is added */
function PageLink({ href, children }: { href: string; children: React.ReactNode }) {
  const { lang } = usePrefs();
  return (
    <a href={href} target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2">
      {children}
      <span className="sr-only"> {copy[lang].newTab}</span>
    </a>
  );
}
/* (its help article 11175166) */
const ClaudeLink = ({ children }: { children: string }) => <PageLink href="https://claude.ai/customize/connectors">{children}</PageLink>;

/** A sentence of AI_APP_SETUP (aiApps.ts): the English names in an Arabic one kept apart, and "Plugins", the page both apps
    add Bastah on, a link to it */
function Sentence({ text, lang, open }: { text: string; lang: Lang; open?: string }) {
  const parts = text.split(lang === "ar" ? /([A-Za-z]+(?: [A-Za-z]+)*)/ : /\b(Plugins)\b/);
  return (
    <>
      {parts.map((x, i) => {
        if (i % 2 === 0) return x;
        const name = <Name key={i}>{x}</Name>;
        return open && x === "Plugins" ? <PageLink key={i} href={open}>{name}</PageLink> : name;
      })}
    </>
  );
}

const copy = {
  en: {
    ...connectionWords.en,
    connect: (app: React.ReactNode) => <>Connect {app} to your store</>,
    lead: (app: React.ReactNode) => <>Then ask {app} about your orders, products and reports in your own words.</>,
    address: (app: React.ReactNode) => <>Bastah&apos;s address for {app}</>,
    copy: "Copy the address",
    newTab: "(opens in a new tab)",
    made: (d: string) => `Connected ${d}`,
    offLabel: (app: string, d: string) => `Disconnect ${app}, connected ${d}`,
    loading: "Loading your connected apps…",
  },
  ar: {
    ...connectionWords.ar,
    connect: (app: React.ReactNode) => <>اربط {app} بمتجرك</>,
    lead: (app: React.ReactNode) => <>ثم اسأل {app} عن طلباتك ومنتجاتك وتقاريرك بكلماتك.</>,
    address: (app: React.ReactNode) => <>عنوان بسطة في {app}</>,
    copy: "نسخ العنوان",
    newTab: "(تفتح في تبويب جديد)",
    made: (d: string) => `تاريخ الربط: ${d}`,
    offLabel: (app: string, d: string) => `فصل ${app}، تاريخ الربط ${d}`,
    loading: "جارٍ تحميل التطبيقات المتصلة…",
  },
};

/** What is said of one app alone: its steps, a line after them, who can add it, and the title over several connections */
type Setup = { steps: React.ReactNode[]; chat?: React.ReactNode; note: React.ReactNode; apps: React.ReactNode };
const CLAUDE: Record<Lang, Setup> = {
  en: {
    steps: [
      <>Open <ClaudeLink>Claude&apos;s connectors page</ClaudeLink>.</>,
      <>Press “<Name>Add</Name>”, then “<Name>Add custom connector</Name>”. Paste the address, press “<Name>Continue</Name>”, then “<Name>Add</Name>”.</>,
      <>Press “<Name>Connect</Name>”. Bastah&apos;s page opens. Sign in if it asks you.</>,
      <>Press “Allow” on Bastah&apos;s page.</>,
    ],
    chat: <>In a chat, turn it on from the “<Name>+</Name>” button, under “<Name>Connectors</Name>”.</>,
    note: "Claude's free plan allows one connector of this kind. In a company team on Claude, only an owner can add it.",
    apps: "Claude connections",
  },
  ar: {
    steps: [
      <>افتح <ClaudeLink>صفحة الموصلات في Claude</ClaudeLink>.</>,
      <>اضغط «<Name>Add</Name>» ثم «<Name>Add custom connector</Name>». الصق العنوان واضغط «<Name>Continue</Name>» ثم «<Name>Add</Name>».</>,
      <>اضغط «<Name>Connect</Name>». تفتح صفحة بسطة. سجّل الدخول إن طُلب منك.</>,
      <>اضغط «السماح» في صفحة بسطة.</>,
    ],
    chat: <>في المحادثة، فعّله من زر «<Name>+</Name>» ضمن «<Name>Connectors</Name>».</>,
    note: "تسمح الباقة المجانية في Claude بموصل واحد من هذا النوع. وفي فريق شركة على Claude، لا يضيفه إلا مالك الفريق.",
    apps: "اتصالات Claude",
  },
};
function setupOf(ai: AiAppId, lang: Lang): Setup {
  if (ai === "claude") return CLAUDE[lang];
  const { open, plans, steps } = AI_APP_SETUP[ai];
  const app = <Name>{AI_APPS[ai].name}</Name>;
  return {
    steps: steps[lang].map((x) => <Sentence key={x} text={x} lang={lang} open={open} />),
    note: <Sentence text={plans[lang]} lang={lang} />,
    apps: lang === "ar" ? <>اتصالات {app}</> : <>{app} connections</>,
  };
}

/* the settings pages' card (Settings.tsx) */
export const card = "rounded-[28px] border border-fg/10 bg-card p-5 sm:p-6 animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]";
export const head = "flex items-center gap-3 text-[17px] !font-bold";

/** Where the top of an app's page sends him: the steps, or its connections */
export const aiAt = (ai: AiAppId) => ({ connect: `#connect-${ai}`, apps: `#${ai}-apps` });

/** An AI app's own part of its page: the address and the steps while his plan has it, and its connections when there are
    several (one is ended by the button at the top). A list he saw stays while an app is left in it, so ending one of two
    never looks like both went. `state`: with this app's connections alone (onlyOf). Not read, or in no plan of his: the top of the page says so. */
export function AiAppBody({ ai, lang, state, going = [], onDisconnect }: { ai: AiAppId; lang: Lang; state: ConnectionsState; going?: string[]; onDisconnect: (a: AppConnection) => void }) {
  const count = state.is === "ready" ? state.answer.apps.length : 0;
  const [listed, setListed] = useState(count > 1);
  if (count > 1 && !listed) setListed(true);
  if (state.is === "failed") return null;
  if (state.is === "loading")
    return (
      <div role="status" className={`${card} mt-[18px]`}>
        <span className="sr-only">{copy[lang].loading}</span>
        <Skeleton className="h-5 w-48 max-w-full max-md:hidden" />
        <Skeleton className="mt-5 h-[62px] w-full max-md:hidden" />
        <Skeleton className="mt-5 h-24 w-full max-md:hidden" />
        <div className="md:hidden">
          <SetupShape ai={ai} />
        </div>
      </div>
    );
  const { allowed, apps } = state.answer;
  const list = listed && count > 0;
  if (!allowed && !list) return null;
  return (
    <div className="mt-[18px] grid grid-cols-[minmax(0,1fr)] gap-[18px]">
      {list && <Apps ai={ai} lang={lang} apps={apps} going={going} onDisconnect={onDisconnect} />}
      {allowed && <Connect ai={ai} lang={lang} />}
    </div>
  );
}

function Connect({ ai, lang }: { ai: AiAppId; lang: Lang }) {
  const c = copy[lang];
  const { steps, chat, note } = setupOf(ai, lang);
  const app = <Name>{AI_APPS[ai].name}</Name>;
  return (
    <section id={aiAt(ai).connect.slice(1)} className={`${card} scroll-mt-24`}>
      <h2 className={head}>
        <DkIcon name="link" size={22} />
        <span>{c.connect(app)}</span>
      </h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{c.lead(app)}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[14px] bg-soft px-3.5 py-3">
        <div className="min-w-0 flex-1 basis-[200px]">
          <p className="text-[12px] font-semibold text-muted">{c.address(app)}</p>
          <p dir="ltr" className="mt-0.5 break-all font-mono text-[13.5px] font-semibold rtl:text-right">{MCP_ADDRESS}</p>
        </div>
        <CopyButton value={MCP_ADDRESS} label={c.copy} />
      </div>
      <ol className="mt-5 grid gap-3">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-3 text-sm leading-relaxed">
            <span aria-hidden className="grid h-6 w-6 flex-none place-items-center rounded-full bg-dk-tint text-[12px] font-bold text-dk-brand-ink">{i + 1}</span>
            <span className="min-w-0">{step}</span>
          </li>
        ))}
      </ol>
      {chat && <p className="mt-3 text-sm leading-relaxed text-muted">{chat}</p>}
      <p className="mt-5 flex items-start gap-2.5 rounded-[14px] bg-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
        <span className="mt-0.5">
          <TwoTone name="info" size={20} />
        </span>
        <span className="min-w-0">{note}</span>
      </p>
    </section>
  );
}

function Apps({ ai, lang, apps, going, onDisconnect }: { ai: AiAppId; lang: Lang; apps: AppConnection[]; going: string[]; onDisconnect: (a: AppConnection) => void }) {
  const c = copy[lang];
  return (
    <section id={aiAt(ai).apps.slice(1)} aria-labelledby={`${ai}-apps-t`} className={`${card} scroll-mt-24`}>
      <h2 id={`${ai}-apps-t`} className={`${head} mb-4`}>
        <DkIcon name="chat" size={22} />
        <span>{setupOf(ai, lang).apps}</span>
      </h2>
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
    </section>
  );
}
