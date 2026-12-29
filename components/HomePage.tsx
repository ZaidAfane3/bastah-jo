import { AgentButton } from "@/components/AgentButton";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { SiteMeta } from "@/components/useSiteContent";
import { homeJsonLd, JsonLd } from "@/components/jsonLd";
import { SupportSeed } from "@/components/SupportSeed";
import { PageLang } from "@/components/PageLang";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { Nav } from "@/components/Nav";
import { Hero } from "@/components/Hero";
import { EmptyStall, Experience, Faq, Features, Footer, Industries, Payments, Prices, Themes, Trust } from "@/components/Sections";
import "@/components/home.css";
import "@/components/stall/stall.css";

/* Bastah's landing page, at / in Arabic and at /en in English (app/page.tsx, app/en/page.tsx): the stall design, a test
   of 30 Dec 2026, drawn by the site's own components (Nav, Hero, Sections, stall/) with their words in
   components/siteContent.ts. Its own styles are in components/stall/stall.css, every rule of which stays inside
   .lp.is-home; what it shares with the website's other pages is in components/home.css. Both addresses carry the same page; /en opens in English whatever language the visitor chose before
   (components/PageLang.tsx), so search engines see each language at an address of its own. /en is drawn in English
   already on the server, its structured data too, so a crawler that runs no scripts reads it in English. */

/* what staff set in Diwan that the website's pages draw from the start: support's contact (also for the structured data;
   components/SupportSeed.tsx), so a visitor never sees an older copy first. Saving it in Diwan rebuilds the pages at once
   (app/api/diwan/settings); a page still asks the browser's way too, so a change reaches pages already open. */
export async function siteContact() {
  /* while the app is built there is no database: no contact is handed down (the page's links then use the browser's
     copy as before), so the starting one is never shown as if it were Diwan's. The same when it can't be read. */
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return null;
  try {
    const { readSetting } = await import("@/server/settings");
    return await readSetting("support_contact");
  } catch {
    return null;
  }
}

export async function HomePage({ lang }: { lang?: "en" }) {
  const contact = await siteContact();
  const email = contact?.email ?? SETTING_DEFAULTS.support_contact.email;
  const page = (
    <SupportSeed value={contact}>
      <JsonLd data={homeJsonLd(email, lang ?? "ar")} />
      <SiteMeta />
      <div className="lp is-home">
        <Nav />
        <main id="main" data-lang-fade>
          <Hero />
          <Payments />
          <Features />
          <Experience />
          <Themes />
          <Industries />
          <Prices />
          <Trust />
          <Faq />
          <EmptyStall />
        </main>
        <Footer />
        <AgentButton />
      </div>
    </SupportSeed>
  );
  return lang ? <PageLang lang={lang}>{page}</PageLang> : page;
}

/* each language's address names the other (hreflang), so a search engine shows the right one; x-default: Arabic */
export const HOME_LANGUAGES = { ar: "/", en: "/en", "x-default": "/" };
