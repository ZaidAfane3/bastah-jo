"use client";

import { useEffect, useRef, useState } from "react";
import { LEGAL_WORDS } from "./legalContent";
import { Icon } from "./siteIcon";
import { useSiteLang } from "./useSiteContent";
import "./legal.css";

/* The contents beside the text of Bastah's three legal pages (LegalPage.tsx, UsagePolicy.tsx), and the number of each part.
   The look is in legal.css (.lgl-toc, .lgl-no). */

const two = (i: number) => String(i + 1).padStart(2, "0");

/** A part's number, large and drawn as an outline behind its words */
export const PartNumber = ({ i }: { i: number }) => <span className="lgl-no" aria-hidden="true">{two(i)}</span>;

/** The list of the page's parts, by the id of each part's section */
export function LegalContents({ parts }: { parts: { id: string; title: string }[] }) {
  const lang = useSiteLang();
  const list = useRef<HTMLOListElement>(null);
  const ids = parts.map((p) => p.id).join(" ");
  /* the part being read: the last one whose title has passed the top third of the screen. The dot beside the contents goes
     down with the reading (--at: 3.5 is halfway through the fourth part) */
  const [at, setAt] = useState(0);
  useEffect(() => {
    let asked = 0;
    const read = () => {
      asked = 0;
      const tops = ids.split(" ").map((id) => document.getElementById(id)?.getBoundingClientRect());
      const line = innerHeight * 0.35;
      const i = Math.max(0, tops.findLastIndex((r) => !!r && r.top <= line));
      const box = tops[i];
      const done = box && i < tops.length - 1 ? Math.min(1, Math.max(0, (line - box.top) / box.height)) : 0;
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
  }, [ids]);
  return (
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
      <ol ref={list} style={{ "--n": parts.length } as React.CSSProperties}>
        {parts.map((p, i) => (
          <li key={p.id}><a href={`#${p.id}`} aria-current={i === at ? "true" : undefined}><i>{two(i)}</i>{p.title}</a></li>
        ))}
      </ol>
    </nav>
  );
}
