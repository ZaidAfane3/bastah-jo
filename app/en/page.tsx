import type { Metadata } from "next";
import { HOME_LANGUAGES, HomePage } from "@/components/HomePage";
import { shareMeta } from "@/components/shareMeta";
import { SITE_DEFAULTS } from "@/components/siteContent";

/* The landing page in English (components/HomePage.tsx). See app/page.tsx for why it is made again hourly. */
export const revalidate = 3600;

const title = SITE_DEFAULTS.seo.title.en;
const description = SITE_DEFAULTS.seo.description.en;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/en", languages: HOME_LANGUAGES },
  ...shareMeta({
    title,
    description,
    url: "/en",
    siteName: "Bastah",
    locale: "en_US",
  }),
};

export default function EnglishHome() {
  return <HomePage lang="en" />;
}
