"use client";

import { GlowBox } from "./GlowBox";
import { SiteYear } from "./SiteYear";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { landingPicture } from "./landingPicture";
import { Arrow, Icon, menuIcons, SiteLogo, useAppLink, useMagnetic } from "./Nav";
import { supportLinks, useSupportContact } from "./platformPublic";
import { WhatsAppButton } from "./WhatsAppButton";
import { linkAttrs, partGap, SOCIAL_NAMES, withSupport, type SocialKind, type FeatureKind, type Headline as HeadlineParts, type IndustryIcon, type Localized, type SiteRow } from "./siteContent";
import { useHomeLink, useSite, useSiteLang } from "./useSiteContent";
import { usePlansText } from "./site/PlansSeed";
import type { IndustrySlug } from "./site/sitePages";
import { BuyingPhone, OrderTracking, ReceiptPrinter } from "./LiveCards";
import { DashMenuPicture } from "./DashMenuPicture";
import { useEntrance } from "./useEntrance";
import { ButtonRing } from "./ButtonRing";
import { CursorGlow } from "./CursorGlow";
import { DrawnTitle, StallGoods } from "./Stall";
import { drawn, markStretch, Stretch } from "./Stretch";
import "./glassCertificate.css";

/* The landing page's sections under the hero, in order (components/HomePage.tsx): the payment methods strip, the
   features grid, the buying / delivery / dashboard rows, the themes, the industries, the registration, the questions,
   the last banner and the footer. Words from components/siteContent.ts, styles from components/home.css. */

/* ---------- what the sections share ---------- */

type Piece = { text: string; calli: boolean };

/** A heading's words, each with what is joined to it (a full stop, a space that never breaks). Arabic letters are joined, so
    a word is never cut */
function wordsOf(h: Localized<HeadlineParts>): Piece[][] {
  const words: Piece[][] = [[]];
  const parts: Piece[] = [
    { text: h.before + partGap(h.before, h.highlight), calli: false },
    { text: h.highlight, calli: true },
    { text: partGap(h.highlight, h.after) + h.after, calli: false },
  ];
  for (const { text, calli } of parts)
    text.split(" ").forEach((t, i) => {
      if (i) words.push([]);
      if (t) words[words.length - 1].push({ text: t, calli });
    });
  return words.filter((w) => w.length);
}

/** A heading with its coloured words (home.css .calli); a heading without them is plain. `stretch`: how many of its Arabic
    words are stretched at most (Stretch.tsx). In Arabic it comes in
    cut: word after word rises from behind a clean edge (home.css .slice; owner, 1 Jan 2027), once, and then it is one plain
    line of text again. Where nothing brings it in (a page's own title, reduced motion, no script) its words simply show. */
export function Headline({ h: words, stretch = 1 }: { h: Localized<HeadlineParts>; stretch?: number }) {
  const [before, highlight, after] = markStretch([words.before, words.highlight, words.after], stretch, 1);
  const h = { before, highlight, after };
  const arabic = useSiteLang() === "ar";
  const last = useRef<HTMLSpanElement>(null);
  const [done, setDone] = useState(false);
  /* the first heading may have come in before the page's code ran */
  useEffect(() => {
    const e = last.current;
    if (e && getComputedStyle(e).animationName === "slice" && !e.getAnimations?.().length) setDone(true);
  }, []);
  if (arabic && !done) {
    const words = wordsOf(h);
    const slices = words.map((w, i) => (
      <span key={i} className="slice" style={{ "--i": i } as React.CSSProperties} ref={i === words.length - 1 ? last : undefined} onAnimationEnd={i === words.length - 1 ? () => setDone(true) : undefined}>
        {w.map((p, n) => (p.calli ? <span key={n} className="calli">{drawn(p.text)}</span> : <Fragment key={n}>{drawn(p.text)}</Fragment>))}
      </span>
    ));
    const spaced = (list: React.ReactNode[]) => list.map((x, i) => <Fragment key={i}>{i > 0 && " "}{x}</Fragment>);
    /* coloured words stay on one line, as .calli keeps it */
    const first = words.findIndex((w) => w.some((p) => p.calli));
    const end = words.findLastIndex((w) => w.some((p) => p.calli)) + 1;
    return <>{spaced(end - first > 1 ? [...slices.slice(0, first), <span key="calli" className="calli-run">{spaced(slices.slice(first, end))}</span>, ...slices.slice(end)] : slices)}</>;
  }
  if (!h.highlight) return <>{drawn(h.before)}</>;
  return (
    <>
      {drawn(h.before)}
      {partGap(h.before, h.highlight)}
      <span className="calli">{drawn(h.highlight)}</span>
      {partGap(h.highlight, h.after)}
      {drawn(h.after)}
    </>
  );
}

