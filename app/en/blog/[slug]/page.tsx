import { notFound } from "next/navigation";
import { blogPostJsonLd, JsonLd } from "@/components/jsonLd";
import { SitePage } from "@/components/site/SitePage";
import { BlogPostPage } from "@/components/site/blog";
import { readTime } from "@/components/site/blogContent";
import { blogPostMeta } from "@/components/site/blogMeta";
import { liveCards, livePost } from "@/server/blogPosts";

/* the posts are written in Diwan (server/blogPosts.ts): read on each visit, from the copy the server keeps for a minute.
   An address with no live post (never written, hidden, or a draft) is "not found". */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const post = await livePost((await params).slug);
  return post ? blogPostMeta(post, "en") : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const post = await livePost((await params).slug);
  if (!post) notFound();
  const others = (await liveCards()).filter((p) => p.slug !== post.slug).slice(0, 2);
  return (
    <SitePage lang="en" title={post.title} description={post.summary}>
      <JsonLd data={blogPostJsonLd(post, "en")} />
      <BlogPostPage post={post} minutes={readTime(post.body)} others={others} />
    </SitePage>
  );
}
