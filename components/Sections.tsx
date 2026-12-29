"use client";

import { useEffect, useId, useRef } from "react";
import { landingPicture } from "./landingPicture";
import { Arrow, Icon, SiteLogo, useAppLink, useMagnetic } from "./Nav";
import { RegistrationPin } from "./RegistrationPin";
import { supportLinks, useSupportContact } from "./platformPublic";
import { linkAttrs, partGap, SOCIAL_NAMES, withSupport, type SocialKind, type Headline as HeadlineParts, type IndustryIcon, type Localized, type SiteRow } from "./siteContent";
import { useHomeLink, useSite } from "./useSiteContent";
import type { IndustrySlug } from "./site/sitePages";
import { BuyingPhone, OrderTracking, ReceiptPrinter } from "./LiveCards";
import { DashMenuPicture } from "./DashMenuPicture";
import { useEntrance } from "./useEntrance";
import { CursorCircle } from "./CursorCircle";
import { PLANS, PRICING_WORDS } from "./site/pricingContent";
import { Good } from "./stall/Goods";
import { WordHead } from "./stall/WordHead";
import "./glassCertificate.css";

/* The landing page's sections under the hero, in order (components/HomePage.tsx): the company and the ways to pay, the
   features («بسيط»), the buying / delivery / dashboard rows («مبسوط»), the themes («بساط»), the industries, the prices, the
   registration, the questions, the empty stall and the footer. The words come from one Arabic root, ب س ط (to spread
   out), like Bastah's name (components/stall/letters.ts). Words from components/siteContent.ts, styles from
   components/stall/stall.css; what other pages of the website use too (the headline, Reveals, the questions, FinalCta, the
   footer) from components/home.css. */

/* ---------- what the sections share ---------- */

