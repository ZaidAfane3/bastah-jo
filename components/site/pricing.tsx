"use client";

import { GlowBox } from "@/components/GlowBox";
import { useEffect, useRef } from "react";
import { inLang } from "./sitePages";
import { Icon, useSignedIn } from "@/components/Nav";
import { usePlan } from "@/components/planClient";
import { payPlanHref } from "@/components/planPay";
import { PLAN_NAMES, PLANS_DEFAULT, type PlansSetting } from "@/components/plans";
import { moneyText } from "@/components/moneyText";
import { linkAttrs } from "@/components/siteContent";
import { useSiteLang } from "@/components/useSiteContent";
import { AFTER_FREE, freeOrdersText } from "./freeOrders";
import { PageCta, PageFaq, PageLinks } from "./parts";
import { PlanTable } from "./planTable";
import { PLANS, pointsOf, PRICING_FAQ, PRICING_META, PRICING_WORDS, type PlanIcon } from "./pricingContent";
import "./pricing.css";
import { drawn, markStretch, Stretch } from "@/components/Stretch";

/* The pricing page (/pricing): glass cards over a lavender sky, the middle plan raised (owner, 22 Dec 2026, after the look of
   Pinstack's "cloud glass pricing"; the drawing, clouds and code are our own). The clouds glide in once.
   Words: pricingContent.ts. Prices, limits and which plan has what: `plans`, as Diwan has them now (server/websitePlans.ts).
   Under the cards, the table that compares the plans (planTable.tsx). Styles: pricing.css. */

const icons: Record<PlanIcon, React.ReactNode> = {
  store: <path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5" />,
  box: <path d="M12 3 4 7v10l8 4 8-4V7l-8-4ZM4 7l8 4 8-4M12 11v10" />,
  cash: <path d="M3 6h18v12H3V6ZM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM6 9v.01M18 15v.01" />,
  truck: <path d="M2 6h12v11H2V6ZM14 10h4l4 4v3h-8v-7ZM6.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />,
  chart: <path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6" />,
  tag: <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9ZM7.500 7.500v.01" />,
  cart: <path d="M2 3h3l2.500 12h11L21 7H6M9 20v.01M17 20v.01" />,
  mail: <path d="M3 5h18v14H3V5ZM3 7l9 6 9-6" />,
  globe: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z" />,
  headset: <path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H5a1 1 0 0 1-1-1v-4ZM20 14h-3v5h2a1 1 0 0 0 1-1v-4ZM18 19c0 1.500-2 2-5 2" />,
  setup: <path d="m5 13 4 4L19 7" />,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12h.01" /></>,
  spark: <path d="M11 4c1 4.5 2.500 6 7 7-4.500 1-6 2.500-7 7-1-4.500-2.500-6-7-7 4.500-1 6-2.500 7-7ZM19 16v5M16.500 18.500h5" />,
  trend: <path d="m4 16 5-5 4 4 7-8M15 7h5v5" />,
  file: <path d="M6 3h8l5 5v13H6V3ZM14 3v5h5M9 13h6M9 17h6" />,
};

/** Plays the arrival once, and pauses the floating while the section is off screen. Without it everything simply shows. */
function zcStart(root: HTMLElement): () => void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return () => {};
  root.classList.add("is-waiting", "is-away");
  const arrive = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      arrive.disconnect();
      void root.offsetWidth; // take the starting position before moving
      root.classList.remove("is-waiting");
    },
    { threshold: 0.3 },
  );
  const away = new IntersectionObserver((entries) => {
    root.classList.toggle("is-away", !entries[entries.length - 1]?.isIntersecting);
  });
  arrive.observe(root);
  away.observe(root);
  return () => {
    arrive.disconnect();
    away.disconnect();
    root.classList.remove("is-waiting", "is-away");
  };
}

/** "0%" as two small balloons with the promise beside them, right under the plans so it is seen with the prices
    (owner, 22 Dec 2026) (always read 0 then %, never mirrored) */
function ZeroBalloons() {
  const lang = useSiteLang();
  const w = PRICING_WORDS;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => (root.current ? zcStart(root.current) : undefined), []);
  return (
    <div className="zc" ref={root}>
      <span className="zc-number" role="img" aria-label="0%">
        <span className="zc-balloon zc-zero"><img src="/landing/pricing/balloon-zero.webp" width={476} height={675} alt="" /></span>
        <span className="zc-balloon zc-percent"><img src="/landing/pricing/balloon-percent.webp" width={596} height={639} alt="" /></span>
      </span>
      <p>
        <b className="zc-text">{w.zero.title[lang]}</b>
        <span className="zc-sub">{w.zero.text[lang]}</span>
      </p>
    </div>
  );
}

