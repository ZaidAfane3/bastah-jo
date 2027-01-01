import { appJsonLd, JsonLd } from "@/components/jsonLd";
import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { PricingPage } from "@/components/site/pricing";
import { planCards, PRICING_FAQ, PRICING_META } from "@/components/site/pricingContent";
import { websitePlans } from "@/server/websitePlans";

/* a minute, not the other pages' hour: it is built with the code's prices, and shows Diwan's soon after an update */
export const revalidate = 60;
export const metadata = sitePageMeta("/pricing", "en", PRICING_META.title, PRICING_META.description);

export default async function Page() {
  const plans = await websitePlans();
  return (
    <SitePage lang="en" title={PRICING_META.title} description={PRICING_META.description} questions={{ path: "/pricing", items: PRICING_FAQ }}>
      <JsonLd data={appJsonLd("en", plans)} />
      <PricingPage plans={planCards(plans)} />
    </SitePage>
  );
}
