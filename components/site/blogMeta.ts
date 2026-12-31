import type { Metadata } from "next";
import { blogShare, type BlogPost } from "./blogRules";
import { sitePageMeta } from "./SitePage";

/** A blog post's metadata in one language: a website page's (SitePage.tsx), shared as an article with its own cover */
export function blogPostMeta(post: BlogPost, lang: "ar" | "en"): Metadata {
  const m = sitePageMeta(`/blog/${post.slug}`, lang, post.title, post.summary);
  /* the first posts' share pictures are 1200 x 630; an uploaded cover's size is its own */
  const size = post.cover.startsWith("/landing/") ? { width: 1200, height: 630 } : {};
  const images = [{ url: blogShare(post.cover), ...size, alt: post.coverAlt[lang] }];
  return { ...m, openGraph: { ...m.openGraph, type: "article", publishedTime: post.date, images }, twitter: { ...m.twitter, images } };
}
