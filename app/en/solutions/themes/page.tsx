import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { ThemesPage } from "@/components/site/themes";
import { THEMES_META } from "@/components/site/themesContent";
import { websitePrices } from "@/server/websitePrices";

export const revalidate = 3600;
export const metadata = sitePageMeta("/solutions/themes", "en", THEMES_META.title, THEMES_META.description);

export default async function Page() {
  return (
    <SitePage lang="en" title={THEMES_META.title} description={THEMES_META.description}>
      <ThemesPage prices={await websitePrices()} />
    </SitePage>
  );
}
