"use client";

import { useState } from "react";
import { AGENT_PROMPT } from "./claudeConnect";
import { CopyStatus, StillGlyph, useCopyFeedback } from "./copyFeedback";
import { usePublicSettings, useSettingsHeard } from "./platformPublic";
import { useSiteLang } from "./useSiteContent";

/* "Start with your agent" on the landing page (owner, 27 Dec 2026, after his three pictures): a see-through glass pill at
   the side, in the bottom corner, which stays there while the page scrolls (home.css .agent-side). It says
   "Copy prompt" under the mouse or with keyboard focus, copies the sentence a merchant gives his AI app
   (claudeConnect.ts AGENT_PROMPT) and says "Prompt copied" for a moment. On a phone one tap copies. The three texts lie on
   top of each other, so the pill keeps the width of the longest. The icon is Bastah's own spark: no company's logo
   without its permission. Styles: home.css .agent. */

export const AGENT_WORDS = {
  en: {
    rest: "Start with your agent", go: "Copy prompt", copied: "Prompt copied",
    failed: "The prompt was not copied. Its text is above the button.",
    byHand: "Your browser did not copy it. Select this text and copy it:",
  },
  ar: {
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

/** Shown only while Diwan's "Bastah in Claude" is on. `seed`: the switch as the server read it when it drew the page
    (HomePage.tsx), used until the browser's own ask is answered, so it doesn't come and go once the page is open. */
export function AgentButton({ seed }: { seed: boolean }) {
  const lang = useSiteLang();
  const live = usePublicSettings().claude_connect.on;
  const on = useSettingsHeard() ? live : seed;
  const { state, copy } = useCopyFeedback();
  const [byHand, setByHand] = useState(false);
  if (!on) return null;
  const w = AGENT_WORDS[lang];
  return (
    <div className="agent-side">
      {byHand && <PromptByHand lang={lang} />}
      {/* one steady name for a screen reader, with both texts seen on it; CopyStatus says the result */}
      <button type="button" className="agent" aria-label={`${w.rest}: ${w.go}`} data-copy-state={state} onClick={() => void copy(AGENT_PROMPT[lang]).then((ok) => setByHand(!ok))}>
        <span className="agent__ic" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M10 4c.9 4.7 2.3 6.1 7 7-4.7.9-6.1 2.3-7 7-.9-4.7-2.3-6.1-7-7 4.7-.9 6.1-2.3 7-7Z" />
            <path className="agent__ic2" d="M18 14c.45 2.35 1.15 3.05 3.5 3.5-2.35.45-3.05 1.15-3.5 3.5-.45-2.35-1.15-3.05-3.5-3.5 2.35-.45 3.05-1.15 3.5-3.5Z" />
          </svg>
        </span>
        <span className="agent__words" aria-hidden="true">
          <span className="agent__rest">{w.rest}</span>
          <span className="agent__go">
            {w.go}
            <StillGlyph state="idle" size={20} />
          </span>
          <span className="agent__done">
            {w.copied}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 13 4 4L19 7" /></svg>
          </span>
        </span>
      </button>
      <CopyStatus state={state} copied={w.copied} failed={w.failed} />
    </div>
  );
}
