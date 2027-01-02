"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Nav } from "./Nav";
import { Footer } from "./Sections";
import { LEGAL_DOCS, LEGAL_LOOK, LEGAL_WORDS, readMinutes, type LegalKind } from "./legalContent";
import { LegalText } from "./LegalText";
import { Icon } from "./siteIcon";
import { arCount } from "./arCount";
import { SiteMeta, useSiteLang } from "./useSiteContent";
import "./home.css";
import "./legal.css";
import { dateText } from "./jordanTime";
import { Stretch } from "./Stretch";

/* Bastah's own privacy policy (/privacy) and terms of use (/terms), in the language on screen like the rest of the
   website: an opening picture (a sky in Bastah's purple; owner, 29 Dec 2026, after a design he showed us), for the privacy
   policy its three points in short, then the whole text beside its contents. The words are in components/legalContent.ts,
   the look in legal.css. Everything is on the page without scripts; what moves stands still when less motion is asked for. */

const ShieldIcon = () => <Icon><path d="M12 3 5 5.5V11c0 4.6 2.9 8.2 7 10 4.1-1.8 7-5.4 7-10V5.5L12 3ZM8.8 12l2.3 2.3 4.3-4.5" /></Icon>;
const BagIcon = () => <Icon><path d="M5 8h14l1 12H4L5 8ZM9 10V7a3 3 0 0 1 6 0v3" /></Icon>;
const StoreIcon = () => <Icon><path d="M4 10v10h16V10M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5" /></Icon>;
const CheckIcon = () => <Icon><path d="m5 13 4 4L19 7" /></Icon>;
const LINES = [
  "M12 11C12 15.0294 10.5687 18.9278 7.9615 22",
  "M3.9443 19C5.9121 16.7999 7 13.9517 7 11C7 8.2386 9.2386 6 12 6C12.5833 6 13.162 6.1021 13.7101 6.3015",
  "M16.6359 9.127C16.8764 9.7222 17 10.3581 17 11C17 11.6677 16.9696 12.3351 16.9089 13",
  "M16.166 17C15.6706 18.7475 14.9607 20.427 14.0526 22",
  "M3 11C3 10.581 3.0293 10.1624 3.0876 9.7474",
  "M4.9079 5.459C6.6135 3.2759 9.2296 2 12 2",
  "M16 2.9377C18.7417 4.298 20.6042 6.9584 20.9443 10",
  "M20.8263 14C20.7091 15.0095 20.5327 16.0112 20.2982 17",
];
/* a fingerprint (Keyline Icons "fingerprint-pattern", licenses/keyline-icons-LICENSE.txt), its lines from the middle out: pale,
   and the same ones drawn over them (legal.css lgl-print) */
const PrintIcon = () => (
  <svg className="lgl-print" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g>{LINES.map((d) => <path key={d} d={d} />)}</g>
    <g>{LINES.map((d, i) => <path key={d} d={d} pathLength={1} style={{ "--i": i } as CSSProperties} />)}</g>
  </svg>
);
const STEP_ICONS = [<BagIcon key="0" />, <StoreIcon key="1" />, <ShieldIcon key="2" />];

/* a word written by hand, and the arrow under it */
const Note = ({ at, children }: { at: number; children: string }) => (
  <span className={`lgl-note is-${at}`} aria-hidden="true">
    {children}
    <svg viewBox="0 0 64 44" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5c26-4 46 8 50 33M44 30l9 9 7-11" /></svg>
  </span>
);

function Opening({ kind }: { kind: LegalKind }) {
  const lang = useSiteLang();
  const doc = LEGAL_DOCS[kind];
  /* the date as the rest of Bastah writes it (Gregorian, Latin digits), read as a calendar day so no time zone moves it */
  const updated = <>{`${LEGAL_WORDS.updated[lang]}: `}<time dateTime={doc.updated}>{dateText(doc.updated, lang, "day")}</time></>;
  const min = readMinutes(doc, lang);
  const look = LEGAL_LOOK[kind];
  return (
    <header className={`lgl-open is-${kind}`}>
      <div className="lgl-sky" aria-hidden="true"><i className="lgl-cloud is-a" /><i className="lgl-cloud is-b" /><i className="lgl-cloud is-c" /></div>
      <div className="lgl-title">
        <p className="lgl-small">{look.small[lang]}</p>
        <h1>
          <Stretch>{doc.title[lang]}</Stretch>
        </h1>
        <p className="lgl-hand">{look.line[lang]}</p>
        <p className="lgl-chips"><span>{updated}</span><span>{lang === "ar" ? `قراءة ${arCount(min, { one: "دقيقة", two: "دقيقتين", few: "دقائق", many: "دقيقة" })}` : `${min} min read`}</span></p>
      </div>
      {kind === "privacy" ? (
        <div className="lgl-scene">
          <div className="lgl-around">
            <div className="lgl-glass"><span><PrintIcon /></span><b>{LEGAL_LOOK.privacy.card[lang]}</b></div>
            {LEGAL_LOOK.privacy.notes.map((n, i) => <Note key={i} at={i}>{n[lang]}</Note>)}
          </div>
        </div>
      ) : (
        <div className="lgl-scene" aria-hidden="true">
          {LEGAL_LOOK.terms.notes.map((n, i) => <Note key={i} at={i}>{n[lang]}</Note>)}
          <div className="lgl-paper">
            <div className="lgl-bar"><i /><i /><i /><bdi dir="ltr">bastah.co/terms</bdi></div>
            <div className="lgl-lines">{[46, 100, 92, 96, 70, 100, 88].map((w, i) => <i key={i} style={{ width: `${w}%` }} />)}</div>
            <div className="lgl-stamp"><CheckIcon />{LEGAL_LOOK.terms.stamp[lang]}</div>
          </div>
        </div>
      )}
    </header>
  );
}

