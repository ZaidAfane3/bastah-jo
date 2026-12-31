import type { Pool, QueryResultRow } from "pg";
import { cleanLine, cleanLines } from "@/components/safe";
import { storeToday } from "@/components/jordanTime";
import { BLOG_SEED, readTime } from "@/components/site/blogContent";
import { BLOG_COVER, BLOG_LIMITS, BLOG_SLUG, type BlogCard, type BlogPost } from "@/components/site/blogRules";
import { db } from "./db";

/* The website's blog (/blog, /blog/<slug> and their /en twins), kept in the table blog_posts and written in Diwan's Website
   blog (app/diwan/(console)/blog, app/api/diwan/blog). The rules are in components/site/blogRules.ts.

   The public pages read only the live posts, kept in memory for a minute (the blog changes rarely and every visit would
   otherwise ask the database), and a save in Diwan clears that copy at once (forgetLivePosts): Bastah runs one server, so
   a published post shows on its next visit. */

/** What Diwan's form sends */
export type BlogInput = {
  slug: string;
  titleEn: string; titleAr: string;
  topicEn: string; topicAr: string;
  summaryEn: string; summaryAr: string;
  bodyEn: string; bodyAr: string;
  cover: string;
  coverAltEn: string; coverAltAr: string;
};

/** The columns a BlogInput field is kept in */
export const BLOG_COLUMNS: Record<keyof BlogInput, string> = {
  slug: "slug", titleEn: "title_en", titleAr: "title_ar", topicEn: "topic_en", topicAr: "topic_ar",
  summaryEn: "summary_en", summaryAr: "summary_ar", bodyEn: "body_en", bodyAr: "body_ar",
  cover: "cover", coverAltEn: "cover_alt_en", coverAltAr: "cover_alt_ar",
};

/** Checks a post from Diwan's form. Gives it cleaned, or the name of the first wrong field. With `partial` only the fields
    sent are checked (an edit); a new post needs its address and both titles. */
export function cleanPost(b: Record<string, unknown>, partial = false): Partial<BlogInput> | { bad: string } {
  const out: Partial<BlogInput> = {};
  const has = (k: string) => !partial || k in b;
  if (has("slug")) {
    const slug = typeof b.slug === "string" ? b.slug.trim().toLowerCase() : "";
    if (!BLOG_SLUG.test(slug)) return { bad: "slug" };
    out.slug = slug;
  }
  for (const k of ["titleEn", "titleAr"] as const) {
    if (!has(k)) continue;
    const v = cleanLine(b[k], BLOG_LIMITS.title);
    if (!v) return { bad: k };
    out[k] = v;
  }
  for (const k of ["topicEn", "topicAr"] as const) if (has(k)) out[k] = cleanLine(b[k], BLOG_LIMITS.topic);
  for (const k of ["summaryEn", "summaryAr"] as const) if (has(k)) out[k] = cleanLine(b[k], BLOG_LIMITS.summary);
  for (const k of ["bodyEn", "bodyAr"] as const) if (has(k)) out[k] = cleanLines(b[k], BLOG_LIMITS.body);
  for (const k of ["coverAltEn", "coverAltAr"] as const) if (has(k)) out[k] = cleanLine(b[k], BLOG_LIMITS.coverAlt);
  if (has("cover")) {
    const cover = typeof b.cover === "string" ? b.cover.trim() : "";
    if (cover && !BLOG_COVER.test(cover)) return { bad: "cover" };
    out.cover = cover;
  }
  return out;
}

/** The fields a post must have before it goes live, or stays live after an edit: every word of it in both languages and a
    cover, since search engines and AI apps read all of it */
export const LIVE_NEEDS = ["topicEn", "topicAr", "summaryEn", "summaryAr", "bodyEn", "bodyAr", "cover", "coverAltEn", "coverAltAr"] as const;

/* ---------------- the first posts ---------------- */

const SEEDED = "blog-posts-seeded-1";

/** Gives an empty blog the posts written in the code before Diwan could write them (BLOG_SEED), once for good: a
    database that has had them never gets them again, even if staff hide or rename them. */
