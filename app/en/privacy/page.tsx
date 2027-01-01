import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";
import { PageLang } from "@/components/PageLang";

/* Bastah's own privacy policy in English (the Arabic page is app/privacy) */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = legalMeta("privacy", "en");

export default function EnglishPrivacyPage() {
  return (
    <PageLang lang="en">
      <LegalPage kind="privacy" />
    </PageLang>
  );
}
