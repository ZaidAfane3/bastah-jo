import { UsagePolicy } from "@/components/UsagePolicy";
import { legalMeta } from "@/components/legalMeta";
import { PageLang } from "@/components/PageLang";

/* Bastah's own usage policy in English (the Arabic page is app/usage-policy) */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = legalMeta("usage-policy", "en");

export default function EnglishUsagePolicyPage() {
  return (
    <PageLang lang="en">
      <UsagePolicy />
    </PageLang>
  );
}
