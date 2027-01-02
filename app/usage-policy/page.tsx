import { UsagePolicy } from "@/components/UsagePolicy";
import { legalMeta } from "@/components/legalMeta";

/* Bastah's own usage policy in Arabic (components/UsagePolicy.tsx; its words are in components/usagePolicyContent.ts). In
   English: app/en/usage-policy. */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = legalMeta("usage-policy", "ar");

export default function UsagePolicyPage() {
  return <UsagePolicy />;
}