/** A plan with free first orders: its card with a green sheet behind the glass that carries the offer. The sheet slides up
    once, when the card is seen; without JavaScript, or with less motion asked for, it is simply there. */
function Offer({ text, children }: { text: string; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    // a slow page: the sheet is already on the screen, so it stays rather than vanish and slide in
    const held = el.firstElementChild?.getAnimations().length;
    if (!held && el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add("is-ready");
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        void el.offsetWidth; // take the starting position before moving
        el.classList.add("is-in");
      },
      { threshold: 0.25 },
    );
    seen.observe(el);
    return () => {
      seen.disconnect();
      el.classList.remove("is-ready", "is-in");
    };
  }, []);
  return (
    <div className="pr-offer" ref={root}>
      <div className="pr-offer__sheet">
        <p className="pr-offer__text">{text}</p>
      </div>
      {children}
    </div>
  );
}

/** The sky, the title and the plans: also the page's loading screen (SiteSkeleton.tsx), which is in the page's HTML) */
export function PricingSky({ plans = PLANS_DEFAULT }: { plans?: PlansSetting }) {
  const lang = useSiteLang();
  /* signed in, a button opens the payment page with that plan picked (components/PayPlan.tsx), and the plan he is on
     opens his plan in Settings */
  const signedIn = useSignedIn();
  const mine = usePlan();
  const current = signedIn && mine && !mine.free ? mine.plan : null;
  const goOf = (p: (typeof PLANS)[number]) =>
    !signedIn
      ? { href: inLang("/signup", lang), label: p.go }
      : p.id === current
        ? { href: inLang("/settings#plan", lang), label: w.current }
        : { href: inLang(payPlanHref(p.id), lang), label: p.id === "basic" ? w.goFirst : p.go };
  const w = PRICING_WORDS;
  const counted = (t: string) => freeOrdersText(t, plans.freeOrders);
  return (
    <section className="pr-sky">
      <div className="pr-clouds" aria-hidden="true">
        <i className="pr-cloud pr-cloud--a" />
        <i className="pr-cloud pr-cloud--b" />
        <i className="pr-cloud pr-cloud--c" />
      </div>
      <div className="wrap pr-in">
        <div className="pr-head">
          <span className="pr-pill">{PRICING_META.title[lang]}</span>
          <h1>
            {markStretch(w.title.map((t) => t[lang]), 2).map((t, i) => (
              <span key={i}>{drawn(t)} </span>
            ))}
          </h1>
          <p>{w.lead[lang]}</p>
          <p className="pr-start">{counted(w.start[lang])}</p>
        </div>
        <div className="pr-plans">
          {PLANS.map((p) => {
            const card = (
              <article key={p.id} className={`pr-card${p.main ? " pr-card--main" : ""}`} aria-labelledby={`plan-${p.id}`}>
                <div className="pr-top">
                  <h2 id={`plan-${p.id}`}>{PLAN_NAMES[p.id][lang]}</h2>
                  {p.main && <span className="pr-tag">{w.popular[lang]}</span>}
                </div>
                <p className="pr-price">
                  {p.free && <span className="pr-then">{w.then[lang]} </span>}
                  <b>
                    <bdi dir="ltr">{moneyText(plans.plans[p.id].price)}</bdi>
                  </b>
                  <span>
                    {w.currency[lang]} {w.per[lang]}
                  </span>
                </p>
                <p className="pr-blurb">{counted(p.blurb[lang])}</p>
                <a className={`pr-go gb gb-box dk-press ${p.main ? "gb-main" : "gb-quiet"}`} {...linkAttrs(goOf(p).href)}>
                  {goOf(p).label[lang]}
                  <GlowBox />
                </a>
                <h3>
                  <Stretch>{p.listTitle[lang]}</Stretch>
                </h3>
                <ul>
                  {pointsOf(p, plans).map((x) => (
                    <li key={x.icon}>
                      <Icon>{icons[x.icon]}</Icon>
                      {x.text[lang]}
                    </li>
                  ))}
                </ul>
              </article>
            );
            return p.free ? (
              <Offer key={p.id} text={counted(w.free[lang])}>
                {card}
              </Offer>
            ) : (
              card
            );
          })}
        </div>
        <p className="pr-after">{counted(AFTER_FREE[lang])}</p>
        <ZeroBalloons />
      </div>
    </section>
  );
}

export function PricingPage({ plans }: { plans: PlansSetting }) {
  return (
    <>
      <PricingSky plans={plans} />
      <PlanTable plans={plans} />
      <PageFaq items={PRICING_FAQ} />
      <PageLinks path="/pricing" />
      <PageCta />
    </>
  );
}
