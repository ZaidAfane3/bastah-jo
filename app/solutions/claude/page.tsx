import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { ClaudePage } from "@/components/site/claude";
import { CLAUDE_META } from "@/components/site/claudeContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/solutions/claude", "ar", CLAUDE_META.title, CLAUDE_META.description);

export default function Page() {
  return (
    <SitePage title={CLAUDE_META.title} description={CLAUDE_META.description}>
      <ClaudePage />
    </SitePage>
  );
}
