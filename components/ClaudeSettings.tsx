"use client";

import { useState } from "react";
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
   /apps/claude) and nowhere else (owner, 30 Dec 2026): the address a merchant pastes in Claude with its steps, and the apps
   connected to his store, each with Disconnect. In the tour the list is made up (tourConnections) and Disconnect changes
   only this page. */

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
    ...connectionWords.en,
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
    apps: "Connected AI apps",
    made: (d: string) => `Connected ${d}`,
    offLabel: (app: string, d: string) => `Disconnect ${app}, connected ${d}`,
    loading: "Loading your connected apps…",
  },
  ar: {
    ...connectionWords.ar,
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
    apps: "تطبيقات الذكاء الاصطناعي المتصلة",
    made: (d: string) => `تاريخ الربط: ${d}`,
    offLabel: (app: string, d: string) => `فصل ${app}، تاريخ الربط ${d}`,
    loading: "جارٍ تحميل التطبيقات المتصلة…",
  },
};

/* the settings pages' card (Settings.tsx) */
export const card = "rounded-[28px] border border-fg/10 bg-card p-5 sm:p-6 animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]";
export const head = "flex items-center gap-3 text-[17px] !font-bold";

/** Where the top of the page sends him: the steps, or the connected apps */
export const CLAUDE_AT = { connect: "#connect-claude", apps: "#claude-apps" };

/** Claude's own part of its page: the address and the steps while his plan has it, and the connected apps when there are
    several (one is ended by the button at the top). A list he saw stays while an app is left in it, so ending one of two
    never looks like both went. Not read, or in no plan of his: the top of the page says so. */
export function ClaudeBody({ lang, state, going = [], onDisconnect }: { lang: Lang; state: ConnectionsState; going?: string[]; onDisconnect: (a: AppConnection) => void }) {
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
          <SetupShape claude />
        </div>
      </div>
    );
  const { allowed, apps } = state.answer;
  const list = listed && count > 0;
  if (!allowed && !list) return null;
  return (
    <div className="mt-[18px] grid grid-cols-[minmax(0,1fr)] gap-[18px]">
      {list && <Apps lang={lang} apps={apps} going={going} onDisconnect={onDisconnect} />}
      {allowed && <Connect lang={lang} />}
    </div>
  );
}

function Connect({ lang }: { lang: Lang }) {
  const c = copy[lang];
  return (
    <section id={CLAUDE_AT.connect.slice(1)} className={`${card} scroll-mt-24`}>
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

function Apps({ lang, apps, going, onDisconnect }: { lang: Lang; apps: AppConnection[]; going: string[]; onDisconnect: (a: AppConnection) => void }) {
  const c = copy[lang];
  return (
    <section id={CLAUDE_AT.apps.slice(1)} aria-labelledby="claude-apps-t" className={`${card} scroll-mt-24`}>
      <h2 id="claude-apps-t" className={`${head} mb-4`}>
        <DkIcon name="chat" size={22} />
        {c.apps}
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
