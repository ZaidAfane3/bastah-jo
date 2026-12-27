import { AgentButton } from "@/components/AgentButton";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { SiteMeta } from "@/components/useSiteContent";
import { homeJsonLd, JsonLd } from "@/components/jsonLd";
import { ClaudeSeed } from "@/components/ClaudeSeed";
import { SupportSeed } from "@/components/SupportSeed";
import { PageLang } from "@/components/PageLang";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { Nav } from "@/components/Nav";
import { Hero } from "@/components/Hero";
import { Experience, Faq, Features, FinalCta, Footer, Industries, Payments, Reveals, Themes, Trust } from "@/components/Sections";
import "@/components/home.css";

/* Bastah's landing page, at / in Arabic and at /en in English (app/page.tsx, app/en/page.tsx): the redesign approved on
   6 Dec 2026, drawn by the site's own components (Nav, Hero, Sections) with their words in components/siteContent.ts
   and their styles in components/home.css, every rule of which stays inside .lp so the rest of the app looks as
   before. Both addresses carry the same page; /en opens in English whatever language the visitor chose before
   (components/PageLang.tsx), so search engines see each language at an address of its own. /en is drawn in English
   already on the server, its structured data too, so a crawler that runs no scripts reads it in English. */

/* what staff set in Diwan that the website's pages draw from the start: support's contact (also for the structured data;
   components/SupportSeed.tsx), so a visitor never sees an older copy first, and the "Bastah in Claude" switch
   (components/ClaudeSeed.tsx). Saving either in Diwan rebuilds the pages at once (app/api/diwan/settings); a page still
   asks the browser's way too, so a change reaches pages already open. */
export async function siteSeeds() {
  /* while the app is built there is no database: no contact is handed down (the page's links then use the browser's
     copy as before), so the starting one is never shown as if it were Diwan's, and the switch is off. The same when they
     can't be read. */
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return { contact: null, claude: false };
  try {
    const { readSetting } = await import("@/server/settings");
    const [contact, claude] = await Promise.all([readSetting("support_contact"), readSetting("claude_connect")]);
    return { contact, claude: claude.on };
  } catch {
    return { contact: null, claude: false };
  }
}

export async function HomePage({ lang }: { lang?: "en" }) {
  const { contact, claude } = await siteSeeds();
  const email = contact?.email ?? SETTING_DEFAULTS.support_contact.email;
  const page = (
    <SupportSeed value={contact}><ClaudeSeed on={claude}>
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
          <Trust />
          <Faq />
          <FinalCta />
        </main>
        <Footer />
        <AgentButton />
        <Reveals />
      </div>
    </ClaudeSeed></SupportSeed>
  );
  return lang ? <PageLang lang={lang}>{page}</PageLang> : page;
}

/* each language's address names the other (hreflang), so a search engine shows the right one; x-default: Arabic */
export const HOME_LANGUAGES = { ar: "/", en: "/en", "x-default": "/" };
