import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";
import { PageLang } from "@/components/PageLang";

/* Bastah's own terms in English (the Arabic page is app/terms) */
export const metadata = legalMeta("terms", "en");

export default function EnglishTermsPage() {
  return (
    <PageLang lang="en">
      <LegalPage kind="terms" />
    </PageLang>
  );
}
