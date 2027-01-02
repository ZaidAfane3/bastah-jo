import type { Metadata } from "next";
import { UsagePolicy } from "@/components/UsagePolicy";
import { shareMeta } from "@/components/shareMeta";
import { USAGE_POLICY } from "@/components/usagePolicyContent";

/* Bastah's own usage policy (components/UsagePolicy.tsx; its words are in components/usagePolicyContent.ts). Sent in Arabic,
   the language every page is first drawn in; the page puts its title in the visitor's language once open. */
const title = `بسطة | ${USAGE_POLICY.title.ar}`;
const description = USAGE_POLICY.description.ar;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/usage-policy" },
  ...shareMeta({ title, description, url: "/usage-policy" }),
};

export default function UsagePolicyPage() {
  return <UsagePolicy />;
}
