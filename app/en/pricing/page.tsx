import { appJsonLd, JsonLd } from "@/components/jsonLd";
import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { PricingPage } from "@/components/site/pricing";
import { PRICING_FAQ, PRICING_META } from "@/components/site/pricingContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/pricing", "en", PRICING_META.title, PRICING_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={PRICING_META.title} description={PRICING_META.description} questions={{ path: "/pricing", items: PRICING_FAQ }}>
      <JsonLd data={appJsonLd("en")} />
      <PricingPage />
    </SitePage>
  );
}
