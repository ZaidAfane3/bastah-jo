"use client";

import { Arrow } from "@/components/Nav";
import { useHomeLink, useSiteLang } from "@/components/useSiteContent";
import { ClaudeChat } from "./ClaudeChat";
import { CLAUDE_META, CLAUDE_PAGE_WORDS as C } from "./claudeContent";
import { PageCta, PageFaq, PageHero } from "./parts";
import { SOLUTIONS_CRUMB } from "./solutionsContent";
import { RowText } from "./solutionsB";
import "./claude.css";

/* /solutions/claude (and its English twin): the top with the animated chat beside it (ClaudeChat.tsx), how to connect and
   what Claude sees, the plans that have it, the questions and the closing banner. There only while Diwan's "Bastah in
   Claude" is on (app/solutions/claude/page.tsx). Words: claudeContent.ts. */
export function ClaudePage() {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  return (
    <>
      <PageHero crumbs={[SOLUTIONS_CRUMB, { label: CLAUDE_META.title }]} eyebrow={C.hero.eyebrow} title={C.hero.title} lead={C.hero.lead} beside={<ClaudeChat />} />
      <section className="sec sec--soft">
        <div className="wrap">
          <div className="cl-cols">
            <RowText eyebrow={C.connect.eyebrow} title={C.connect.title} points={C.connect.points} side="r" />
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
