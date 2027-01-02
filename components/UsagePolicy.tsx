"use client";

import { useId, useRef } from "react";
import { Nav } from "./Nav";
import { Footer } from "./Sections";
import { dateText } from "./jordanTime";
import { LEGAL_WORDS } from "./legalContent";
import { LegalContents, PartNumber } from "./LegalContents";
import { LegalText } from "./LegalText";
import { Stretch } from "./Stretch";
import { Mark, OFF_ART, SIGN_ART, STALL_ART, STEP_ART } from "./usageArt";
import { USAGE_POLICY as P } from "./usagePolicyContent";
import { useEntrance } from "./useEntrance";
import { brandLast } from "./site/pageTitles";
import { SiteMeta, useSiteLang } from "./useSiteContent";
import "./home.css";
import "./usagePolicy.css";

/* Bastah's usage policy (/usage-policy), in the language on screen: a page of its own look among the legal ones (owner,
   1 Jan 2027). It is drawn as the thing Bastah is named after, a market stall: the title stands under the awning and the
   goods on the table, the first rule is on the cloth, what can't be sold is set aside behind a rope, the rules for a store
   are signs on a line, and a report walks a short path. Its parts are numbered beside contents that follow the reading,
   as on the other two legal pages (LegalContents.tsx). Every rule is plain text; the drawings (usageArt.tsx) only
   decorate. What moves does so once, as it comes into view, and not at all when less motion is asked for. */

/** The stall's awning: stripes of one size at any width */
function Awning() {
  const id = useId();
  return (
    <svg className="up-awning" aria-hidden="true">
      <defs>
        <pattern id={id} width="96" height="96" patternUnits="userSpaceOnUse">
          <path className="l" d="M0-2h48v72a24 24 0 0 1-48 0Z" />
          <path className="w" d="M48-2h48v72a24 24 0 0 1-48 0Z" />
        </pattern>
      </defs>
      <rect width="100%" height="96" fill={`url(#${id})`} />
    </svg>
  );
}

/** The cloth's cross-stitch hem */
function Hem() {
  const id = useId();
  return (
    <svg className="up-hem" aria-hidden="true">
      <defs>
        <pattern id={id} width="24" height="20" patternUnits="userSpaceOnUse">
          <path d="M10.5 1h3v3h-3zM7.5 4h3v3h-3zM13.5 4h3v3h-3zM4.5 7h3v3h-3zM10.5 7h3v3h-3zM16.5 7h3v3h-3zM7.5 10h3v3h-3zM13.5 10h3v3h-3zM10.5 13h3v3h-3zM0 7h1.5v3H0zM22.5 7H24v3h-1.5z" />
        </pattern>
      </defs>
      <rect width="100%" height="20" fill={`url(#${id})`} />
    </svg>
  );
}

function Stall() {
  const lang = useSiteLang();
  return (
    <header className="up-open">
      <div className="up-stall">
        <Awning />
        <div className="up-inside">
          <h1><Stretch>{P.title[lang]}</Stretch></h1>
          <p className="up-hand">{P.line[lang]}</p>
          <p className="up-intro"><LegalText text={P.intro[lang]} /></p>
          <p className="up-date">{`${LEGAL_WORDS.updated[lang]}: `}<time dateTime={P.updated}>{dateText(P.updated, lang, "day")}</time></p>
          <div className="up-goods" aria-hidden="true">{Object.entries(STALL_ART).map(([k, art]) => <span key={k}>{art}</span>)}</div>
        </div>
        <div className="up-table" aria-hidden="true" />
        <section className="up-cloth" id="sell" aria-labelledby="up-sell">
          <h2 id="up-sell"><Stretch>{P.sell.title[lang]}</Stretch></h2>
          <p>{P.sell.rule[lang]}</p>
          <Hem />
        </section>
      </div>
    </header>
  );
}

/** The rope between the stall and what is set aside */
function Rope() {
  const id = useId();
  return (
    <svg className="up-rope" aria-hidden="true">
      <defs>
        <pattern id={id} x="50%" width="180" height="52" patternUnits="userSpaceOnUse">
          <path d="M-90 11q90 44 180 0M90 11q90 44 180 0" />
          <rect className="p" x="86" y="6" width="8" height="44" />
          <circle className="p" cx="90" cy="7" r="6" />
        </pattern>
      </defs>
      <rect width="100%" height="52" fill={`url(#${id})`} stroke="none" />
    </svg>
  );
}

