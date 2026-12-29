"use client";

import { Arrow, useAppLink, useMagnetic } from "./Nav";
import { linkAttrs } from "./siteContent";
import { PullStall } from "./stall/PullStall";
import { useSite } from "./useSiteContent";

/* The top of the landing page: the headline, what Bastah does and the two buttons, over the word «بسطة» drawn as the
   stall it means, with goods on its line and the store they make under it (components/stall/PullStall.tsx). */
export function Hero() {
  const { s, lang } = useSite();
  const h = s.hero;
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  return (
    <section className="hero">
      <div className="wrap hero__copy">
        <h1>
          <span>{h.title[0]}</span> <span>{h.title[1]}</span>
        </h1>
        <div>
          <p className="hero__sub">{h.sub}</p>
          <div className="slabs">
            {h.cta1.href && (
              <a ref={magnet} className="slab" {...linkAttrs(appLink(h.cta1.href))}>
                {h.cta1.label}
                <Arrow />
              </a>
            )}
            {h.cta2.href && (
              <a className="slab slab--line" {...linkAttrs(h.cta2.href)}>
                {h.cta2.label}
              </a>
            )}
          </div>
        </div>
      </div>
      <PullStall words={h.stall} lang={lang} />
    </section>
  );
}
