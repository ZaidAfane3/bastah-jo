import { GlowBox } from "@/components/GlowBox";
import type { ComponentProps } from "react";
import { LegalArticle } from "@/components/LegalPage";
import type { LegalKind } from "@/components/legalContent";
import { Nav } from "@/components/Nav";
import { PageLang } from "@/components/PageLang";
import { UsageArticle } from "@/components/UsagePolicy";
import { SITE_DEFAULTS } from "@/components/siteContent";
import { PageHero } from "./parts";
import { BySlug, Only, PhoneRows, StallPlace, W, WayRow } from "./SkeletonWords";
import { ABOUT_META, ABOUT_WORDS } from "./aboutContent";
import { dateText } from "@/components/jordanTime";
import { BLOG_META, BLOG_WORDS, blogCards, blogPost, type BlogCard } from "./blogContent";
import { AppTitle, WorksWith } from "./AppTurn";
import { AI_APPS_NAME, CLAUDE_PAGE_WORDS } from "./claudeContent";
import { CONTACT_META, CONTACT_WORDS } from "./contactContent";
import { FAQ_ITEMS, FAQ_META, FAQ_WORDS } from "./faqContent";
import { INDUSTRIES, INDUSTRIES_PAGE, INDUSTRY_ORDER } from "./industriesContent";
import { MARKETING, MARKETING_META } from "./marketingContent";
import { PAYMENTS } from "./paymentsContent";
import { PricingSky } from "./pricing";
import { SHIPPING } from "./shippingContent";
import { STORE_DESIGN, STORE_DESIGN_META } from "./storeDesignContent";
import { INDUSTRY_THEMES, THEME_CARD_WORDS, THEME_CARDS, THEMES_META, THEMES_PAGE, type ThemeId } from "./themesContent";
import { BLOG_SLUGS, CLAUDE_PAGE, INDUSTRY_SLUGS, type IndustrySlug } from "./sitePages";
import type { Bi } from "./words";
import "@/components/home.css";
import "./resources.css";
import "./blog.css";
import "./claude.css";
import "./themeCards.css";
import "./siteSkeleton.css";

/* The loading screens of the website's pages (components/site/sitePages.ts), each drawn from its own page: the website's
   header (components/Nav.tsx), the page's top with its own words (parts.tsx PageHero, given what the page gives it) and
   the first part of the page in its own classes (home.css), so the title, the text and the part under them sit exactly
   where the page puts them, in either language and at any width. siteSkeleton.css turns every line of words into a bar
   and the pictures into quiet blocks. On a phone the first screen reaches further down the page than on a computer, so
   the lines and parts it also shows there are drawn too (`sk-phone`: under 640 px only). Drawn on the server (app/<page>/loading.tsx): no code of its own to wait for. */

type Hero = Omit<ComponentProps<typeof PageHero>, "children">;

/* the screenshots' own size (Shot / Pic: 2880 x 1800 and 1600 x 1000) */
const SHOT = { aspectRatio: "1.6" };

/** The app in a browser frame under the top (solutionsAParts.tsx ShotBrowser, solutionsB.tsx BrowserShot), and on a phone
    the words of the row that follows it (`next`) on the soft band */
function ShotPart({ url, next }: { url: string; next: { eyebrow: Bi; title: Bi; points: Bi[] } }) {
  return (
    <>
      <section style={{ paddingBottom: "clamp(40px,6vw,80px)" }}>
        <div className="wrap">
          <div className="browser">
            <div className="browser__bar">
              <i />
              <i />
              <i />
              <span className="browser__url">{url}</span>
            </div>
            <div className="sk-fill" style={SHOT} />
          </div>
        </div>
      </section>
      <section className="sec sec--soft sk-phone">
        <div className="wrap">
          <div className="row">
            <RowWords eyebrow={next.eyebrow} title={next.title} points={next.points} />
          </div>
        </div>
      </section>
    </>
  );
}

