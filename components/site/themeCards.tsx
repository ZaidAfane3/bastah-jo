"use client";

import type { CSSProperties } from "react";
import { jodText } from "@/components/moneyText";
import { linkAttrs } from "@/components/siteContent";
import { useSiteLang } from "@/components/useSiteContent";
import { inLang } from "./sitePages";
import { THEME_CARDS, THEME_CARD_WORDS as C, type ThemeId } from "./themesContent";
import "./themeCards.css";

/** A theme's own picture (public/themes), the whole home page, in the widths it is kept in */
const shot = (id: string) => ({
  src: `/themes/${id}.w960.webp`,
  srcSet: [480, 960, 1440].map((w) => `/themes/${id}.w${w}.webp ${w}w`).join(", "),
  sizes: "(max-width: 720px) 100vw, 600px",
});

/** How long the picture takes to run down to its end under the pointer: the same calm speed for a
    short page and a long one, about a third of the card's width each second (owner, 2 Jan 2027: it ran too fast) */
const run = (tall: number) => ({ "--run": `${Math.max(4, (tall / 1440 - 1) / 0.3).toFixed(1)}s` }) as CSSProperties;

/** What each theme costs in the theme store now, in JOD. A theme that is not for sale is not in it, and shows no price. */
export type ThemePrices = Record<string, number>;

/** "Price: 39 JOD", or "Price: Free" */
function ThemePrice({ n }: { n: number }) {
  const lang = useSiteLang();
  return (
    <>
      {C.price[lang]} {n === 0 ? C.free[lang] : jodText(n, lang)}
    </>
  );
}

/** Themes as cards, two in a row: a picture of its whole home page, which runs down to its end under the pointer, its
    name and price. A card opens the theme's demo store (/store?theme=<id>). On each industry's page (industries.tsx), and
    on the themes page (themes.tsx), which gives no prices, so none show. Words: themesContent.ts. `prices`: the theme
    store's own (server/websitePrices.ts). */
export function ThemeCards({ ids, prices = {} }: { ids: ThemeId[]; prices?: ThemePrices }) {
  const lang = useSiteLang();
  return (
    <ul className="thp">
      {ids.map((id) => {
        const t = THEME_CARDS[id];
        return (
          <li key={id}>
            <a className="thp__card" {...linkAttrs(inLang(C.demo(id), lang))}>
              <span className="thp__pic" style={run(t.tall)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...shot(id)} alt={C.alt(t.name[lang])[lang]} width={1440} height={t.tall} loading="lazy" decoding="async" />
              </span>
              <span className="thp__top">
                <b>{t.name[lang]}</b>
                {id in prices && (
                  <span className="thp__price">
                    <ThemePrice n={prices[id]} />
                  </span>
                )}
              </span>
              <span className="thp__line">{t.line[lang]}</span>
              <span className="thp__open">{C.open[lang]}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
