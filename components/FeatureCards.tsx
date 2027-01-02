"use client";

import { useRef } from "react";
import { AI_APP_IDS, AI_APPS, type AiAppId } from "./aiApps";
import { DkIcon } from "./dash/Icon";
import { Receipt } from "./LiveCards";
import { plansWithText } from "./plans";
import { Headline, Shot } from "./Sections";
import { linkAttrs, type FeatureKind } from "./siteContent";
import { Stretch } from "./Stretch";
import { useEntrance } from "./useEntrance";
import { useHomeLink, useSite } from "./useSiteContent";
import "./featureCards.css";

/* The landing page's «منصة واحدة» (components/HomePage.tsx): eight cards, each with a picture of what it says (owner, 2 Jan
   2027). Two blocks of four: a tall card beside a wide one with two small ones under it, then the same turned round. Words in
   components/siteContent.ts (features), styles in ./featureCards.css. The pictures are decorative: the words say the same. */

/** each card's place and look (featureCards.css): tall or wide, words in the middle, words on a dark card */
const LOOK: Record<FeatureKind, string> = {
  design: "tall mid",
  ai: "wide",
  orders: "mid dark",
  payments: "mid",
  reports: "wide",
  invoices: "tall mid dark",
  shipping: "mid",
  marketing: "mid dark",
};
/** the cards whose picture stands above the words */
const PICTURE_FIRST: FeatureKind[] = ["payments", "shipping", "marketing", "ai"];

const AppMark = ({ app }: { app: AiAppId }) => (
  <i>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={AI_APPS[app].mark} alt="" width={32} height={32} loading="lazy" decoding="async" />
  </i>
);

