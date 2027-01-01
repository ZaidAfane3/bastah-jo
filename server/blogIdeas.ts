import type { Pool, QueryResultRow } from "pg";
import { BLOG_SLUG } from "@/components/site/blogRules";
import { blogDb, cleanPost, type BlogInput } from "./blogPosts";
import { plainParams } from "./crypto";
import { searchReport } from "./searchConsole";
import { blogWriterReady, suggestTitles, writeArticle, type BlogIdeaDraft, type Spent } from "./blogWriter";

/* The blog's suggestions (Diwan > Website blog, "Suggested by Claude"), the owner's way (1 Jan 2027): every week Claude
   suggests 5 titles; staff approve the ones worth writing and decline the rest; an approved title is written by Claude as a
   whole article in both languages, which becomes a blog post "Awaiting review" with no cover. Staff read it, edit it, add
   a cover and publish it, or decline it, in the blog as any post. Nothing is published by Claude.

   The titles come by themselves once a week (kickBlogIdeas, a look every hour) and whenever staff ask. The daily limits
   keep the spending small whatever is pressed: TITLES_A_DAY suggestions and ARTICLES_A_DAY articles. Each call is kept in
   blog_idea_runs with its tokens. Without ANTHROPIC_API_KEY nothing runs and Diwan says how to set it. */

export const TITLES_A_DAY = 3;
export const ARTICLES_A_DAY = 5;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** A writing left this long (the server stopped meanwhile) has failed: approving it again retries */
const WRITING_MS = 30 * 60 * 1000;

export type IdeaStatus = "suggested" | "writing" | "written" | "declined" | "failed";
export type BlogIdea = {
  id: string;
  titleEn: string;
  titleAr: string;
  keyword: string;
  angleEn: string;
  angleAr: string;
  status: IdeaStatus;
  postId: string | null;
  problem: string;
  createdAt: string;
};
export type BlogIdeas = {
  ready: boolean;
  ideas: BlogIdea[];
  /** when the next suggestions come by themselves, or null (not set up, or due now) */
  nextAt: string | null;
  left: { titles: number; articles: number };
};

const ideaOf = (r: QueryResultRow): BlogIdea => ({
  id: String(r.id),
  titleEn: r.title_en,
  titleAr: r.title_ar,
  keyword: r.keyword,
  angleEn: r.angle_en,
  angleAr: r.angle_ar,
  status: r.status,
  postId: r.post_id ? String(r.post_id) : null,
  problem: r.problem,
  createdAt: new Date(r.created_at).toISOString(),
});

async function runsToday(pool: Pool, kind: "titles" | "article"): Promise<number> {
  const { rows } = await pool.query(`SELECT count(*)::int AS n FROM blog_idea_runs WHERE kind = $1 AND at > now() - interval '24 hours'`, [kind]);
  return rows[0].n;
}

async function noteRun(pool: Pool, kind: "titles" | "article", ok: boolean, auto: boolean, spent: Spent, problem = ""): Promise<void> {
  await pool.query(`INSERT INTO blog_idea_runs (kind, ok, auto, tokens_in, tokens_out, problem) VALUES ($1, $2, $3, $4, $5, $6)`, [kind, ok, auto, spent.input, spent.output, problem.slice(0, 300)]);
}

async function lastTitlesAt(pool: Pool): Promise<number | null> {
  const { rows } = await pool.query(`SELECT max(at) AS at FROM blog_idea_runs WHERE kind = 'titles' AND ok`);
  return rows[0]?.at ? new Date(rows[0].at).getTime() : null;
}

/** The ideas of the last 90 days, those waiting for staff first */
export async function listIdeas(): Promise<BlogIdeas> {
  const pool = await blogDb();
  await pool.query(`UPDATE blog_ideas SET status = 'failed', problem = 'stopped before the article was written' WHERE status = 'writing' AND decided_at < now() - ($1 || ' milliseconds')::interval`, [String(WRITING_MS)]);
  const { rows } = await pool.query(
    `SELECT * FROM blog_ideas WHERE created_at > now() - interval '90 days' OR status IN ('suggested', 'writing')
     ORDER BY CASE status WHEN 'writing' THEN 0 WHEN 'suggested' THEN 1 WHEN 'failed' THEN 2 WHEN 'written' THEN 3 ELSE 4 END, created_at DESC, id LIMIT 200`,
  );
  const ready = blogWriterReady();
  const last = await lastTitlesAt(pool);
  return {
    ready,
    ideas: rows.map(ideaOf),
    nextAt: ready && last ? new Date(last + WEEK_MS).toISOString() : null,
    left: { titles: Math.max(0, TITLES_A_DAY - (await runsToday(pool, "titles"))), articles: Math.max(0, ARTICLES_A_DAY - (await runsToday(pool, "article"))) },
  };
}

