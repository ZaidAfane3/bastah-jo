import type { Metadata } from "next";
import { plansSaid } from "./freeOrders";
import { PlansSeed } from "./PlansSeed";
import { faqJsonLd, JsonLd } from "@/components/jsonLd";
import { websitePlans } from "@/server/websitePlans";
import { SupportSeed } from "@/components/SupportSeed";
import { PageLang } from "@/components/PageLang";
import { siteContact } from "@/components/HomePage";
import { Nav } from "@/components/Nav";
import { Footer, Reveals } from "@/components/Sections";
import { shareMeta } from "@/components/shareMeta";
import { sitePageDescription, sitePageTitle } from "./pageTitles";
import { SitePageHead } from "./SitePageHead";
import { enPath, pageLanguages } from "./sitePages";
import "@/components/home.css";

/* The frame of every page of Bastah's website beside the landing page (components/site/sitePages.ts lists them): the
   landing page's nav and footer, its styles (components/home.css, all inside .lp) and what it draws from Diwan from the
   start (HomePage.tsx siteContact), around the page's own sections. `lang="en"` for the English twin under /en: drawn in
   English from the server on, without changing the visitor's saved choice (components/PageLang.tsx), like /en itself.
   `questions`: the ones the page shows, for its structured data. The number of free orders and the price plans start at are Diwan's (./freeOrders.ts). */

type Bi = { en: string; ar: string };

export async function SitePage({ lang, title, description, questions, children }: { lang?: "en"; title: Bi; description: Bi; questions?: { path: string; items: { q: Bi; a: Bi }[] }; children: React.ReactNode }) {
  const [contact, plans] = await Promise.all([siteContact(), websitePlans()]);
  const said = plansSaid(plans);
  const page = (
    <SupportSeed value={contact}>
      {questions && <JsonLd data={faqJsonLd(questions.items, questions.path, lang ?? "ar", said)} />}
      <SitePageHead name={title} description={description} />
      <div className="lp lp--page">
        <Nav />
        <main id="main" data-lang-fade>
          <PlansSeed value={said}>{children}</PlansSeed>
        </main>
        <Footer />
        <Reveals />
      </div>
    </SupportSeed>
  );
  return lang ? <PageLang lang={lang}>{page}</PageLang> : page;
}

/** A page's metadata in one language: its title and description (pageTitles.ts), its own address as the one to keep, its language twin,
    and the card shown when it is shared */
export function sitePageMeta(path: string, lang: "ar" | "en", title: Bi, description: Bi): Metadata {
  const t = sitePageTitle(path, title, lang);
  const d = sitePageDescription(path, description)[lang];
  const url = lang === "en" ? enPath(path) : path;
  return {
    title: t,
    description: d,
    alternates: { canonical: url, languages: pageLanguages(path) },
    ...shareMeta({ title: t, description: d, url, ...(lang === "en" ? { siteName: "Bastah", locale: "en_US" as const } : {}) }),
  };
}