/** Two questions to the AI apps about the store in the reports picture, so the numbers are the same ones */
function Chat() {
  const { s } = useSite();
  return (
    <div className="fc-ai" aria-hidden="true">
      <div className="fc-ai__apps">
        {AI_APP_IDS.map((app) => (
          <AppMark key={app} app={app} />
        ))}
      </div>
      <div className="fc-chat">
        {s.features.chat.map((c, i) => (
          <div key={i}>
            <p>{c.ask}</p>
            <p className="is-answer">
              <AppMark app={AI_APP_IDS[i % AI_APP_IDS.length]} />
              <span>{c.answer}</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* The map: Amman's Third Circle in 3D, one still picture (public/landing/cards/map-*). Its main streets, the circle and the 23
   buildings nearest it come from OpenStreetMap, 98 pieces in all; the other buildings, the trees and the colours are made up. Under 100 pieces a still
   picture needs no credit on it (osmfoundation.org/wiki/Licence/Attribution_Guidelines, "Static images", read 2 Jan 2027), so
   don't draw it again with more of theirs without one. The way between the two pins is drawn over it, in the picture's own
   348 x 250. It is a picture of a delivery, not live tracking: Bastah has none (site/facts.ts FOLLOW_ORDERS). */
const WAY =
  "M57.4 174L107.1 146.7 118.7 141 133.9 133.2 146.3 127.9 150.1 125.8 158.5 121.2 162.4 122.2 166.6 122.8 170.8 123 175.1 122.8 179.2 122.2 183.2 121.2 187.9 119.4 192 117.1 196 113.8 199.1 109.3 200.4 104.6 200.4 102.1 207.4 101 219.7 95.1 238.3 92.5 296.6 85 303.7 85.2";
const MAP_WIDTHS = [360, 720, 1044];
const mapSet = (ext: string) => MAP_WIDTHS.map((w) => `/landing/cards/map-${w}.${ext} ${w}w`).join(", ");

function Delivery() {
  const { s } = useSite();
  const box = useRef<HTMLDivElement>(null);
  useEntrance(box, 2800);
  const sizes = "(max-width: 700px) 100vw, 360px";
  return (
    <div ref={box} className="fc-map" aria-hidden="true">
      <picture>
        <source srcSet={mapSet("avif")} type="image/avif" sizes={sizes} />
        <img src="/landing/cards/map-720.webp" srcSet={mapSet("webp")} sizes={sizes} alt="" width={1044} height={750} loading="lazy" decoding="async" />
      </picture>
      <svg viewBox="0 0 348 250">
        <path className="fc-way" pathLength={1} d={WAY} />
        <path pathLength={1} d={WAY} />
      </svg>
      <span className="fc-pin is-from">
        <i>
          <DkIcon name="store" size={20} />
        </i>
        <b>{s.features.map.from}</b>
      </span>
      <span className="fc-pin is-to">
        <i>
          <DkIcon name="home" size={20} />
        </i>
        <b>{s.features.map.to}</b>
      </span>
    </div>
  );
}

/** A coupon, a cart left behind and a free delivery offer: three things the dashboard's marketing pages do today */
function Offers() {
  const { s } = useSite();
  const o = s.features.offers;
  return (
    <div className="fc-offers" aria-hidden="true">
      <div className="fc-coupon">
        <b>
          {o.coupon}
          <small>{o.couponFor}</small>
        </b>
        <em>10%</em>
      </div>
      <div className="fc-cart">
        <span>
          {["hoodie-sage", "trousers-denim", "cap-sun"].map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p} src={`/landing/cards/${p}.webp`} alt="" width={36} height={36} loading="lazy" decoding="async" />
          ))}
        </span>
        <b>
          {o.cart}
          <small>{o.cartHas}</small>
        </b>
        <u>{o.reminded}</u>
      </div>
      <div className="fc-free">
        <DkIcon name="truck" size={20} />
        <b>{o.free}</b>
        <small>{o.freeFrom}</small>
      </div>
    </div>
  );
}

function Picture({ kind, alt }: { kind: FeatureKind; alt: string }) {
  const { s, lang } = useSite();
  const DASH = { widths: [480, 800, 1200, 1600, 2000], fallback: 1200, sizes: "640px", width: 2880, height: 1800 };
  switch (kind) {
    case "design":
      return (
        <div className="fc-phone">
          <Shot name="store-lamma-m" widths={[300, 500, 700]} fallback={500} sizes="242px" alt={alt} width={700} height={1517} />
        </div>
      );
    case "ai":
      return <Chat />;
    case "orders":
      return (
        <div className="fc-screen">
          <Shot name="dash-orders" alt={alt} {...DASH} />
        </div>
      );
    case "payments":
      return (
        <div className="fc-pay">
          {[...s.payments.logos].reverse().map((l) => (
            <span key={l.src}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.src} alt={l.name} width={l.width} height={l.height} loading="lazy" decoding="async" />
            </span>
          ))}
          <span>{s.payments.cod}</span>
        </div>
      );
    case "reports":
      return (
        <div className="fc-screen">
          <Shot name="dash-reports" alt={alt} {...DASH} />
        </div>
      );
    case "invoices":
      return (
        <div className="fc-receipt">
          <Receipt lang={lang} />
        </div>
      );
    case "shipping":
      return <Delivery />;
    case "marketing":
      return <Offers />;
  }
}

export function Features() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const f = s.features;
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
        <div className="fc-grid">
          {f.items.map((t) => {
            const picture = <Picture kind={t.kind} alt={t.alt} />;
            const first = PICTURE_FIRST.includes(t.kind);
            const body = (
              <>
                {first && picture}
                <div className="fc-words">
                  <h3>
                    <Stretch>{t.title}</Stretch>
                  </h3>
                  <p>{t.body}</p>
                  {t.kind === "ai" && <small>{lang === "ar" ? `في ${plansWithText("claudeConnect", lang)}` : `On ${plansWithText("claudeConnect", lang)}`}</small>}
                </div>
                {!first && picture}
              </>
            );
            const cls = `fc fc--${t.kind} ${LOOK[t.kind]}`;
            return t.href ? (
              <a key={t.kind} className={cls} {...linkAttrs(homeLink(t.href))} data-rv="">
                {body}
              </a>
            ) : (
              <div key={t.kind} className={cls} data-rv="">
                {body}
              </div>
            );
          })}
        </div>
        <p className="fc-start" data-rv="">
          {f.start} <a {...linkAttrs(homeLink(f.startLink.href))}>{f.startLink.label}</a>
        </p>
      </div>
    </section>
  );
}
