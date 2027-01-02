"use client";

import { Arrow, useAppLink, useMagnetic } from "@/components/Nav";
import { Faq as FaqBlock, Headline } from "@/components/Sections";
import { linkAttrs } from "@/components/siteContent";
import { useHomeLink, useSite, useSiteLang } from "@/components/useSiteContent";

/* The parts every page of the website shares (components/site/SitePage.tsx is their frame). Words come in both
   languages ({ en, ar }) and are drawn in the language on screen; the styles are the landing page's (components/home.css). */

import { bi, type Bi } from "./words";
export { type Bi };

/** The top of a page: the way back to the home page (breadcrumbs), a small label, the big title with its purple word,
    one short paragraph, and the two buttons (start free, try the demo) unless `actions={false}`. `beside`: what stands beside the words (the
    Claude page's chat; its styles: claude.css); `heading`: what is drawn in place of the title's words (that page's changing
    name, AppTurn.tsx). On a phone the label goes, as the breadcrumbs over it name the page already. `drawn`: in Arabic, a
    drawing with a title of its own (an <h1>) that stands in place of the title and the paragraph (the industries' stall).
    `topic`: it says something they don't (an article's topic), so it stays, and the breadcrumbs leave out the title written
    under them. */
export function PageHero({ crumbs, eyebrow, topic = false, title, heading, lead, actions = true, beside, drawn, children }: {
  crumbs: { label: Bi; href?: string }[];
  eyebrow: Bi;
  topic?: boolean;
  title: { before: Bi; highlight: Bi; after: Bi };
  heading?: React.ReactNode;
  lead: Bi;
  actions?: boolean;
  beside?: React.ReactNode;
  drawn?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { s } = useSite();
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  const home = { en: "Home", ar: "الرئيسية" };
  const label = <span className={topic ? "eyebrow" : "eyebrow eyebrow--page"}>{eyebrow[lang]}</span>;
  const words = (
    <div className="head">
      {label}
      <h1 className={beside ? "display display--beside" : "display"}>
        {heading ?? <Headline h={{ before: title.before[lang], highlight: title.highlight[lang], after: title.after[lang] }} stretch={2} />}
      </h1>
      <p className="lead">{lead[lang]}</p>
      {actions && (
        <div className="actions">
          {s.nav.start.href && (
            <a ref={magnet} className="btn btn--fill btn--lg" {...linkAttrs(appLink(s.nav.start.href))}>
              {s.nav.start.label}
              <Arrow />
            </a>
          )}
          {s.hero.cta2.href && (
            <a className="btn btn--ghost btn--lg" {...linkAttrs(s.hero.cta2.href)}>
              {s.hero.cta2.label}
            </a>
          )}
        </div>
      )}
      {children}
    </div>
  );
  return (
    <section className="phero pattern">
      <div className="wrap" style={{ position: "relative" }}>
        <nav className={topic ? "crumbs crumbs--topic" : "crumbs"} aria-label={lang === "en" ? "Breadcrumb" : "مسار التنقل"}>
          <a href={homeLink("/")}>{home[lang]}</a>
          {crumbs.map((c, i) => (
            <span key={i} style={{ display: "contents" }}>
              <span aria-hidden="true">/</span>
              {c.href ? <a href={homeLink(c.href)}>{c.label[lang]}</a> : <span aria-current="page">{c.label[lang]}</span>}
            </span>
          ))}
        </nav>
        {drawn && lang === "ar" ? (
          <>
            <div className="head">{label}</div>
            {drawn}
          </>
        ) : beside ? (
          <div className="phero__beside">
            {words}
            {beside}
          </div>
        ) : (
          words
        )}
      </div>
    </section>
  );
}

/** A page's own questions, drawn like the landing page's (components/Sections.tsx Faq), in the language on screen */
export function PageFaq({ items, title }: { items: { q: Bi; a: Bi }[]; title?: Bi }) {
  const lang = useSiteLang();
  return <FaqBlock items={items.map((x) => ({ q: x.q[lang], a: x.a[lang] }))} title={(title ?? bi("Common questions", "أسئلة شائعة"))[lang]} />;
}

export { FinalCta as PageCta } from "@/components/Sections";
