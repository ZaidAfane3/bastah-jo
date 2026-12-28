import type { Metadata } from "next";
import { CampaignResults } from "@/components/CampaignResults";

export const metadata: Metadata = {
  title: "بسطة | نتائج الحملات",
  description: "The visits, orders and sales each of your campaigns brought.",
};

export default function CampaignResultsPage() {
  return <CampaignResults />;
}
