"use client";

import { useState } from "react";
import { AI_APP_IDS, AI_APPS } from "./aiApps";
import { AGENT_PROMPT, SHOW_CLAUDE_ICON } from "./claudeConnect";
import { CopyStatus, StillGlyph, useCopyFeedback } from "./copyFeedback";
import { useSiteLang } from "./useSiteContent";

/* "Start with your agent" on the landing page (owner, 27 Dec 2026, after his three pictures): a see-through glass pill at
   the side, above the bottom corner, which stays there while the page scrolls (home.css .agent-side). It says
   "Copy prompt" under the mouse or with keyboard focus, copies the sentence a merchant gives his AI app
   (claudeConnect.ts AGENT_PROMPT) and says "Prompt copied" for a moment. On a phone one tap copies. The three texts lie on
   top of each other, so the pill keeps the width of the longest. At rest it shows the marks of Claude, ChatGPT and Perplexity
   side by side, each as its company draws it, since the prompt works in any of them (owner, 1 Jan 2027); Bastah's spark
   while SHOW_CLAUDE_ICON is off. To copy and copied it looks like Bastah's own copy button (CopyButton.tsx, "big"), without
   its animation, which this page doesn't load. Styles: home.css .agent. */

/** The apps whose marks it shows, said by name to a screen reader */
const APP_NAMES = AI_APP_IDS.map((id) => AI_APPS[id].name);
export const AGENT_WORDS = {
  en: {
    name: `Start with your agent (${APP_NAMES.join(", ")}): Copy prompt`,
    rest: "Start with your agent", go: "Copy prompt", copied: "Prompt copied",
    failed: "The prompt was not copied. Its text is above the button.",
    byHand: "Your browser did not copy it. Select this text and copy it:",
  },
  ar: {
    name: `ابدأ مع مساعدك الذكي (${APP_NAMES.join("، ")}): انسخ الأمر`,
    rest: "ابدأ مع مساعدك الذكي", go: "انسخ الأمر", copied: "نُسخ الأمر",
    failed: "لم يُنسخ الأمر. تجد نصّه فوق الزر.",
    byHand: "لم ينسخه متصفحك. حدّد هذا النص وانسخه:",
  },
};

/** The prompt itself, when the browser refused to copy it */
export function PromptByHand({ lang }: { lang: "en" | "ar" }) {
  return (
    <div className="agent-hand">
      <p>{AGENT_WORDS[lang].byHand}</p>
      <p className="agent-hand__text">{AGENT_PROMPT[lang]}</p>
    </div>
  );
}

export function AgentButton() {
  const lang = useSiteLang();
  const { state, copy } = useCopyFeedback();
  const [byHand, setByHand] = useState(false);
  const w = AGENT_WORDS[lang];
  return (
    <div className="agent-side">
      {byHand && <PromptByHand lang={lang} />}
      {/* one steady name for a screen reader, with both texts seen on it and the apps of the marks; CopyStatus says the result */}
      <button type="button" className="agent" aria-label={w.name} data-copy-state={state} onClick={() => void copy(AGENT_PROMPT[lang]).then((ok) => setByHand(!ok))}>
        <span className="agent__rest" aria-hidden="true">
          {SHOW_CLAUDE_ICON ? (
            <span className="agent__marks">
              {AI_APP_IDS.map((id) => (
                /* eslint-disable-next-line @next/next/no-img-element -- small fixed logos */
                <img key={id} src={AI_APPS[id].mark} alt="" width={16} height={16} />
              ))}
            </span>
          ) : (
            <span className="agent__ic">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M10 4c.9 4.7 2.3 6.1 7 7-4.7.9-6.1 2.3-7 7-.9-4.7-2.3-6.1-7-7 4.7-.9 6.1-2.3 7-7Z" />
                <path className="agent__ic2" d="M18 14c.45 2.35 1.15 3.05 3.5 3.5-2.35.45-3.05 1.15-3.5 3.5-.45-2.35-1.15-3.05-3.5-3.5 2.35-.45 3.05-1.15 3.5-3.5Z" />
              </svg>
            </span>
          )}
          <span className="agent__words">{w.rest}</span>
        </span>
        <span className="agent__go" aria-hidden="true">
          <StillGlyph state="idle" />
          {w.go}
        </span>
        <span className="agent__done" aria-hidden="true">
          <StillGlyph state="copied" />
          {w.copied}
        </span>
      </button>
      <CopyStatus state={state} copied={w.copied} failed={w.failed} />
    </div>
  );
}
