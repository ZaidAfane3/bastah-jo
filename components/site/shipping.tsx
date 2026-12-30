"use client";

import { useEffect, useMemo } from "react";
import { refreshPublicSettings, shipWords, usePublicSettings, useSettingsHeard } from "@/components/platformPublic";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageFaq, PageHero } from "./parts";
import { SHIPPING } from "./shippingContent";
import { DELIVERY_Q } from "@/components/siteContent";
import { ShipArt, ShotBrowser, SiteRows, TextRow } from "./solutionsAParts";
import { OrderTracking } from "@/components/LiveCards";
import { ShipSignpost } from "./ShipSignpost";
import "./solutions-a.css";

/* The Shipping page (/solutions/shipping, /en/solutions/shipping): the approved mock-up's sections, in its order: the
   top, the orders page in a browser frame, the ways to deliver and an order's statuses, the questions and the closing
   banner. Words in ./shippingContent.ts. Bastah Ship's price and cities: Diwan's live values once loaded. */

export function ShippingPage() {
  const lang = useSiteLang();
  const p = SHIPPING;
  /* the same array while the language stays, so the card's drive isn't restarted by every draw */
  const steps = useMemo(() => p.order.steps.map((x) => x[lang]), [p.order.steps, lang]);
  /* Bastah Ship's price and cities as staff set them in Diwan (platform setting "dukkan_ship"), once this page heard the
     server's answer, as one more sentence of the delivery answer; until then, or with none set, the answer ends without it
     (owner, 30 Dec 2026: no "to confirm" note) */
  const settings = usePublicSettings();
  /* any answer counts, a later one too (the settings are asked again when the tab comes back), so one failed request
     doesn't leave them out for good */
  const live = useSettingsHeard();
  useEffect(() => {
    void refreshPublicSettings();
  }, []);
  const ship = live ? shipWords(settings, lang) : null;
  const price = ship?.price ? (ship.free ? ship.price : `${ship.price} ${p.methods.perOrder[lang]}`) : "";
  const faq = p.faq.map((x) => {
    if (x !== DELIVERY_Q || !price || !ship?.cities.length) return x;
    const now = p.livePrice[lang].replace("{price}", price).replace("{cities}", ship.cities.join(lang === "ar" ? "، " : ", "));
    return { q: x.q, a: { ...x.a, [lang]: `${x.a[lang]} ${now}` } };
  });
  return (
    <>
      <PageHero crumbs={[{ label: p.crumb }]} eyebrow={p.eyebrow} title={p.title} lead={p.lead}>
        <ShipArt />
      </PageHero>
      <ShotBrowser name="dash-orders" alt={p.shotAlt[lang]} />
      <SiteRows>
        <div className="row">
          <TextRow r={p.options} side="r" />
          <div className="row__media" data-rv="l">
            <div className="media-pad">
              <div className="ui" style={{ maxWidth: 440, marginInline: "auto" }}>
                <div className="ui__title">
                  <span>{p.methods.title[lang]}</span>
                </div>
                {/* the three ways to deliver as a signpost picture (owner, 16 Dec 2026: replaces the three rows) */}
                <ShipSignpost ship={p.methods.ship[lang]} price={price || p.methods.priceSoon[lang]} own={p.methods.own[lang]} pickup={p.methods.pickup[lang]} />
              </div>
            </div>
          </div>
        </div>
        <div className="row row--flip">
          <TextRow r={p.tracking} side="l" />
          <div className="row__media" data-rv="r">
            <OrderTracking key={lang} lang={lang} title={p.order.title[lang]} courier={p.order.courier[lang]} order={p.order.number[lang]} arrives={p.order.arrives[lang]} steps={steps} />
          </div>
        </div>
      </SiteRows>
      <PageFaq items={faq} />
      <PageCta />
    </>
  );
}
