"use client";

import { useId, useRef, useState } from "react";
import { AI_APP_IDS, AI_APP_SETUP, AI_APPS, type AiAppId } from "@/components/aiApps";
import { MCP_ADDRESS } from "@/components/claudeConnect";
import { CopyButton } from "@/components/CopyButton";
import { Arrow } from "@/components/Nav";
import { useHomeLink, useSiteLang } from "@/components/useSiteContent";
import { AppMark, AppTitle, WorksWith } from "./AppTurn";
import { ClaudeChat } from "./ClaudeChat";
import { AI_APPS_NAME, CLAUDE_PAGE_WORDS as C } from "./claudeContent";
import { PageCta, PageFaq, PageHero } from "./parts";
import { SOLUTIONS_CRUMB } from "./solutionsContent";
import { RowText, tick } from "./solutionsB";
import "./claude.css";

/* /solutions/claude (and its English twin), the page about Bastah in Claude, ChatGPT and Perplexity: the top, where the
   app's name changes by itself (AppTurn.tsx), with the animated chat beside it (ClaudeChat.tsx), how to connect each app
   and what it sees, the plans that have it, the questions and the closing banner. Words: claudeContent.ts, and aiApps.ts
   for the steps and plans of ChatGPT and Perplexity. */

/** How to connect the app that is chosen: Claude first. All three are in the page's HTML, and one shows */
export function ConnectSteps() {
  const lang = useSiteLang();
  const id = useId();
  const [app, setApp] = useState<AiAppId>("claude");
  const tabs = useRef<Partial<Record<AiAppId, HTMLSpanElement | null>>>({});
  const w = C.connect;
  const keys = (e: React.KeyboardEvent) => {
    const at = AI_APP_IDS.indexOf(app);
    const on = lang === "ar" ? "ArrowLeft" : "ArrowRight";
    const back = lang === "ar" ? "ArrowRight" : "ArrowLeft";
    const to = e.key === on ? at + 1 : e.key === back ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? -1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = AI_APP_IDS[(to + AI_APP_IDS.length) % AI_APP_IDS.length];
    setApp(next);
    tabs.current[next]?.focus();
  };
  return (
    <div className="cl-connect">
      {/* the boxes of the payments page's choice (home.css .ui__pay) */}
      <div className="ui__pay cl-pick" role="tablist" aria-label={w.pick[lang]} onKeyDown={keys}>
        {AI_APP_IDS.map((x) => (
          <span
            key={x}
            ref={(el) => {
              tabs.current[x] = el;
            }}
            id={`${id}-tab-${x}`}
            className={app === x ? "sel" : undefined}
            role="tab"
            aria-selected={app === x}
            aria-controls={`${id}-${x}`}
            tabIndex={app === x ? 0 : -1}
            onClick={() => setApp(x)}
          >
            <AppMark app={x} />
            <bdi>{AI_APPS[x].name}</bdi>
          </span>
        ))}
      </div>
      {AI_APP_IDS.map((x) => {
        const setup = x === "claude" ? null : AI_APP_SETUP[x];
        const steps = setup ? setup.steps[lang] : w.claude.map((s) => s[lang]);
        return (
          <div key={x} id={`${id}-${x}`} role="tabpanel" aria-labelledby={`${id}-tab-${x}`} tabIndex={0} hidden={app !== x}>
            {setup && (
              <div className="cl-addr">
                <span>{w.address[lang]}</span>
                <bdi dir="ltr">{MCP_ADDRESS}</bdi>
                <CopyButton size="icon" value={MCP_ADDRESS} label={w.copy[lang]} />
              </div>
            )}
            <ol className="ticks">
              {steps.map((s) => (
                <li key={s}>
                  {tick}
                  {s}
                </li>
              ))}
            </ol>
            {setup && (
              <>
                <p className="cl-needs">{setup.plans[lang]}</p>
                <a className="btn btn--ghost" href={setup.open} target="_blank" rel="noopener">
                  {w.open(AI_APPS[x].name)[lang]}
                  <span className="sr-only"> {w.newTab[lang]}</span>
                  <Arrow />
                </a>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ClaudePage() {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  return (
    <>
      <PageHero crumbs={[SOLUTIONS_CRUMB, { label: AI_APPS_NAME }]} eyebrow={C.hero.eyebrow} title={C.hero.title} heading={<AppTitle title={C.hero.title} />} lead={C.hero.lead} beside={<ClaudeChat />}>
        <WorksWith label={C.works} />
      </PageHero>
      <section className="sec sec--soft">
        <div className="wrap">
          <div className="cl-cols">
            <RowText eyebrow={C.connect.eyebrow} title={C.connect.title} side="r">
              <ConnectSteps />
            </RowText>
            <RowText eyebrow={C.data.eyebrow} title={C.data.title} points={C.data.points} side="l" />
          </div>
          <p className="cl-plans">
            {C.plans[lang]}
            <a className="btn btn--ghost" href={homeLink("/pricing")}>
              {C.seePlans[lang]}
              <Arrow />
            </a>
          </p>
        </div>
      </section>
      <PageFaq items={C.faq} />
      <PageCta />
    </>
  );
}
