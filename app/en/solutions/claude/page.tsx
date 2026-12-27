import { notFound } from "next/navigation";
import { siteSeeds } from "@/components/HomePage";
import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { ClaudePage } from "@/components/site/claude";
import { CLAUDE_META } from "@/components/site/claudeContent";

/* There only while Diwan's "Bastah in Claude" (claude_connect) is on, so it is drawn on each visit: a kept copy would
   still say "not found" for up to an hour after the switch is turned on or a new version goes up */
export const dynamic = "force-dynamic";
export const metadata = sitePageMeta("/solutions/claude", "en", CLAUDE_META.title, CLAUDE_META.description);

export default async function Page() {
  if (!(await siteSeeds()).claude) notFound();
  return (
    <SitePage lang="en" title={CLAUDE_META.title} description={CLAUDE_META.description}>
      <ClaudePage />
    </SitePage>
  );
}
