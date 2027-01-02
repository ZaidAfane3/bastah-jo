import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";
import { PageLang } from "@/components/PageLang";

/* Bastah's own terms in English (the Arabic page is app/terms) */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = legalMeta("terms", "en");

export default function EnglishTermsPage() {
  return (
    <PageLang lang="en">
      <LegalPage kind="terms" />
    </PageLang>
  );
}