export type SuggestResult = "ok" | "off" | "limit" | "busy" | "failed";

/** Asks Claude for 5 new titles. `auto`: the weekly run. One at a time (a lock); never throws. */
export async function suggestIdeas(auto: boolean): Promise<SuggestResult> {
  if (!blogWriterReady()) return "off";
  const pool = await blogDb();
  const c = await pool.connect();
  try {
    const got = await c.query(`SELECT pg_try_advisory_lock(hashtextextended('blog-ideas', 0)) AS ok`);
    if (!got.rows[0].ok) return "busy";
    try {
      if ((await runsToday(pool, "titles")) >= TITLES_A_DAY) return "limit";
      const { rows } = await pool.query(
        `(SELECT title_en AS t FROM blog_posts) UNION ALL (SELECT title_en FROM blog_ideas ORDER BY created_at DESC LIMIT 200)`,
      );
      const report = await searchReport(30);
      const searches = report.ready && !report.problem ? report.queries.slice(0, 25).map((q) => q.key) : [];
      const r = await suggestTitles({ taken: rows.map((x) => String(x.t)), searches });
      await noteRun(pool, "titles", r.ok, auto, r.spent, r.ok ? "" : r.problem);
      if (!r.ok) {
        console.error("[blog ideas] titles", r.problem);
        return "failed";
      }
      for (const i of r.value) {
        const clean = ideaClean(i);
        if (!clean) continue;
        await pool.query(`INSERT INTO blog_ideas (title_en, title_ar, keyword, angle_en, angle_ar) VALUES ($1, $2, $3, $4, $5)`, plainParams([clean.titleEn, clean.titleAr, clean.keyword, clean.angleEn, clean.angleAr]));
      }
      return "ok";
    } finally {
      await c.query(`SELECT pg_advisory_unlock(hashtextextended('blog-ideas', 0))`);
    }
  } catch (e) {
    console.error("[blog ideas] titles", e);
    return "failed";
  } finally {
    c.release();
  }
}

const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** A suggested idea with its words cut to size, or null without both titles */
export function ideaClean(i: BlogIdeaDraft): BlogIdeaDraft | null {
  const out = { titleEn: line(i.titleEn, 120), titleAr: line(i.titleAr, 120), keyword: line(i.keyword, 120), angleEn: line(i.angleEn, 300), angleAr: line(i.angleAr, 300) };
  return out.titleEn && out.titleAr ? out : null;
}

export type ApproveResult = "ok" | "off" | "limit" | "gone";

/** Staff approved an idea: Claude writes its article (in the background; the idea shows "writing" meanwhile). A failed one
    can be approved again. */
export async function approveIdea(id: string, staffId: string): Promise<ApproveResult> {
  if (!blogWriterReady()) return "off";
  const pool = await blogDb();
  if ((await runsToday(pool, "article")) + (await writingNow(pool)) >= ARTICLES_A_DAY) return "limit";
  const { rows } = await pool.query(
    `UPDATE blog_ideas SET status = 'writing', problem = '', decided_by = $2, decided_at = now()
     WHERE id = $1 AND status IN ('suggested', 'failed') RETURNING *`,
    [id, staffId],
  );
  if (!rows[0]) return "gone";
  void writeIdea(pool, ideaOf(rows[0]), staffId);
  return "ok";
}

async function writingNow(pool: Pool): Promise<number> {
  const { rows } = await pool.query(`SELECT count(*)::int AS n FROM blog_ideas WHERE status = 'writing'`);
  return rows[0].n;
}

/** Declines a suggested (or failed) idea */
export async function declineIdea(id: string, staffId: string): Promise<boolean> {
  const pool = await blogDb();
  const { rowCount } = await pool.query(`UPDATE blog_ideas SET status = 'declined', decided_by = $2, decided_at = now() WHERE id = $1 AND status IN ('suggested', 'failed')`, [id, staffId]);
  return !!rowCount;
}

