import type { Bi } from "./words";

/* The rules of the website's blog (/blog), for Diwan's editor (app/diwan/(console)/blog), its API (app/api/diwan/blog) and
   the public pages alike: no React and no database, so the browser and the server read the same rules. The posts
   themselves are kept in the database (table blog_posts, server/blogPosts.ts) and written in Diwan. */

/** draft → live → hidden, as Diwan's articles for merchants (bastahPageRules.ts). "review" and "declined" are kept for
    drafts written for staff to approve or decline; none is made yet. */
export const BLOG_STATUSES = ["draft", "review", "live", "hidden", "declined"] as const;
export type BlogStatus = (typeof BLOG_STATUSES)[number];
/** Where a post can go from each step */
export const BLOG_NEXT: Record<BlogStatus, BlogStatus[]> = {
  draft: ["live"],
  review: ["live", "declined"],
  live: ["hidden"],
  hidden: ["live", "draft"],
  declined: ["draft"],
};
/** The address after /blog/: small English letters, digits and dashes */
export const BLOG_SLUG = /^[a-z0-9][a-z0-9-]{1,60}$/;
export const BLOG_LIMITS = { title: 120, topic: 40, summary: 240, body: 30_000, coverAlt: 200 };
/** A post's cover: a file staff uploaded (/media/<id>), or one of the first posts' own files under /landing/blog */
export const BLOG_COVER = /^(\/media\/[A-Za-z0-9_-]{24}|\/landing\/blog\/[a-z0-9-]{2,61})$/;

/** A post as the website shows it */
export type BlogPost = {
  slug: string;
  title: Bi;
  /** the small label: what the post is about */
  topic: Bi;
  /** one or two lines: the card, the line under the title, and what search engines show */
  summary: Bi;
  body: Bi;
  /** the day it was published (YYYY-MM-DD, Jordan) */
  date: string;
  /** what the cover shows, for readers who can't see it */
  coverAlt: Bi;
  /** the cover's address, without its size (blogCover, blogShare) */
  cover: string;
};
/** A post as the lists show it, without its text */
export type BlogCard = Omit<BlogPost, "body"> & { minutes: Bi };

const uploaded = (cover: string) => cover.startsWith("/media/");

/** The cover at a width, for the page and the cards. An uploaded one is made smaller by the media route
    (server/mediaSizes.ts); the first posts' have their two files. */
export const blogCover = (cover: string, width: 640 | 1280) => (uploaded(cover) ? `${cover}?w=${width}` : `${cover}-${width}.webp`);
/** The picture shared with a link to the post (Open Graph, the structured data) */
export const blogShare = (cover: string) => (uploaded(cover) ? `${cover}?w=1280` : `${cover}-share.jpg`);