/** A heading without coloured words, for Headline */
export const plainTitle = (text: string): Localized<HeadlineParts> => ({ before: text, highlight: "", after: "" });

/** A screenshot of the app in public/landing/shots, in the sizes it was made in (<name>-<width>.avif / .webp), so a phone
    loads a small one. `eager`: it is in the first screen, so it loads at once. */
export function Shot({ name, widths, fallback, sizes, alt, width, height, eager = false }: { name: string; widths: number[]; fallback: number; sizes: string; alt: string; width: number; height: number; eager?: boolean }) {
  const set = (ext: string) => widths.map((w) => `/landing/shots/${name}-${w}.${ext} ${w}w`).join(", ");
  return (
    <picture>
      <source srcSet={set("avif")} type="image/avif" sizes={sizes} />
      <source srcSet={set("webp")} type="image/webp" sizes={sizes} />
      <img
        src={`/landing/shots/${name}-${fallback}.webp`}
        srcSet={set("webp")}
        alt={alt}
        sizes={sizes}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        width={width}
        height={height}
      />
    </picture>
  );
}

/** The sections' parts rise in as they come into view and go back when they leave below (home.css [data-rv]); a part
    already on screen when the page opens shows at once. Printing shows everything. They are only hidden for this once
    the script runs (html[data-rv-on]): without it, or on a slow phone before it loads, the sections simply show. */
export function Reveals() {
  const { lang } = useSite();
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>(".lp [data-rv]")];
    const show = (e: Element) => e.classList.add("in");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const root = document.documentElement;
    root.setAttribute("data-rv-on", "");
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((x) => {
          if (x.isIntersecting) show(x.target);
          else if (x.boundingClientRect.top > 0) {
            x.target.classList.remove("in");
            x.target.removeAttribute("data-rv-still");
          }
        }),
      { threshold: 0.12 },
    );
    els.forEach((e) => {
      if (e.getBoundingClientRect().top < window.innerHeight) {
        /* seen already: its heading is not taken away to come in again */
        e.setAttribute("data-rv-still", "");
        show(e);
      }
      io.observe(e);
    });
    /* in case a part was skipped (a jump to an anchor), whatever is on screen shows after a moment */
    const late = window.setTimeout(() => {
      els.forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) show(e);
      });
    }, 4000);
    const print = () => els.forEach(show);
    window.addEventListener("beforeprint", print);
    return () => {
      io.disconnect();
      window.clearTimeout(late);
      window.removeEventListener("beforeprint", print);
      root.removeAttribute("data-rv-on");
    };
  }, [lang]);
  return null;
}

/** the tick's check mark, also drawn alone on the registration certificate's Emerald disc */
const CHECK = "M8 12L10.6667 15L16 9";
const tick = (
  <Icon>
    <path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" />
    <path d={CHECK} />
  </Icon>
);

/* ---------- the payment methods strip ---------- */

/** The ways to pay a store offers, under the hero: Visa, Apple Pay, CliQ and cash on delivery */
export function Payments() {
  const { s } = useSite();
  const p = s.payments;
  return (
    <section aria-label={p.title}>
      <div className="wrap strip" data-rv="">
        <p className="strip__label">{p.label}</p>
        {p.logos.map((l, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={l.src} alt={l.name} width={l.width} height={l.height} loading="lazy" />
        ))}
        <span className="cod">
          <Icon>
            <path d="M22 17L22 7C22 5.8954 21.1046 5 20 5L4 5C2.8954 5 2 5.8954 2 7L2 17C2 18.1046 2.8954 19 4 19L20 19C21.1046 19 22 18.1046 22 17ZM14 12C14 13.1046 13.1046 14 12 14C10.8954 14 10 13.1046 10 12C10 10.8954 10.8954 10 12 10C13.1046 10 14 10.8954 14 12ZM17 9L18 9M7 15L6 15" />
          </Icon>
          {p.cod}
        </span>
      </div>
    </section>
  );
}

