import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { BlogPage } from "@/components/site/blog";
import { BLOG_META } from "@/components/site/blogContent";
import { liveCards } from "@/server/blogPosts";

/* the posts are written in Diwan (server/blogPosts.ts): read on each visit, from the copy the server keeps for a minute */
export const dynamic = "force-dynamic";
export const metadata = sitePageMeta("/blog", "en", BLOG_META.title, BLOG_META.description);

export default async function Page() {
  return (
    <SitePage lang="en" title={BLOG_META.title} description={BLOG_META.description}>
      <BlogPage posts={await liveCards()} />
    </SitePage>
  );
}