/** A row's words (solutionsB.tsx RowText, solutionsAParts.tsx TextRow) */
function RowWords({ eyebrow, title, lead, points }: { eyebrow: Bi; title: Bi; lead?: Bi; points?: Bi[] }) {
  return (
    <div>
      <span className="eyebrow">
        <W t={eyebrow} />
      </span>
      <h2 className="h2">
        <W t={title} />
      </h2>
      {lead && (
        <p className="lead">
          <W t={lead} />
        </p>
      )}
      {points && (
        <ul className="ticks">
          {points.map((x, i) => (
            <li key={i}>
              <svg />
              <W t={x} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Price:", and on a phone the length of a sum after it. Spaces, never a sum: search engines and AI apps read a loading
    screen's words, and a made-up price there is false */
const PriceWords = () => (
  <>
    <W t={THEME_CARD_WORDS.price} />
    <span className="sk-phone">{"\u00a0".repeat(13)}</span>
  </>
);

/** The first row of themes' cards (themeCards.tsx), with or without their prices */
function ThemeRow({ ids, prices = false }: { ids: ThemeId[]; prices?: boolean }) {
  return (
    <ul className="thp">
      {ids.slice(0, 2).map((id) => (
        <li key={id}>
          <div className="thp__card">
            <span className="thp__pic sk-fill" />
            <span className="thp__top">
              <b>
                <W t={THEME_CARDS[id].name} />
              </b>
              {prices && (
                <span className="thp__price">
                  <PriceWords />
                </span>
              )}
            </span>
            <span className="thp__line">
              <W t={THEME_CARDS[id].line} />
            </span>
            <span className="thp__open sk-phone">
              <W t={THEME_CARD_WORDS.open} />
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** /solutions/themes: the first row of its themes, straight under the top (themes.tsx) */
function ThemesPart() {
  return (
    <section className="sec" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <ThemeRow ids={THEMES_PAGE.list} />
      </div>
    </section>
  );
}

/** /industries: in Arabic the first row of the themes under the stall, in English a card for every industry under the line on
    them (industries.tsx IndustriesPage) */
function CardsPart() {
  const { before, highlight, after } = SITE_DEFAULTS.industries.title;
  return (
    <>
      <Only lang="ar">
        <section className="sec thp-sec">
          <div className="wrap">
            <div className="thp-head">
              <h2 className="h2">{THEMES_META.title.ar}</h2>
            </div>
            <ThemeRow ids={THEMES_PAGE.list} />
          </div>
        </section>
      </Only>
      <Only lang="en">
        <section className="sec" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <h2 className="h2" style={{ margin: "24px 0 32px" }}>
              {before.en} <span className="calli">{highlight.en}</span>
              {after.en}
            </h2>
            <div className="inds inds--rows" style={{ marginTop: 0 }}>
              {INDUSTRY_ORDER.map((slug) => (
                <div key={slug} className="ind">
                  <span className="ind__ic" />
                  <b>{INDUSTRIES[slug].name.en}</b>
                  <span>{INDUSTRIES[slug].blurb.en}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </Only>
    </>
  );
}

/** /industries/<slug>: the first row of its themes, with their title (industries.tsx IndustryPage, themeCards.tsx) */
function IndustryPart({ slug }: { slug: IndustrySlug }) {
  return (
    <section className="sec thp-sec">
      <div className="wrap">
        <h2 className="h2">
          <W t={INDUSTRIES[slug].themesTitle} />
        </h2>
        <ThemeRow ids={INDUSTRY_THEMES[slug]} prices />
      </div>
    </section>
  );
}

/** /faq: every question, straight under the top (faq.tsx, Sections.tsx Faq) */
function FaqPart() {
  return (
    <div className="rs-faq">
      <section className="sec">
        <div className="wrap" style={{ maxWidth: 980 }}>
          <div className="faq">
            {FAQ_ITEMS.map((x, i) => (
              <details key={i}>
                <summary>
                  <W t={x.q} />
                  <svg />
                </summary>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/** /about: the three facts on the soft band (about.tsx) */
function FactsPart() {
  const w = ABOUT_WORDS;
  return (
    <section className="sec sec--soft">
      <div className="wrap">
        <div className="facts" style={{ marginTop: 0 }}>
          {w.facts.map((f, i) => (
            <div key={i} className="fact">
              <b>
                <W t={f.title} />
              </b>
              <span>
                <W t={f.body} />
              </span>
            </div>
          ))}
        </div>
        <div className="actions">
          <span className="btn gb gb-box gb-quiet">
            <W t={w.check} />
            <GlowBox />
          </span>
          <span className="btn gb gb-box gb-quiet" dir="ltr">
            {w.email}
            <GlowBox />
          </span>
        </div>
        <p className="muted sk-phone" style={{ marginTop: 28 }}>
          <W t={w.founders} />{" "}
          <span className="ph">
            <W t={w.foundersPending} />
          </span>
        </p>
      </div>
    </section>
  );
}

/** /contact: the ways to reach Bastah beside the form, on the soft band (contact.tsx) */
function ContactPart() {
  const w = CONTACT_WORDS;
  const write = SITE_DEFAULTS.nav.resourceLinks.find((l) => l.href === "/contact");
  const faq = SITE_DEFAULTS.nav.resourceLinks.find((l) => l.href === "/faq");
  const ways: [Bi, Bi | string][] = [
    [ABOUT_WORDS.facts[1].title, w.place],
    [SITE_DEFAULTS.legal.label, SITE_DEFAULTS.legal.number],
  ];
  return (
    <section className="sec sec--soft sec--tight pattern ct">
      <div className="wrap ct__grid">
        <div className="ct__panel">
          <h2 className="ct__title">
            <W t={ABOUT_WORDS.facts[2].title} />
          </h2>
          <ul className="ct__ways">
            <WayRow label={w.form.email} copy>{w.email}</WayRow>
            <PhoneRows phone={w.phone} whatsapp={SITE_DEFAULTS.contact.whatsapp} pending={w.phonePending} />
            {ways.map(([label, value], i) => (
              <WayRow key={i} label={label} copy={label === SITE_DEFAULTS.legal.label}>
                {typeof value === "string" ? value : <W t={value} />}
              </WayRow>
            ))}
          </ul>
          {faq && (
            <div className="ct-faq sk-phone">
              <svg className="ct-ic" />
              <span className="ct-way__txt">
                <b>
                  <W t={faq.label} />
                </b>
                <span className="ct-way__label">
                  <W t={faq.desc} />
                </span>
              </span>
              <svg />
            </div>
          )}
        </div>
        <div className="form ct__form">
          {write && (
            <h2 className="ct__title">
              <W t={write.desc} />
            </h2>
          )}
          {[w.form.name, w.form.email].map((l, i) => (
            <label key={i}>
              <W t={l} />
              <input tabIndex={-1} readOnly />
            </label>
          ))}
          <label>
            <W t={w.form.message} />
            <textarea tabIndex={-1} readOnly rows={5} />
          </label>
        </div>
      </div>
    </section>
  );
}

const none = { en: "", ar: "" };

/** A post's date and reading time (blog.tsx Facts) */
const PostFacts = ({ post: p }: { post: BlogCard }) => (
  <span className="bl__facts">
    <span>
      <W t={{ en: dateText(p.date, "en", "day"), ar: dateText(p.date, "ar", "day") }} />
    </span>
    <span>·</span>
    <span>
      <W t={p.minutes} />
    </span>
  </span>
);

/** /blog: the newest post, its cover beside its words (blog.tsx PostCard) */
function BlogPart() {
  const p = blogCards()[0];
  return (
    <section className="sec" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="bl bl--big">
          <div className="bl__pic sk-fill" />
          <div className="bl__txt">
            <span className="bl__topic">
              <W t={p.topic} />
            </span>
            <h2 className="bl__title">
              <W t={p.title} />
            </h2>
            <p className="bl__sum">
              <W t={p.summary} />
            </p>
            <div className="sk-phone flex">
              <PostFacts post={p} />
            </div>
            <span className="tile__more sk-phone">
              <W t={BLOG_WORDS.read} />
              <svg />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/** a post's first paragraph (0) or the heading after it (1), in both languages */
const opening = (slug: string, part: 0 | 1): Bi => {
  const body = blogPost(slug)?.body ?? none;
  const at = (text: string) => (text.split("\n\n")[part] ?? "").replace(/^## /, "");
  return { en: at(body.en), ar: at(body.ar) };
};

/** /blog/<slug>: the post's cover, and on a phone the text's opening (blog.tsx BlogPostPage) */
const BlogPostPart = ({ slug }: { slug: string }) => (
  <section className="sec bl-post">
    <div className="wrap">
      <div className="bl-post__cover sk-fill" />
      <div className="prose bl-post__text sk-phone">
        <div className="space-y-4 break-words text-[15px] leading-relaxed">
          <p>
            <W t={opening(slug, 0)} />
          </p>
          <h2 className="pt-2 text-lg font-extrabold">
            <W t={opening(slug, 1)} />
          </h2>
        </div>
      </div>
    </div>
  </section>
);

/** Each page: what its PageHero is given (the same words as the page's own .tsx) and the part under it */
const PAGES: Record<string, { hero: Hero; under?: React.ReactNode; part: React.ReactNode }> = {
  "/solutions/payments": {
    hero: { crumbs: [{ label: PAYMENTS.crumb }], eyebrow: PAYMENTS.eyebrow, title: PAYMENTS.title, lead: PAYMENTS.lead },
    part: <ShotPart url="bastah.co" next={PAYMENTS.checkout} />,
  },
  "/solutions/shipping": {
    hero: { crumbs: [{ label: SHIPPING.crumb }], eyebrow: SHIPPING.eyebrow, title: SHIPPING.title, lead: SHIPPING.lead },
    part: <ShotPart url="bastah.co" next={SHIPPING.options} />,
  },
  "/solutions/store-design": {
    hero: { crumbs: [{ label: STORE_DESIGN_META.title }], eyebrow: STORE_DESIGN.hero.eyebrow, title: STORE_DESIGN.hero.title, lead: STORE_DESIGN.hero.lead },
    part: <ShotPart url="bastah.co/design" next={STORE_DESIGN.designer} />,
  },
  "/solutions/marketing": {
    hero: { crumbs: [{ label: MARKETING_META.title }], eyebrow: MARKETING.hero.eyebrow, title: MARKETING.hero.title, lead: MARKETING.hero.lead },
    part: <ShotPart url="bastah.co/marketing" next={MARKETING.offers} />,
  },
  [CLAUDE_PAGE]: {
    hero: { crumbs: [{ label: AI_APPS_NAME }], eyebrow: CLAUDE_PAGE_WORDS.hero.eyebrow, title: CLAUDE_PAGE_WORDS.hero.title, heading: <AppTitle title={CLAUDE_PAGE_WORDS.hero.title} still />, lead: CLAUDE_PAGE_WORDS.hero.lead, beside: <div className="cl-wait sk-fill" /> },
    under: <WorksWith label={CLAUDE_PAGE_WORDS.works} />,
    part: null,
  },
  "/solutions/themes": {
    hero: { crumbs: [{ label: THEMES_META.title }], eyebrow: THEMES_PAGE.hero.eyebrow, title: THEMES_PAGE.hero.title, lead: THEMES_PAGE.hero.lead, actions: false },
    part: <ThemesPart />,
  },
  "/industries": {
    hero: { crumbs: [{ label: INDUSTRIES_PAGE.title }], eyebrow: INDUSTRIES_PAGE.title, title: INDUSTRIES_PAGE.headline, lead: INDUSTRIES_PAGE.description, actions: false, drawn: <StallPlace title={SITE_DEFAULTS.industries.title.before} /> },
    part: <CardsPart />,
  },
  ...Object.fromEntries(
    INDUSTRY_SLUGS.map((slug) => {
      const d = INDUSTRIES[slug];
      return [
        `/industries/${slug}`,
        {
          hero: { crumbs: [{ label: INDUSTRIES_PAGE.title, href: "/industries" }, { label: d.name }], eyebrow: d.name, title: { before: d.blurb, highlight: none, after: none }, lead: d.lead },
          part: <IndustryPart slug={slug} />,
        },
      ];
    }),
  ),
  "/blog": {
    hero: { crumbs: [{ label: BLOG_META.title }], eyebrow: BLOG_META.title, title: BLOG_WORDS.headline, lead: BLOG_WORDS.lead, actions: false },
    part: <BlogPart />,
  },
  ...Object.fromEntries(
    blogCards().map((p) => [
      `/blog/${p.slug}`,
      {
        hero: { crumbs: [{ label: BLOG_META.title, href: "/blog" }, { label: p.title }], eyebrow: p.topic, topic: true, title: { before: p.title, highlight: none, after: none }, lead: p.summary, actions: false },
        under: (
          <div className="bl__byline sk-phone">
            <PostFacts post={p} />
          </div>
        ),
        part: <BlogPostPart slug={p.slug} />,
      },
    ]),
  ),
  "/faq": {
    hero: { crumbs: [{ label: FAQ_META.title }], eyebrow: FAQ_WORDS.eyebrow, title: FAQ_WORDS.headline, lead: FAQ_WORDS.lead, actions: false },
    part: <FaqPart />,
  },
  "/about": {
    hero: { crumbs: [{ label: ABOUT_META.title }], eyebrow: ABOUT_WORDS.eyebrow, title: ABOUT_WORDS.headline, lead: ABOUT_WORDS.lead, actions: false },
    part: <FactsPart />,
  },
  "/contact": {
    hero: { crumbs: [{ label: CONTACT_META.title }], eyebrow: CONTACT_WORDS.eyebrow, title: CONTACT_WORDS.headline, lead: CONTACT_WORDS.lead, actions: false },
    part: <ContactPart />,
  },
};

/** The frame of a website loading screen: the header and `children` in the page's own frame (SitePage.tsx), held back
    from readers and the keyboard; `lang="en"` for the English twins under /en, drawn in English from the server on */
function SkeletonFrame({ lang, children }: { lang?: "en"; children: React.ReactNode }) {
  const screen = (
    <div role="status" aria-label="Loading" data-site-skeleton className="lp lp--page">
      <div aria-hidden inert>
        <Nav />
        <main>{children}</main>
      </div>
    </div>
  );
  return lang ? <PageLang lang={lang}>{screen}</PageLang> : screen;
}

/** The loading screen of a website page, by its Arabic address ("/solutions/payments"); `lang="en"` for its /en twin */
export function SiteSkeleton({ page, lang }: { page: string; lang?: "en" }) {
  /* /pricing has a top of its own (pricing.tsx): the same sky and cards, as bars */
  if (page === "/pricing") return <SkeletonFrame lang={lang}><PricingSky /></SkeletonFrame>;
  const p = PAGES[page];
  if (!p) return <SkeletonFrame lang={lang}>{null}</SkeletonFrame>;
  return (
    <SkeletonFrame lang={lang}>
      {/* a blog post's title stands in the post's own column (blog.css) */}
      <div className={page.startsWith("/blog/") ? "bl-page" : undefined}>
        <PageHero {...p.hero}>{p.under}</PageHero>
        {p.part}
      </div>
    </SkeletonFrame>
  );
}

/** /privacy and /terms (components/LegalPage.tsx), and /usage-policy (UsagePolicy.tsx): the header and the column of text on the app's page colour, as bars
    (only the first screen of it is kept) */
export function LegalSkeleton({ kind }: { kind: LegalKind | "usage" }) {
  return (
    <div role="status" aria-label="Loading" data-site-skeleton className="sk-on-page h-screen overflow-hidden">
      <div aria-hidden inert>
        <Nav />
        <main>
          {kind === "usage" ? <UsageArticle /> : <LegalArticle kind={kind} />}
        </main>
      </div>
    </div>
  );
}

/** /industries/<slug> and its /en twin: one loading screen per industry, the one opened picked in the browser */
export function IndustrySkeleton({ lang }: { lang?: "en" }) {
  return <BySlug views={Object.fromEntries(INDUSTRY_SLUGS.map((s) => [s, <SiteSkeleton key={s} page={`/industries/${s}`} lang={lang} />]))} />;
}

/** /blog/<slug> and its /en twin: the same, one loading screen per post */
export function BlogSkeleton({ lang }: { lang?: "en" }) {
  return <BySlug views={Object.fromEntries(BLOG_SLUGS.map((s) => [s, <SiteSkeleton key={s} page={`/blog/${s}`} lang={lang} />]))} />;
}

/** The same, picked by address in app/loading.tsx (components/Skeleton.tsx RouteSkeleton): a website page by its Arabic
    address, or "/privacy" / "/terms" / "/usage-policy" */
export function RouteSiteSkeleton({ page, lang }: { page: string; lang?: "en" }) {
  if (page === "/privacy" || page === "/terms") return <LegalSkeleton kind={page.slice(1) as LegalKind} />;
  if (page === "/usage-policy") return <LegalSkeleton kind="usage" />;
  return <SiteSkeleton page={page} lang={lang} />;
}
