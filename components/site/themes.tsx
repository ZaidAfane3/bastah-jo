"use client";

import { PageCta, PageHero } from "./parts";
import { ThemeCards, type ThemePrices } from "./themeCards";
import { THEMES_META, THEMES_PAGE as C } from "./themesContent";

/* /solutions/themes (and its English twin): the chosen themes as cards (themeCards.tsx), then the closing banner. Which
   themes, and the words: themesContent.ts. `prices`: the theme store's own (server/websitePrices.ts). */
export function ThemesPage({ prices }: { prices: ThemePrices }) {
  return (
    <>
      <PageHero crumbs={[{ label: THEMES_META.title }]} eyebrow={C.hero.eyebrow} title={C.hero.title} lead={C.hero.lead} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <ThemeCards ids={C.list} prices={prices} />
        </div>
      </section>
      <PageCta />
    </>
  );
}
