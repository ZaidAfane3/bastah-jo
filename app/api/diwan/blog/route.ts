import type { NextRequest } from "next/server";
import { answer, readJson } from "@/server/auth";
import { adoptPlatformMedia } from "@/server/media";
import { blogDb, cleanPost, forgetLivePosts } from "@/server/blogPosts";
import { audit, staffRoute } from "@/server/staff";
import { plainParams } from "@/server/crypto";
import { stillThere } from "@/server/onceKey";
import { onePost, postRow, postRowsSql } from "./rows";

export const dynamic = "force-dynamic";

/* The website's blog (/blog, server/blogPosts.ts), run from Diwan's Website blog page (Marketing) */

const MAX = 200_000;

/** Every post: live first, then waiting for review, drafts, hidden and declined; the last changed first */
export const GET = staffRoute("announce", async () => {
  const { rows } = await (await blogDb()).query(
    `${postRowsSql()} ORDER BY CASE b.status WHEN 'live' THEN 0 WHEN 'review' THEN 1 WHEN 'draft' THEN 2 WHEN 'hidden' THEN 3 ELSE 4 END,
       b.published_on DESC NULLS LAST, b.updated_at DESC LIMIT 1000`,
  );
  return answer({ result: "ok", posts: rows.map(postRow) });
});

/** A new post, as a draft: { slug, titleEn, titleAr, topicEn?, …, cover?, coverAltEn?, coverAltAr? }. Answers "ok" with its
    id and row, "bad" with the field, "taken" (another post has the address). */
export const POST = staffRoute("announce", async (req: NextRequest, me) => {
  const body = await readJson(req, MAX);
  if (!body) return answer({ result: "bad" }, 400);
  const p = cleanPost(body);
  if ("bad" in p) return answer({ result: "bad", field: p.bad }, 400);
  const pool = await blogDb();
  const { rows } = await pool.query(
    `INSERT INTO blog_posts (slug, title_en, title_ar, topic_en, topic_ar, summary_en, summary_ar, body_en, body_ar, cover, cover_alt_en, cover_alt_ar, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13)
     ON CONFLICT (slug) DO NOTHING RETURNING id`,
    plainParams([p.slug, p.titleEn, p.titleAr, p.topicEn ?? "", p.topicAr ?? "", p.summaryEn ?? "", p.summaryAr ?? "", p.bodyEn ?? "", p.bodyAr ?? "", p.cover ?? "", p.coverAltEn ?? "", p.coverAltAr ?? "", me.id]),
  );
  if (!rows[0]) return answer({ result: "taken", field: "slug" }, 409);
  const id = String(rows[0].id);
  /* an uploaded cover is the platform's for good (never cleared as unused: server/media.ts) */
  if (p.cover) await adoptPlatformMedia(pool, p.cover);
  forgetLivePosts();
  await audit(req, me.id, "blog.create", { type: "blog", id }, null, { slug: p.slug, title: p.titleEn, titleEn: p.titleEn, titleAr: p.titleAr });
  return answer({ result: "ok", id, row: await onePost(id) });
}, stillThere("blog_posts"));