export async function seedBlog(pool: Pool): Promise<void> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('blog-seed', 0))`);
    const first = await c.query(`INSERT INTO start_seeds (key) VALUES ($1) ON CONFLICT (key) DO NOTHING`, [SEEDED]);
    if (first.rowCount) {
      const empty = (await c.query(`SELECT 1 FROM blog_posts LIMIT 1`)).rowCount === 0;
      /* the oldest first, so the newest of one day has the highest id and is listed first */
      if (empty) {
        for (const p of [...BLOG_SEED].reverse()) {
          await c.query(
            `INSERT INTO blog_posts (slug, title_en, title_ar, topic_en, topic_ar, summary_en, summary_ar, body_en, body_ar, cover, cover_alt_en, cover_alt_ar, status, published_on, published_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'live', $13, now()) ON CONFLICT (slug) DO NOTHING`,
            [p.slug, p.title.en, p.title.ar, p.topic.en, p.topic.ar, p.summary.en, p.summary.ar, p.body.en, p.body.ar, p.cover, p.coverAlt.en, p.coverAlt.ar, p.date],
          );
        }
      }
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

const g = globalThis as unknown as { bastahBlogSeeded?: Promise<void> };
/** The pool, once the first posts are in (asked once per process; a failure is tried again on the next call) */
export async function blogDb(): Promise<Pool> {
  const pool = await db();
  g.bastahBlogSeeded ??= seedBlog(pool).catch((e) => {
    g.bastahBlogSeeded = undefined;
    throw e;
  });
  await g.bastahBlogSeeded;
  return pool;
}

/* ---------------- what the website shows ---------------- */

const dayOf = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "").slice(0, 10));

/** A row of blog_posts as the website shows it */
export const postOfRow = (r: QueryResultRow): BlogPost => ({
  slug: r.slug,
  title: { en: r.title_en, ar: r.title_ar },
  topic: { en: r.topic_en, ar: r.topic_ar },
  summary: { en: r.summary_en, ar: r.summary_ar },
  body: { en: r.body_en, ar: r.body_ar },
  date: dayOf(r.published_on),
  coverAlt: { en: r.cover_alt_en, ar: r.cover_alt_ar },
  cover: r.cover,
});

const KEEP_MS = 60_000;
const memo = globalThis as unknown as { bastahLivePosts?: { at: number; posts: Promise<BlogPost[]> } };

/** Every live post, the newest first (posts of one day: the last published first) */
export function livePosts(): Promise<BlogPost[]> {
  const kept = memo.bastahLivePosts;
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.posts;
  const posts = blogDb()
    .then((pool) =>
      pool.query(
        `SELECT slug, title_en, title_ar, topic_en, topic_ar, summary_en, summary_ar, body_en, body_ar, cover, cover_alt_en, cover_alt_ar, published_on::text AS published_on
           FROM blog_posts WHERE status = 'live' ORDER BY published_on DESC, published_at DESC, id DESC LIMIT 500`,
      ),
    )
    .then((r) => r.rows.map(postOfRow));
  memo.bastahLivePosts = { at: Date.now(), posts };
  /* a failure is not kept: the next visit asks again */
  posts.catch(() => {
    if (memo.bastahLivePosts?.posts === posts) memo.bastahLivePosts = undefined;
  });
  return posts;
}

/** Forgets the live posts kept in memory: called after every change in Diwan */
export const forgetLivePosts = (): void => {
  memo.bastahLivePosts = undefined;
};

/** The live post at an address, or null */
export const livePost = async (slug: string): Promise<BlogPost | null> => (await livePosts()).find((p) => p.slug === slug) ?? null;

/** A post as the lists show it */
export const cardOf = ({ body, ...card }: BlogPost): BlogCard => ({ ...card, minutes: readTime(body) });

/** Every live post as a card */
export const liveCards = async (): Promise<BlogCard[]> => (await livePosts()).map(cardOf);

/** The addresses of the live posts, for the sitemaps; none when the database can't be read (the rest of the list is
    still served) */
export const livePostPaths = async (): Promise<string[]> =>
  livePosts().then(
    (ps) => ps.map((p) => `/blog/${p.slug}`),
    (e) => {
      console.error("[blog] reading the posts for the sitemap", e);
      return [];
    },
  );

/** Today in Jordan: the day a post first published shows */
export const publishDay = (): string => storeToday();