/** The privacy policy in three steps: one window that stays while the page scrolls, its words and its glass turning from one
    to the next. On a phone, and with less motion, the three stand one under the other (legal.css). */
function Short() {
  const lang = useSiteLang();
  const look = LEGAL_LOOK.privacy;
  const box = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const part = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      el.style.setProperty("--p", part.toFixed(3));
      setStep(Math.min(look.steps.length - 1, Math.floor(part * look.steps.length)));
    };
    const ask = () => (frame ||= requestAnimationFrame(read));
    read();
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", ask);
      removeEventListener("resize", ask);
    };
  }, [look.steps.length]);
  return (
    <section ref={box} className="lgl-short" aria-labelledby="lgl-short">
      <div className="lgl-stay">
        <h2 id="lgl-short" className="lgl-hand">
          <Stretch>{look.short[lang]}</Stretch>
        </h2>
        <div className="lgl-window">
          {look.steps.map((s, i) => (
            <div key={i} className="lgl-step" data-on={i === step || undefined}>
              <p className="lgl-name">{s.name[lang]}</p>
              <h3>
                <Stretch>{s.title[lang]}</Stretch>
              </h3>
              <p>{s.body[lang]}</p>
              <span className="lgl-cube" aria-hidden="true">{STEP_ICONS[i]}</span>
            </div>
          ))}
          <span className="lgl-meter" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

const two = (i: number) => String(i + 1).padStart(2, "0");

function Details({ kind }: { kind: LegalKind }) {
  const lang = useSiteLang();
  const doc = LEGAL_DOCS[kind];
  const other: LegalKind = kind === "privacy" ? "terms" : "privacy";
  const text = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /* the part being read: the last one whose title has passed the top third of the screen. The dot beside the contents goes
     down with the reading (--at: 3.5 is halfway through the fourth part) */
  const [at, setAt] = useState(0);
  useEffect(() => {
    const parts = [...(text.current?.querySelectorAll("section") ?? [])];
    let asked = 0;
    const read = () => {
      asked = 0;
      const line = innerHeight * 0.35;
      const i = Math.max(0, parts.findLastIndex((p) => p.getBoundingClientRect().top <= line));
      const box = parts[i]?.getBoundingClientRect();
      const done = box && i < parts.length - 1 ? Math.min(1, Math.max(0, (line - box.top) / box.height)) : 0;
      list.current?.style.setProperty("--at", (i + done).toFixed(3));
      setAt(i);
    };
    const ask = () => void (asked ||= requestAnimationFrame(read));
    ask();
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(asked);
      removeEventListener("scroll", ask);
      removeEventListener("resize", ask);
    };
  }, []);
  return (
    <div className="lgl-details">
      <div className="lgl-head">
        <p className="lgl-small">{LEGAL_WORDS.details[lang]}</p>
        <p className="lgl-intro"><LegalText text={doc.intro[lang]} /></p>
        <p className="lgl-draft">{LEGAL_WORDS.draft[lang]}</p>
      </div>
      <nav className="lgl-toc" aria-label={LEGAL_WORDS.contents[lang]}>
        <p className="lgl-small">{LEGAL_WORDS.contents[lang]}</p>
        {/* on a phone the list folds under this line, so the text starts sooner; the list stands beside it, not in it, so
            wider screens show it whatever its state, with no script (legal.css) */}
        <details className="lgl-fold">
          <summary>
            {LEGAL_WORDS.contents[lang]}
            <Icon><path d="M12 5V19M5 12H19" /></Icon>
          </summary>
        </details>
        <ol ref={list} style={{ "--n": doc.sections.length } as React.CSSProperties}>
          {doc.sections.map((s, i) => (
            <li key={i}><a href={`#part-${i + 1}`} aria-current={i === at ? "true" : undefined}><i>{two(i)}</i>{s.title[lang]}</a></li>
          ))}
        </ol>
      </nav>
      <div ref={text} className="lgl-text">
        {doc.sections.map((sec, i) => (
          <section key={i} id={`part-${i + 1}`}>
            <span className="lgl-no" aria-hidden="true">{two(i)}</span>
            <h2>
              <Stretch>{sec.title[lang]}</Stretch>
            </h2>
            {sec.body.map((b, j) =>
              "list" in b ? (
                <ul key={j}>{b.list.map((x, k) => <li key={k}><LegalText text={x[lang]} /></li>)}</ul>
              ) : (
                <p key={j}><LegalText text={b[lang]} /></p>
              ),
            )}
          </section>
        ))}
        <p className="lgl-also">{LEGAL_WORDS.seeAlso[lang]} <LegalText text={`{${other}}`} /></p>
      </div>
    </div>
  );
}

/** The page between the header and the footer; also the loading screen's, as bars (components/site/SiteSkeleton.tsx
    LegalSkeleton) */
export function LegalArticle({ kind }: { kind: LegalKind }) {
  return (
    <div className="lp lp--part">
      <article className="lgl">
        <Opening kind={kind} />
        {kind === "privacy" && <Short />}
        <Details kind={kind} />
      </article>
    </div>
  );
}

/** The whole page: its title and description in the language on screen, the nav, the text and the footer */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const doc = LEGAL_DOCS[kind];
  return (
    <>
      <SiteMeta page={{ title: { en: `Bastah | ${doc.title.en}`, ar: `بسطة | ${doc.title.ar}` }, description: doc.description }} />
      <Nav />
      <main id="main" data-lang-fade>
        <LegalArticle kind={kind} />
      </main>
      <Footer />
    </>
  );
}