/** A heading with its one calligraphic word (home.css .calli); a heading with no such word is plain */
export function Headline({ h }: { h: Localized<HeadlineParts> }) {
  if (!h.highlight) return <>{h.before}</>;
  return (
    <>
      {h.before}
      {partGap(h.before, h.highlight)}
      <span className="calli">{h.highlight}</span>
      {partGap(h.highlight, h.after)}
      {h.after}
    </>
  );
}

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
          else if (x.boundingClientRect.top > 0) x.target.classList.remove("in");
        }),
      { threshold: 0.12 },
    );
    els.forEach((e) => {
      if (e.getBoundingClientRect().top < window.innerHeight) show(e);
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

/** the check mark on the registration certificate's Emerald disc */
const CHECK = "M8 12L10.6667 15L16 9";
/* ---------- the ways to pay, and the company ---------- */

/** Under the first screen, on the white of the stall's cloth: the registered company with its pin, and the ways to pay a
    store offers (Visa, Apple Pay, CliQ and cash on delivery) */
export function Payments() {
  const { s } = useSite();
  const p = s.payments;
  return (
    <section className="cloth" aria-label={p.title}>
      <div className="wrap cloth__in">
        <p className="cloth__reg rgp-line">
          <RegistrationPin />
          {s.hero.note}
        </p>
        <div className="cloth__pay">
          <p>{p.label}</p>
          <ul>
            {p.logos.map((l, i) => (
              <li key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={l.src} alt={l.name} width={l.width} height={l.height} loading="lazy" />
              </li>
            ))}
            <li className="cloth__cod">
              <Icon>
                <path d="M22 17L22 7C22 5.8954 21.1046 5 20 5L4 5C2.8954 5 2 5.8954 2 7L2 17C2 18.1046 2.8954 19 4 19L20 19C21.1046 19 22 18.1046 22 17ZM14 12C14 13.1046 13.1046 14 12 14C10.8954 14 10 13.1046 10 12C10 10.8954 10.8954 10 12 10C13.1046 10 14 10.8954 14 12ZM17 9L18 9M7 15L6 15" />
              </Icon>
              {p.cod}
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------- the features, on «بسيط» ---------- */

/** «بسيط»: what Bastah does, hung under the word's line: the two big ones with a picture of the app, the three that have a
    page of their own as words, then the reports and the invoices, printed by the live receipt printer */
export function Features() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const f = s.features;
  const words = (t: (typeof f.items)[number]) => (
    <div className="fx__t">
      <h3>{t.title}</h3>
      <p>{t.body}</p>
      {t.href && t.more && (
        <a className="textlink" {...linkAttrs(homeLink(t.href))}>
          {t.more}
          <Arrow />
        </a>
      )}
    </div>
  );
  const shot = (name: string, alt: string) => <Shot name={name} widths={[480, 800, 1200, 1600, 2000]} fallback={1200} sizes="(max-width: 980px) 100vw, 800px" alt={alt} width={2880} height={1800} />;
  return (
    <section className="sec" id="features">
      <div className="wrap">
        <WordHead word="basit" gloss={f.word}>
          <h2>{f.title}</h2>
        </WordHead>
        <p className="under">{f.sub}</p>
        <div className="fx">
          {f.items.map((t) => (
            <div key={t.kind} className={`fx__i fx__i--${t.kind}`}>
              {words(t)}
              {t.kind === "launch" && <div className="fx__p">{shot("dash-orders", t.alt)}</div>}
              {t.kind === "reports" && <div className="fx__p">{shot("dash-reports", t.alt)}</div>}
              {t.kind === "design" && (
                <div className="fx__p">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...landingPicture(`/landing/themes/mada-designer/designer-${lang}`, [800, 1200, 2160], "(max-width: 980px) 100vw, 800px")} alt={t.alt} loading="lazy" decoding="async" width={2160} height={1350} />
                </div>
              )}
              {t.kind === "invoices" && <ReceiptPrinter key={lang} lang={lang} />}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- buying, delivery, the dashboard ---------- */

type Row = Localized<SiteRow>;
function RowText({ r, children }: { r: Row; children?: React.ReactNode }) {
  return (
    <div>
      <h3 className="row__h">
        <Headline h={r.title} />
      </h3>
      <ul className="dots">
        {r.points.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** «مبسوط»: three rows, the picture on alternate sides: the phone that buys from a store (#payments), the order on its way
    (#shipping) and the dashboard's side menu with a link to the demo */
export function Experience() {
  const { s, lang } = useSite();
  const e = s.experience;
  const go = (l: Row["link"]) =>
    l.href && (
      <a className="textlink" {...linkAttrs(l.href)}>
        {l.label}
        <Arrow />
      </a>
    );
  return (
    <section className="sec sec--wash" id="payments">
      <div className="wrap">
        <WordHead word="mabsut" gloss={e.word}>
          <h2>{e.title}</h2>
        </WordHead>
        <div className="row">
          <RowText r={e.buy}>{go(e.buy.link)}</RowText>
          <div className="row__media">
            <BuyingPhone key={lang} lang={lang} alt={e.buy.phoneAlt} />
          </div>
        </div>
        <div className="row row--flip" id="shipping">
          <RowText r={e.ship}>{go(e.ship.link)}</RowText>
          <div className="row__media">
            <OrderTracking key={lang} lang={lang} title={e.track.title} courier={e.track.courier} order={e.track.order} arrives={e.track.arrives} steps={e.track.steps} />
          </div>
        </div>
        <div className="row">
          <RowText r={e.dashboard}>{go(e.dashboard.link)}</RowText>
          {/* the side menu drawn large (DashMenuPicture.tsx) */}
          <div className="row__media">
            <DashMenuPicture lang={lang} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- the themes, on «بساط» ---------- */

/** «بساط»: three of the store themes hung as rugs from the word's line; each opens that theme's demo store */
export function Themes() {
  const { s } = useSite();
  const homeLink = useHomeLink();
  const t = s.themes;
  if (!t.items.length) return null;
  return (
    <section className="sec on-dark" id="themes">
      <div className="wrap">
        <WordHead word="bisat" gloss={t.word}>
          <h2>{t.title}</h2>
        </WordHead>
        <div className="rugs">
          {t.items.map((x) => (
            <a key={x.href} className="rug" {...linkAttrs(x.href)}>
              <span className="rug__in">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...landingPicture(x.src, x.widths, "(max-width: 760px) 100vw, 700px")} alt={x.alt} loading="lazy" decoding="async" width={x.width} height={x.height} />
              </span>
              <b>{x.name}</b>
            </a>
          ))}
        </div>
        <div className="rugs__foot">
          <p>{t.sub}</p>
          {t.all.href && (
            <a className="textlink" {...linkAttrs(homeLink(t.all.href))}>
              {t.all.label}
              <Arrow />
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- industries ---------- */

/** The page of an industry (components/site/sitePages.ts) by the name of its drawing (components/stall/Goods.tsx) */
const industrySlug = (icon: IndustryIcon): IndustrySlug => (icon === "perfume" ? "perfumes" : icon === "digital" ? "digital-products" : icon);

/** The industries Bastah's stores sell in, each with its goods on one long table, and at its end a card to all of them */
export function Industries() {
  const { s } = useSite();
  const homeLink = useHomeLink();
  const d = s.industries;
  return (
    <section className="sec" id="industries">
      <div className="wrap">
        <h2 className="big">{d.title}</h2>
        <ul className="goods">
          {d.items.map((x) => (
            <li key={x.icon}>
              <a href={homeLink(`/industries/${industrySlug(x.icon)}`)}>
                <span className="goods__g">
                  <Good kind={x.icon} />
                </span>
                <b>{x.name}</b>
                <span className="goods__b">{x.blurb}</span>
              </a>
            </li>
          ))}
          <li>
            <a href={homeLink("/industries")}>
              <span className="goods__g">
                <span className="paper">{d.all}</span>
              </span>
              <b className="goods__go">
                <Arrow />
              </b>
            </a>
          </li>
        </ul>
      </div>
    </section>
  );
}

/* ---------- the prices ---------- */

/** The three plans as a seller writes his prices, on cards standing on the table; the plans and their prices are the pricing
    page's own (components/site/pricingContent.ts) */
export function Prices() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const p = s.prices;
  return (
    <section className="sec sec--brand" id="prices">
      <div className="wrap prices">
        <div className="prices__t">
          <h2 className="big">{p.title}</h2>
          <p className="under">{p.sub}</p>
          <a className="slab slab--line" {...linkAttrs(homeLink(p.more.href))}>
            {p.more.label}
            <Arrow />
          </a>
        </div>
        <ul className="prices__c">
          {PLANS.map((x) => (
            <li key={x.id} className="paper">
              <h3>{x.name[lang]}</h3>
              <p className="prices__n">
                {x.price}
              </p>
              <p className="prices__per">
                {PRICING_WORDS.currency[lang]} {PRICING_WORDS.per[lang]}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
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
    <section className="sec" id="about">
      <div className="wrap trust">
        <div>
          <h2 className="big">
            <Headline h={reg.title} />
          </h2>
          <p className="under">{reg.sub}</p>
          <ul className="dots">
            {reg.cards.map((c, i) => (
              <li key={i}>
                <b>{c.title}</b> {c.body}
              </li>
            ))}
          </ul>
        </div>
        {reg.number && <Certificate reg={reg} />}
      </div>
    </section>
  );
}

/* ---------- FAQ ---------- */

const EASE = "cubic-bezier(.22,1,.36,1)";
type Fold = HTMLDetailsElement & { _anim?: Animation | null };

/** The questions (/#faq), each opening its answer. Plain <details>, so they read without any script (and for search
    engines); with it, an answer slides open and shut, and opening one folds the one that was open. */
export function Faq({ items, title, id = "faq", all = true }: { items?: { q: string; a: string; pending?: string }[]; title?: string; id?: string; all?: boolean } = {}) {
  const { s } = useSite();
  const homeLink = useHomeLink();
  /* the landing page's questions, or another page's own (components/site): its questions and title, in the language on
     screen, with or without the "All questions" link */
  const c = { ...s.faq, ...(items ? { items } : {}), ...(title ? { title } : {}), all: all ? s.faq.all : { ...s.faq.all, href: "" } };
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
          <h2 className="h2">{c.title}</h2>
        </div>
        <div className="faq" ref={box}>
          {c.items.map((x, i) => (
            <details key={i}>
              <summary
                onClick={(e) => {
                  e.preventDefault();
                  const d = e.currentTarget.parentElement as Fold;
                  if (d.open && !d.classList.contains("closing")) close(d);
                  else open(d);
                }}
              >
                {x.q}
                <Icon>
                  <path d="M5 12H19M11.995 19.005V5.005" />
                </Icon>
              </summary>
              <div className="ans">
                {x.a}
                {x.pending && (
                  <>
                    {" "}
                    <span className="ph">{x.pending}</span>.
                  </>
                )}
              </div>
            </details>
          ))}
        </div>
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
          <h2 className="h2">
            <Headline h={c.title} />
          </h2>
          <p className="lead">{c.body}</p>
          <div className="actions">
            {c.cta1.href && (
              <a ref={magnet} className="btn btn--fill btn--lg" {...linkAttrs(appLink(c.cta1.href))}>
                {c.cta1.label}
                <Arrow />
              </a>
            )}
            {c.cta2.href && (
              <a className="btn btn--ghost btn--lg" {...linkAttrs(c.cta2.href)}>
                {c.cta2.label}
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- the empty stall ---------- */

/** The landing page's last screen: the word again from edge to edge, its table empty but for one card */
export function EmptyStall() {
  const { s } = useSite();
  const c = s.end;
  const { cta1, cta2 } = s.hero;
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  return (
    <section className="end">
      <div className="wrap">
        <h2 className="big">{c.title}</h2>
        <p className="under">{c.body}</p>
        <div className="slabs">
          {cta1.href && (
            <a ref={magnet} className="slab" {...linkAttrs(appLink(cta1.href))}>
              {cta1.label}
              <Arrow />
            </a>
          )}
          {cta2.href && (
            <a className="slab slab--line" {...linkAttrs(cta2.href)}>
              {cta2.label}
            </a>
          )}
        </div>
      </div>
      <div className="end__word" aria-hidden="true">
        <WordHead word="basta">
          <span className="paper">{c.card}</span>
        </WordHead>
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
      <CursorCircle />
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
              {/* Instagram and WhatsApp, always shown (owner, 29 Dec 2026); each becomes a link once its address is there: Instagram's
                  in siteContent.ts, WhatsApp's from Diwan */}
              {s.social.length > 0 && (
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
              )}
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
          <div className="ftr__base">
            <span>{c.rights}</span>
            {/* the legal pages stand apart from the columns, on the last line */}
            <span className="ftr__legal">
              {c.legal.map(fix).map((l) => (
                <a key={l.href} {...linkAttrs(l.href)}>
                  {l.label}
                </a>
              ))}
            </span>
            <span>{c.made}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
