"use client";

import { Icon, menuIcons } from "@/components/Nav";
import { useHomeLink, useSiteLang } from "@/components/useSiteContent";
import { useFreeOrdersText } from "./FreeOrdersSeed";
import { PageCta, PageHero } from "./parts";
import { SOLUTION_CARDS, SOLUTIONS_PAGE } from "./solutionsContent";

/* /solutions: a card for each page under it, drawn like /industries (industries.tsx; styles in components/home.css: phero,
   inds, ind). Words in solutionsContent.ts. */

const icons = {
  ...menuIcons,
  layout: <path d="M6 3H18C19.6569 3 21 4.3431 21 6V18C21 19.6569 19.6569 21 18 21H6C4.3431 21 3 19.6569 3 18V6C3 4.3431 4.3431 3 6 3ZM3 9H21M9 9V21" fill="none" />,
  spark: <path d="M11 4c1 4.5 2.500 6 7 7-4.500 1-6 2.500-7 7-1-4.500-2.500-6-7-7 4.500-1 6-2.500 7-7ZM19 16v5M16.500 18.500h5" fill="none" />,
};

export function SolutionsPage() {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  const counted = useFreeOrdersText();
  const p = SOLUTIONS_PAGE;
  return (
    <>
      <PageHero crumbs={[{ label: p.title }]} eyebrow={p.title} title={p.headline} lead={{ en: counted(p.description.en), ar: counted(p.description.ar) }} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="inds inds--rows" style={{ marginTop: 0 }}>
            {SOLUTION_CARDS.map((c, i) => (
              <a key={c.href} className="ind" href={homeLink(c.href)} data-rv={i % 2 ? "l" : "r"}>
                <span className="ind__ic">
                  <Icon>{icons[c.icon]}</Icon>
                </span>
                <b>{c.name[lang]}</b>
                <span>{c.line[lang]}</span>
              </a>
            ))}
          </div>
        </div>
      </section>
      <PageCta />
    </>
  );
}
