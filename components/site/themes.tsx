"use client";

import { PageCta, PageHero, PageLinks } from "./parts";
import { SOLUTIONS_CRUMB } from "./solutionsContent";
import { ThemeCards } from "./themeCards";
import { THEMES_META, THEMES_PAGE as C } from "./themesContent";

/* /solutions/themes (and its English twin): the chosen themes as cards (themeCards.tsx), then the closing banner. Which
   themes, and the words: themesContent.ts. No prices here (owner, 2 Jan 2027). */
export function ThemesPage() {
  return (
    <>
      <PageHero crumbs={[SOLUTIONS_CRUMB, { label: THEMES_META.title }]} eyebrow={C.hero.eyebrow} title={C.hero.title} lead={C.hero.lead} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <ThemeCards ids={C.list} />
        </div>
      </section>
      <PageLinks path="/solutions/themes" />
      <PageCta />
    </>
  );
}