/** Writes the article and keeps it as a post awaiting review. Never throws. */
export async function writeIdea(pool: Pool, idea: BlogIdea, staffId: string): Promise<void> {
  try {
    const r = await writeArticle(idea);
    await noteRun(pool, "article", r.ok, false, r.spent, r.ok ? "" : r.problem);
    if (!r.ok) {
      await pool.query(`UPDATE blog_ideas SET status = 'failed', problem = $2 WHERE id = $1`, [idea.id, r.problem.slice(0, 300)]);
      return;
    }
    const a = r.value;
    const slug = slugOf(a.slug) || slugOf(a.titleEn);
    const p = cleanPost({ ...a, slug: BLOG_SLUG.test(slug) ? slug : `idea-${idea.id}`, cover: "" });
    if ("bad" in p) {
      await pool.query(`UPDATE blog_ideas SET status = 'failed', problem = $2 WHERE id = $1`, [idea.id, `the article came without ${p.bad}`]);
      return;
    }
    const postId = await insertReview(pool, p as BlogInput, staffId);
    await pool.query(`UPDATE blog_ideas SET status = 'written', post_id = $2, written_at = now() WHERE id = $1`, [idea.id, postId]);
  } catch (e) {
    console.error("[blog ideas] article", e);
    await pool.query(`UPDATE blog_ideas SET status = 'failed', problem = 'the article could not be saved' WHERE id = $1`, [idea.id]).catch(() => {});
  }
}

/** Words made into a blog address: small letters, digits and single dashes, at most 50 long */
export const slugOf = (v: string): string =>
  v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "");

/** The article as a blog post awaiting review, at its address or the first free one after it (-2, -3…) */
async function insertReview(pool: Pool, p: BlogInput, staffId: string): Promise<string> {
  for (let n = 1; n < 20; n++) {
    const slug = n === 1 ? p.slug : `${p.slug.slice(0, 57)}-${n}`;
    const { rows } = await pool.query(
      `INSERT INTO blog_posts (slug, title_en, title_ar, topic_en, topic_ar, summary_en, summary_ar, body_en, body_ar, cover, cover_alt_en, cover_alt_ar, status, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '', $10, $11, 'review', $12, $12)
       ON CONFLICT (slug) DO NOTHING RETURNING id`,
      plainParams([slug, p.titleEn, p.titleAr, p.topicEn ?? "", p.topicAr ?? "", p.summaryEn ?? "", p.summaryAr ?? "", p.bodyEn ?? "", p.bodyAr ?? "", p.coverAltEn ?? "", p.coverAltAr ?? "", staffId]),
    );
    if (rows[0]) return String(rows[0].id);
  }
  throw new Error("no free address");
}

/* ---------------- the weekly suggestions ---------------- */

const g = globalThis as typeof globalThis & { bastahBlogIdeas?: { timer: ReturnType<typeof setInterval> | null; running: boolean } };

/** Once the week since the last suggestions is over, asks for new ones. */
export async function weeklyIdeas(now = Date.now()): Promise<SuggestResult | "not yet"> {
  if (!blogWriterReady()) return "off";
  const pool = await blogDb();
  const last = await lastTitlesAt(pool);
  if (last !== null && now - last < WEEK_MS) return "not yet";
  /* a failed weekly try waits a day before the next, so a broken key doesn't ask every hour */
  const { rows } = await pool.query(`SELECT 1 FROM blog_idea_runs WHERE kind = 'titles' AND auto AND NOT ok AND at > now() - interval '24 hours' LIMIT 1`);
  if (rows[0]) return "not yet";
  return suggestIdeas(true);
}

/** Started with the server (instrumentation.ts): a look every hour */
export function kickBlogIdeas(): void {
  const loop = (g.bastahBlogIdeas ??= { timer: null, running: false });
  if (loop.timer) return;
  const run = async () => {
    if (loop.running) return;
    loop.running = true;
    try {
      await weeklyIdeas();
    } catch (e) {
      console.error("[blog ideas] weekly", e);
    } finally {
      loop.running = false;
    }
  };
  void run();
  loop.timer = setInterval(() => void run(), 60 * 60 * 1000);
}