/* ---------- the features grid ---------- */

const featureIcons: Record<FeatureKind, React.ReactNode> = {
  launch: <><path d="M6.8103 13.5269L10.4731 17.1897L10.4731 18.5061C10.4731 19.0584 10.9208 19.5061 11.4731 19.5061C11.5903 19.5061 11.7066 19.4855 11.8167 19.4452L16.0739 17.8877C16.4681 17.7434 16.7303 17.3683 16.7303 16.9486L16.7303 12.7638C19.9046 10.5186 21.8524 6.9232 21.9992 3.0378C21.9997 3.0252 21.9999 3.0126 21.9999 3.0001C21.9999 2.4478 21.5522 2.0001 20.9999 2.0001C20.9874 2.0001 20.9748 2.0003 20.9622 2.0008C17.0768 2.1476 13.4814 4.0954 11.2362 7.2697L7.0514 7.2697C6.6317 7.2697 6.2566 7.5319 6.1123 7.9261L4.5548 12.1833C4.5145 12.2934 4.4939 12.4097 4.4939 12.5269C4.4939 13.0792 4.9416 13.5269 5.4939 13.5269L6.8103 13.5269ZM10.4731 17.1897L16.7303 12.7638M6.8103 13.5269L11.2362 7.2697M6.7324 20.096L4.8284 22.0001M3.1969 17.9747L1.9999 19.1716" /></>,
  design: menuIcons.brush,
  payments: menuIcons.card,
  shipping: menuIcons.truck,
  marketing: menuIcons.megaphone,
  reports: <><path d="M4 9V22M12 2V22M20 16V22" /></>,
  invoices: <><path d="M8 9H12M8 13H16M4 5C4 3.34315 5.34315 2 7 2H17C18.6569 2 20 3.34315 20 5V20L16 22L12 20L8 22L4 20V5Z" /></>,
};

/** «منصة واحدة»: seven tiles, the wide ones with a picture of the app (or, for invoices, the live receipt printer) and
    the small ones with a link to their part of the page. The wide tiles come in from alternate sides. */
