import type { QueryResultRow } from "pg";
import { blogDb } from "@/server/blogPosts";

/* One post of the website's blog as Diwan's list shows it, for the list (route.ts) and for the answer to a save
   ([id]/route.ts), so the row a save answers with is the row the list will show. */

/** The list's query, for the posts `where` picks (none: all of them); the caller adds its order and limit */
export const postRowsSql = (where = "") =>
  `SELECT b.*, b.published_on::text AS day, st.name AS by FROM blog_posts b LEFT JOIN staff st ON st.id = b.updated_by ${where}`;

/** A row of that query as the list sends it */
export const postRow = (r: QueryResultRow) => ({
  id: String(r.id), slug: r.slug,
  titleEn: r.title_en, titleAr: r.title_ar, topicEn: r.topic_en, topicAr: r.topic_ar,
  summaryEn: r.summary_en, summaryAr: r.summary_ar, bodyEn: r.body_en, bodyAr: r.body_ar,
  cover: r.cover, coverAltEn: r.cover_alt_en, coverAltAr: r.cover_alt_ar,
  status: r.status, publishedOn: r.day ?? null, publishedAt: r.published_at, updatedAt: r.updated_at, createdAt: r.created_at, by: r.by,
});

/** One post as the list shows it (null when it is gone) */
export async function onePost(id: string) {
  const { rows } = await (await blogDb()).query(postRowsSql("WHERE b.id = $1"), [id]);
  return rows[0] ? postRow(rows[0]) : null;
}
