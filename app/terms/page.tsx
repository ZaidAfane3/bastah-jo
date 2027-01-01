import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";

/* Bastah's own terms in Arabic (components/LegalPage.tsx; the words are in components/legalContent.ts). In English: app/en/terms. */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = legalMeta("terms", "ar");

export default function TermsPage() {
  return <LegalPage kind="terms" />;
}
