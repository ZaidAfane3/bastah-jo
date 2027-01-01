import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";

/* Bastah's own privacy policy in Arabic (components/LegalPage.tsx; the words are in components/legalContent.ts). In English: app/en/privacy. */
export const metadata = legalMeta("privacy", "ar");

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