export function Features() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const f = s.features;
  let wide = 0;
  return (
    <section className="sec" style={{ paddingTop: "clamp(48px,6vw,88px)" }} id="features">
      <div className="wrap">
        <div className="head head--c" data-rv="">
          <span className="eyebrow">{f.eyebrow}</span>
          <h2 className="h2">
            <Headline h={f.title} />
          </h2>
          <p className="lead">{f.sub}</p>
        </div>
        <div className="bento">
          {f.items.map((t) => {
            const rv = t.wide ? (wide++ % 2 ? "l" : "r") : "";
            const cls = `tile${t.wide ? " tile--wide" : ""}${t.tone ? ` tile--${t.tone}` : ""}`;
            const media =
              t.kind === "launch" || t.kind === "reports" ? (
                <div className="tile__img">
                  <Shot name={t.kind === "launch" ? "dash-orders" : "dash-reports"} widths={[480, 800, 1200, 1600, 2000]} fallback={1200} sizes="(max-width: 980px) 100vw, 600px" alt={t.alt} width={2880} height={1800} />
                </div>
              ) : t.kind === "design" ? (
                <div className="tile__img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...landingPicture(`/landing/themes/mada-designer/designer-${lang}`, [800, 1200, 2160], "(max-width: 980px) 100vw, 600px")} alt={t.alt} loading="lazy" decoding="async" width={2160} height={1350} />
                </div>
              ) : t.kind === "invoices" ? (
                <ReceiptPrinter key={lang} lang={lang} />
              ) : null;
            const body = (
              <>
                <span className="tile__ic">
                  <Icon>{featureIcons[t.kind]}</Icon>
                </span>
                <h3>
                  <Stretch>{t.title}</Stretch>
                </h3>
                <p>{t.body}</p>
                {media}
                {t.more && (
                  <span className="tile__more">
                    {t.more}
                    <Arrow flip={false} />
                  </span>
                )}
              </>
            );
            /* a tile with buttons inside (the printer) is no link */
            return t.href ? (
              <a key={t.kind} className={cls} {...linkAttrs(homeLink(t.href))} data-rv={rv}>
                {body}
              </a>
            ) : (
              <div key={t.kind} className={cls} data-rv={rv}>
                {body}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------- buying, delivery, the dashboard ---------- */

type Row = Localized<SiteRow>;
/** `drawn`: its heading is the drawn one (Stall.tsx), at the top of the column, above the small title */
function RowText({ r, side, drawn, children }: { r: Row; side: "r" | "l"; drawn?: boolean; children?: React.ReactNode }) {
  const english = useSiteLang() === "en";
  return (
    <div data-rv={side}>
      {drawn && <DrawnTitle english={english} title={`${r.title.before} ${r.title.highlight} ${r.title.after}`} />}
      <span className="eyebrow">{r.eyebrow}</span>
      {!drawn && (
        <h2 className="h2">
          <Headline h={r.title} />
        </h2>
      )}
      <ul className="ticks">
        {r.points.map((p, i) => (
          <li key={i}>
            {tick}
            {p}
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** Three rows, the picture on alternate sides: the phone that buys from a store (#payments), the order on its way
    (#shipping) and the dashboard's side menu with a button to the demo. The first row's heading is the drawn
    «زبونك مبســـــوط» / "A happy cust___omer" */
export function Experience() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const e = s.experience;
  const textlink = (l: Row["link"]) =>
    l.href && (
      <div className="actions">
        <a className="textlink" {...linkAttrs(homeLink(l.href))}>
          {l.label}
          <Arrow />
        </a>
      </div>
    );
  return (
    <section className="sec sec--soft" id="payments">
      <div className="wrap">
        <div className="row">
          <RowText r={e.buy} side="r" drawn>
            {textlink(e.buy.link)}
          </RowText>
          <div className="row__media" data-rv="l">
            <BuyingPhone key={lang} lang={lang} alt={e.buy.phoneAlt} />
          </div>
        </div>
        <div className="row row--flip" id="shipping">
          <RowText r={e.ship} side="l">
            {textlink(e.ship.link)}
          </RowText>
          <div className="row__media" data-rv="r">
            <OrderTracking key={lang} lang={lang} title={e.track.title} courier={e.track.courier} order={e.track.order} arrives={e.track.arrives} steps={e.track.steps} />
          </div>
        </div>
        <div className="row">
          <RowText r={e.dashboard} side="r">
            {e.dashboard.link.href && (
              <div className="actions">
                <a className="btn gb gb-box gb-quiet" {...linkAttrs(e.dashboard.link.href)}>
                  {e.dashboard.link.label}
                  <GlowBox />
                </a>
              </div>
            )}
          </RowText>
          {/* the side menu drawn large (DashMenuPicture.tsx); it has its own one-time entrance, so no data-rv slide here */}
          <div className="row__media">
            <DashMenuPicture lang={lang} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- themes ---------- */

/** Three of the store themes: the first big, the other two beside it; each opens that theme's demo store */
export function Themes() {
  const { s } = useSite();
  const t = s.themes;
  const [first, ...rest] = t.items;
  const card = (x: (typeof t.items)[number], rv: string, big: boolean, key?: number) => (
    <a key={key} className="theme" {...linkAttrs(x.href)} data-rv={rv}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...landingPicture(x.src, x.widths, `(max-width: 860px) 100vw, ${big ? 690 : 540}px`)} alt={x.alt} loading="lazy" decoding="async" width={x.width} height={x.height} />
      <span className="theme__cap">
        <span>
          <b>{x.name}</b>
        </span>
        {big && <Arrow />}
      </span>
    </a>
  );
  if (!first) return null;
  return (
    <section className="sec on-dark pattern" id="themes">
      <div className="wrap">
        <div className="head" data-rv="">
          <span className="eyebrow">{t.eyebrow}</span>
          <h2 className="h2">
            <Headline h={t.title} />
          </h2>
          <p className="lead">{t.sub}</p>
        </div>
        <div className="themes">
          {card(first, "r", true)}
          <div className="themes__side">
            {rest.map((x, i) => card(x, "l", false, i))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- industries ---------- */

/* Own simple line icons; each industry in components/siteContent.ts picks one by name */
/** The page of an industry (components/site/sitePages.ts) by the icon the landing page draws it with */
const industrySlug = (icon: IndustryIcon): IndustrySlug => (icon === "perfume" ? "perfumes" : icon === "digital" ? "digital-products" : icon);

/** The industries on the drawn «البســـــطة» / "Bast___ah." (Stall.tsx). `here`: on the industries page itself, so with no link to it,
    it stays on the clothes until the visitor picks another (owner, 1 Jan 2027), and its line is the page's title. `pick`: a
    press on a good picks its industry on the page (site/industries.tsx) */
export function IndustriesStall({ here = false, pick }: { here?: boolean; pick?: { now: IndustrySlug | null; set: (slug: IndustrySlug) => void } }) {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const d = s.industries;
  const slugs = d.items.map((x) => industrySlug(x.icon));
  return (
    <StallGoods
      english={lang === "en"}
      id="industries"
      before={d.title.before}
      word={d.title.highlight + d.title.after}
      items={d.items.map((x) => ({ name: x.name, line: x.blurb, href: homeLink(`/industries/${industrySlug(x.icon)}`) }))}
      all={here ? undefined : { label: d.all, href: homeLink("/industries"), icon: <Arrow flip={lang === "ar"} /> }}
      turns={!here}
      top={here}
      pick={pick && { now: pick.now && slugs.indexOf(pick.now), set: (i) => pick.set(slugs[i]) }}
    />
  );
}

/** The industries Bastah's stores sell in, and a way to all of them, on the drawn «البســـــطة» / "Bast___ah." */
export function Industries() {
  return <IndustriesStall />;
}

/* ---------- the registration ---------- */

/** the medal's scalloped rim: 16 Dark discs around its centre (56, 146) */
const MEDAL_RIM = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  return [(56 + 40 * Math.cos(a)).toFixed(1), (146 + 40 * Math.sin(a)).toFixed(1)];
});

/** The registration certificate behind a sheet of glass, held by four steel bolts, with a medal on a ribbon in Jordan's
    flag colours hanging from the top-left bolt (owner's brief Bastah-glass-certificate-prompt.md, 19 Dec 2026; styles in
    components/glassCertificate.css). The words are real text, read in the order shown; the glass, glare, bolts, corners
    and medal are decoration. It plays its entrance once, the first time it is on screen (the same is-waiting /
    is-playing pattern as DashMenuPicture), and the medal swings once more when the pointer touches it. With reduced
    motion, or no IntersectionObserver, it is simply shown. */
function Certificate({ reg }: { reg: { number: string; url: string; verified: string; label: string; howTo: string; check: string } }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const medalRef = useRef<SVGSVGElement>(null);
  const red = `gc-medal-red-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  /* its classes go when the entrance is over, so the medal can be nudged afterwards */
  useEntrance(stageRef, 3300);

  /** the pointer touches the medal after the entrance: it swings gently once */
  const nudge = () => {
    const stage = stageRef.current;
    const medal = medalRef.current;
    if (!stage || !medal || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (stage.classList.contains("is-playing") || stage.classList.contains("is-waiting")) return;
    medal.classList.add("is-nudged");
  };

  const corner = (at: string) => (
    <svg className={`gc-corner gc-corner-${at}`} viewBox="0 0 34 34" aria-hidden="true">
      <path d="M2 32 V14 A12 12 0 0 1 14 2 H32" />
      <circle cx="9" cy="9" r="3" />
    </svg>
  );

  return (
    <div className="gc">
      <div className="gc-stage" ref={stageRef}>
        <div className="gc-glass">
          <div className="gc-paper">
            {corner("tl")}
            {corner("tr")}
            {corner("bl")}
            {corner("br")}
            <div className="gc-body">
              <p className="gc-title">
                <span className="gc-tick" aria-hidden="true">
                  <Icon>
                    <path d={CHECK} />
                  </Icon>
                </span>
                {reg.verified}
              </p>
              <p className="gc-label">{reg.label}</p>
              <p className="gc-num" dir="ltr">
                {reg.number}
              </p>
              {reg.url && (
                <>
                  <p className="gc-hint">{reg.howTo}</p>
                  <a className="gc-link" href={reg.url} rel="noopener" target="_blank">
                    {reg.check}
                    <Arrow />
                  </a>
                </>
              )}
            </div>
          </div>
          <span className="gc-glare" aria-hidden="true" />
          <span className="gc-glare gc-glare-thin" aria-hidden="true" />
          <span className="gc-bolt gc-bolt-tr" aria-hidden="true" />
          <span className="gc-bolt gc-bolt-bl" aria-hidden="true" />
          <span className="gc-bolt gc-bolt-br" aria-hidden="true" />
        </div>
        {/* Hard-coded colours are the Jordanian flag's own (black, white, green #007A3D, red #CE1126, with the red's light
            and shade in the gradient): never brand colours, never mirrored. The rim's Dark comes from glassCertificate.css. */}
        <svg
          ref={medalRef}
          className="gc-medal"
          viewBox="0 0 120 210"
          aria-hidden="true"
          onPointerEnter={nudge}
          onAnimationEnd={(e) => e.currentTarget.classList.remove("is-nudged")}
        >
          <defs>
            <radialGradient id={red} cx="0.36" cy="0.3" r="0.85">
              <stop offset="0" stopColor="#F0566A" />
              <stop offset="0.55" stopColor="#CE1126" />
              <stop offset="1" stopColor="#8E0B1B" />
            </radialGradient>
          </defs>
          <path d="M14 6 H50 L74 112 H38 Z" fill="#000000" />
          <path d="M26 6 H38 L62 112 H50 Z" fill="#FFFFFF" />
          <path d="M38 6 H50 L74 112 H62 Z" fill="#007A3D" />
          <g className="gc-rim">
            {MEDAL_RIM.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="9" />
            ))}
            <circle cx="56" cy="146" r="42" />
          </g>
          <circle cx="56" cy="146" r="33" fill={`url(#${red})`} />
          <circle cx="56" cy="146" r="33" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
          {/* the flag's seven-pointed star (seven outer points, seven inner) */}
          <polygon
            points="56.00,127.00 59.71,138.30 70.85,134.15 64.34,144.10 74.52,150.23 62.68,151.33 64.24,163.12 56.00,154.55 47.76,163.12 49.32,151.33 37.48,150.23 47.66,144.10 41.15,134.15 52.29,138.30"
            fill="#FFFFFF"
          />
          <path d="M34 134 A26 26 0 0 1 50 118" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round" />
        </svg>
        {/* after the medal on purpose, so the bolt sits on top of the ribbon */}
        <span className="gc-bolt gc-bolt-tl" aria-hidden="true" />
      </div>
    </div>
  );
}

/** Reliability (#about): Bastah is a registered company, with three short facts, and the registration certificate behind
    glass with the number and a link to the ministry's register */
export function Trust() {
  const { s } = useSite();
  const reg = s.legal;
  return (
    <>
      <section className="sec sec--soft" id="about">
        <div className="wrap trust">
          <div data-rv="r">
            <span className="eyebrow">{reg.tag}</span>
            <h2 className="h2" style={{ marginTop: 16 }}>
              <Headline h={reg.title} />
            </h2>
            <p className="lead">{reg.sub}</p>
            <div className="facts">
              {reg.cards.map((c, i) => (
                <div key={i} className="fact">
                  <b>{c.title}</b>
                  <span>{c.body}</span>
                </div>
              ))}
            </div>
          </div>
          {/* the certificate has its own one-time entrance, so no data-rv slide here */}
          {reg.number && <Certificate reg={reg} />}
        </div>
      </section>
      <div className="orn" aria-hidden="true">
        <i />
      </div>
    </>
  );
}

/* ---------- FAQ ---------- */

const EASE = "cubic-bezier(.22,1,.36,1)";
type Fold = HTMLDetailsElement & { _anim?: Animation | null };

/** The questions (/#faq), each opening its answer. Plain <details>, so they read without any script (and for search
    engines); with it, an answer slides open and shut, and opening one folds the one that was open. */
export function Faq({ items, title, id = "faq", all = true, open: first = false }: { items?: { q: string; a: string; link?: { words: string; href: string } }[]; title?: string; id?: string; all?: boolean; open?: boolean } = {}) {
  const { s } = useSite();
  const homeLink = useHomeLink();
  /* the landing page's questions, or another page's own (components/site): its questions and title, in the language on
     screen, with or without the "All questions" link */
  const c = { ...s.faq, ...(items ? { items } : {}), ...(title ? { title } : {}), all: all ? s.faq.all : { ...s.faq.all, href: "" } };
  const counted = usePlansText();
  const box = useRef<HTMLDivElement>(null);

  const finish = (d: Fold) => {
    d._anim?.cancel();
    d._anim = null;
    d.style.height = "";
    d.style.overflow = "";
    d.classList.remove("closing");
  };
  const close = (d: Fold) => {
    if (!d.open || d.classList.contains("closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return void (d.open = false);
    const sum = d.querySelector("summary")!;
    const from = d.offsetHeight, to = sum.offsetHeight + (d.offsetHeight - d.clientHeight);
    const ans = d.querySelector<HTMLElement>(".ans");
    finish(d);
    d.classList.add("closing");
    d.style.overflow = "hidden";
    ans?.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 200, easing: "ease-in", fill: "forwards" });
    const a = d.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 380, easing: EASE });
    d._anim = a;
    a.onfinish = () => {
      d.open = false;
      finish(d);
      ans?.getAnimations().forEach((x) => x.cancel());
    };
  };
  const open = (d: Fold) => {
    box.current?.querySelectorAll<Fold>("details").forEach((o) => o !== d && close(o));
    if (d.open && !d.classList.contains("closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return void (d.open = true);
    const from = d.offsetHeight;
    finish(d);
    d.style.overflow = "hidden";
    d.open = true;
    const to = d.offsetHeight;
    const ans = d.querySelector<HTMLElement>(".ans");
    /* a fade-out still held from closing (a quick second click) would otherwise come back once this fade-in ends */
    ans?.getAnimations().forEach((x) => x.cancel());
    const a = d.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 460, easing: EASE });
    d._anim = a;
    a.onfinish = () => finish(d);
    ans?.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 90, easing: EASE, fill: "backwards" });
  };

  if (!c.items.length) return null;
  return (
    <section className="sec" id={id}>
      <div className="wrap" style={{ maxWidth: 980 }}>
        <div className="head head--c" data-rv="">
          <span className="eyebrow">{c.eyebrow}</span>
          <h2 className="h2">
            <Headline h={plainTitle(c.title)} />
          </h2>
        </div>
        <div className="faq" ref={box}>
          {c.items.map((x, i) => (
            <details key={i} open={first && i === 0 ? true : undefined}>
              <summary
                onClick={(e) => {
                  e.preventDefault();
                  const d = e.currentTarget.parentElement as Fold;
                  if (d.open && !d.classList.contains("closing")) close(d);
                  else open(d);
                }}
              >
                {counted(x.q)}
                <Icon>
                  <path d="M5 12H19M11.995 19.005V5.005" />
                </Icon>
              </summary>
              <div className="ans">
                {"link" in x && x.link ? (
                  <>
                    {counted(x.a.slice(0, -x.link.words.length))}
                    <a href={homeLink(x.link.href)}>{x.link.words}</a>
                  </>
                ) : (
                  counted(x.a)
                )}
              </div>
            </details>
          ))}
        </div>
        <p className="faq__more">
          {s.faq.more} <a href={homeLink(s.faq.ask.href)}>{s.faq.ask.label}</a>
        </p>
        {c.all.href && (
          <div className="actions" style={{ justifyContent: "center" }}>
            <a className="textlink" {...linkAttrs(homeLink(c.all.href))}>
              {c.all.label}
              <Arrow />
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------- the last banner ---------- */

export function FinalCta() {
  const { s } = useSite();
  const c = s.finalCta;
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  return (
    <section className="sec sec--tight">
      <div className="wrap">
        <div className="cta on-dark" data-rv="">
          {/* its three drifting lights (home.css ctaGlow1-3) */}
          <span className="cta__glow" aria-hidden="true"><i /><i /><i /></span>
          <h2 className="h2">
            <Headline h={c.title} />
          </h2>
          <p className="lead">{c.body}</p>
          <div className="actions">
            {c.cta1.href && (
              <a ref={magnet} className="btn gb gb-box gb-main btn--lg" {...linkAttrs(appLink(c.cta1.href))}>
                {c.cta1.label}
                <GlowBox />
              </a>
            )}
            {c.cta2.href && (
              <a className="btn gb gb-box gb-quiet btn--lg" {...linkAttrs(c.cta2.href)}>
                {c.cta2.label}
                <GlowBox />
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- footer ---------- */

/* One icon per social network (siteContent.ts social gives each its address) */
const socialIcons: Record<SocialKind, React.ReactNode> = {
  instagram: (
    <g>
      <rect x="4" y="4" width="16" height="16" rx="4.5" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M16.8 7.2v.01" />
    </g>
  ),
  whatsapp: (
    <g>
      <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.7-1.2A9 9 0 1 0 12 3Z" />
      <path d="M9 8.5c.3 2.8 2.7 5.2 5.5 5.5l1.2-1.3-1.8-1-.9.8c-.9-.4-1.7-1.2-2.1-2.1l.8-.9-1-1.8L9 8.5Z" />
    </g>
  ),
};

/** The website's footer: the logo, where Bastah is and how to reach it, then the link columns and the copyright line.
    Bastah support's email, phone and WhatsApp are the ones staff set in Diwan (Platform settings > Support contact); an
    empty one is left out, and so is every "Contact" link when there is no email. Like the header, on the other pages it
    is a box of its own (.lp--part) that takes no room. */
export function Footer() {
  const { s, lang } = useSite();
  const c = s.footer;
  const support = supportLinks({ support_contact: useSupportContact() });
  const homeLink = useHomeLink();
  const appLink = useAppLink();
  const fix = (l: { label: string; href: string; soon?: boolean }) => ({ ...l, href: appLink(homeLink(withSupport(l.href, support.mailto))) });
  /* A link with no address is left out, and a column left with no links goes too. The industries column lists the
     industries of the section above and leads to it. */
  const cols = c.columns.map((col) => ({ title: col.title, links: col.links.map(fix).filter((l) => l.href && l.label) }));
  cols.splice(c.industriesAt, 0, { title: c.industriesTitle, links: s.industries.items.map((i) => ({ label: i.name, href: homeLink(`/industries/${industrySlug(i.icon)}`) })) });
  /* the lines under the tagline: the registration, the place, then the ways to reach support that are set. WhatsApp is
     among the social icons instead (owner, 29 Dec 2026) */
  const lines = [
    s.legal.number && `${s.legal.label} ${s.legal.number}`,
    s.contact.place,
    support.mailto && (
      <a href={support.mailto} dir="ltr">
        {support.email}
      </a>
    ),
    support.tel && (
      <a href={support.tel} dir="ltr">
        {support.phone}
      </a>
    ),
  ].filter(Boolean);
  return (
    <div className="lp lp--part">
      <CursorGlow />
      <ButtonRing />
      <WhatsAppButton />
      <footer className="ftr pattern" data-lang-fade>
        <div className="wrap">
          <div className="ftr__grid">
            <div className="ftr__about">
              <SiteLogo dark />
              {c.tagline && <p>{c.tagline}</p>}
              <p>
                {lines.map((l, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    {l}
                  </span>
                ))}
              </p>
            </div>
            {cols
              .filter((col) => col.links.length)
              .map((col, i) => (
                <div key={i}>
                  <h2 className="ftr__h">{col.title}</h2>
                  <ul>
                    {col.links.map((l, j) => (
                      <li key={j}>
                        <a {...linkAttrs(l.href)} {...("soon" in l && l.soon ? { "data-pricing": "" } : {})}>
                          {l.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
          {/* the legal pages, however many, stand apart from the columns on a centred line of their own */}
          <div className="ftr__legal">
            {c.legal.map(fix).map((l) => (
              <a key={l.href} {...linkAttrs(l.href)}>
                {l.label}
              </a>
            ))}
          </div>
          <div className="ftr__base">
            {/* Instagram and WhatsApp, always shown (owner, 29 Dec 2026); each becomes a link once its address is there: Instagram's
                in siteContent.ts, WhatsApp's from Diwan */}
            <div className="ftr__follow">
              {s.social.length > 0 && (
                <>
                  {c.follow}
                  <ul className="ftr__social">
                    {s.social.map((x) => {
                      const name = SOCIAL_NAMES[x.kind][lang];
                      const href = x.kind === "whatsapp" ? support.whatsapp : x.href;
                      const icon = (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          {socialIcons[x.kind]}
                        </svg>
                      );
                      return (
                        <li key={x.kind}>
                          {href ? (
                            <a {...linkAttrs(href)} aria-label={name} title={name}>
                              {icon}
                            </a>
                          ) : (
                            <span title={name}>{icon}</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
            <span>© <SiteYear /> {c.rights}</span>
            <span className="ftr__made">{c.made}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
