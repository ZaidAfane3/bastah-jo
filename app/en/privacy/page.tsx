import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";
import { PageLang } from "@/components/PageLang";

/* Bastah's own privacy policy in English (the Arabic page is app/privacy) */
export const metadata = legalMeta("privacy", "en");

export default function EnglishPrivacyPage() {
  return (
    <PageLang lang="en">
      <LegalPage kind="privacy" />
    </PageLang>
  );
}