/** Goods set aside: each one's drawing with its mark, its name and what it covers */
function Aside({ kind }: { kind: "banned" | "licence" }) {
  const lang = useSiteLang();
  const part = P.off[kind];
  const ref = useRef<HTMLDivElement>(null);
  useEntrance(ref, 1600);
  return (
    <div ref={ref} className={`up-aside is-${kind}`}>
      <h3><Mark kind={kind} />{part.title[lang]}</h3>
      {"lead" in part && <p className="up-lead">{part.lead[lang]}</p>}
      <ul>
        {part.items.map((x, i) => (
          <li key={x.art} style={{ "--i": i } as React.CSSProperties}>
            <span className="up-thing" aria-hidden="true">{OFF_ART[x.art]}<Mark kind={kind} /></span>
            <div><h4>{x.name[lang]}</h4><p>{x.body[lang]}</p></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Signs() {
  const lang = useSiteLang();
  const ref = useRef<HTMLUListElement>(null);
  useEntrance(ref, 2200);
  return (
    <section className="up-use" id="accounts" aria-labelledby="up-use">
      <PartNumber i={1} />
      <h2 id="up-use"><Stretch>{P.use.title[lang]}</Stretch></h2>
      <ul ref={ref} className="up-signs">
        {P.use.items.map((x, i) => (
          <li key={x.art} style={{ "--i": i } as React.CSSProperties}>
            {SIGN_ART[x.art]}
            <h3>{x.name[lang]}</h3>
            <p>{x.body[lang]}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Report() {
  const lang = useSiteLang();
  const ref = useRef<HTMLDivElement>(null);
  useEntrance(ref, 2400);
  return (
    <section className="up-report" id="report" aria-labelledby="up-report">
      <PartNumber i={2} />
      <h2 id="up-report"><Stretch>{P.report.title[lang]}</Stretch></h2>
      <p className="up-lead">{P.report.lead[lang]}</p>
      <div ref={ref} className="up-path">
        <svg className="up-way" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="M125 50C210-12 290 112 375 50S540-12 625 50s165 62 250 0" /></svg>
        <ol>
          {P.report.steps.map((x) => (
            <li key={x.art}>
              <span className="up-stop" aria-hidden="true">{STEP_ART[x.art]}</span>
              <div><h3>{x.name[lang]}</h3><p>{x.body[lang]}</p></div>
            </li>
          ))}
        </ol>
      </div>
      <p className="up-other"><LegalText text={P.report.other[lang]} /></p>
    </section>
  );
}

/** The page between the header and the footer; also the loading screen's, as bars (components/site/SiteSkeleton.tsx
    LegalSkeleton) */
export function UsageArticle() {
  const lang = useSiteLang();
  return (
    <div className="lp lp--part">
      <article className="up">
        <Stall />
        <div className="up-parts">
          <Rope />
          <div className="up-side">
            <LegalContents parts={[{ id: "off", title: P.off.title[lang] }, { id: "accounts", title: P.use.title[lang] }, { id: "report", title: P.report.title[lang] }, { id: "broken", title: P.broken.title[lang] }, { id: "suspended", title: P.suspended.title[lang] }]} />
          </div>
          <section className="up-off" id="off" aria-labelledby="up-off">
            <PartNumber i={0} />
            <h2 id="up-off"><Stretch>{P.off.title[lang]}</Stretch></h2>
            <p className="up-lead">{P.off.lead[lang]}</p>
            <Aside kind="banned" />
            <Aside kind="licence" />
          </section>
          <Signs />
          <Report />
          <section className="up-broken" id="broken" aria-labelledby="up-broken">
            <PartNumber i={3} />
            <h2 id="up-broken"><Stretch>{P.broken.title[lang]}</Stretch></h2>
            <div className="up-right"><span aria-hidden="true">{STEP_ART.closed}</span><p>{P.broken.body[lang]}</p></div>
          </section>
          <section className="up-end" id="suspended" aria-labelledby="up-suspended">
            <PartNumber i={4} />
            <h2 id="up-suspended"><Stretch>{P.suspended.title[lang]}</Stretch></h2>
            <p><LegalText text={P.suspended.body[lang]} /></p>
            <p className="up-also">{LEGAL_WORDS.draft[lang]}</p>
            <p className="up-also">{LEGAL_WORDS.seeAlso[lang]} <LegalText text={lang === "ar" ? "{terms}، {privacy}" : "{terms}, {privacy}"} /></p>
          </section>
        </div>
      </article>
    </div>
  );
}

/** The whole page: its title and description in the language on screen, the nav, the policy and the footer */
export function UsagePolicy() {
  return (
    <>
      <SiteMeta page={{ title: { en: brandLast(P.title.en, "en"), ar: brandLast(P.title.ar, "ar") }, description: P.description }} />
      <Nav />
      <main id="main" data-lang-fade>
        <UsageArticle />
      </main>
      <Footer />
    </>
  );
}
