import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { SolutionsPage } from "@/components/site/solutions";
import { SOLUTIONS_PAGE } from "@/components/site/solutionsContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/solutions", "en", SOLUTIONS_PAGE.title, SOLUTIONS_PAGE.description);

export default function Page() {
  return (
    <SitePage lang="en" title={SOLUTIONS_PAGE.title} description={SOLUTIONS_PAGE.description}>
      <SolutionsPage />
    </SitePage>
  );
}
