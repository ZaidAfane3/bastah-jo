import { LegalPage } from "@/components/LegalPage";
import { legalMeta } from "@/components/legalMeta";

/* Bastah's own terms in Arabic (components/LegalPage.tsx; the words are in components/legalContent.ts). In English: app/en/terms. */
export const metadata = legalMeta("terms", "ar");

export default function TermsPage() {
  return <LegalPage kind="terms" />;
}
