import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";

/* Bastah's own privacy policy in Arabic (components/LegalPage.tsx; the words are in components/legalContent.ts). In English: app/en/privacy. */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = legalMeta("privacy", "ar");

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
