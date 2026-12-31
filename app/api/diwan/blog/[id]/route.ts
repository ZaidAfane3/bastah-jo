import type { NextRequest } from "next/server";
import { BLOG_NEXT, BLOG_STATUSES, type BlogStatus } from "@/components/site/blogRules";
import { answer, readJson } from "@/server/auth";
import { adoptPlatformMedia } from "@/server/media";
import { BLOG_COLUMNS, blogDb, cleanPost, forgetLivePosts, LIVE_NEEDS, publishDay, type BlogInput } from "@/server/blogPosts";
import { changedMeanwhile, sameFields } from "@/server/sameSetting";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { plainParams } from "@/server/crypto";
import { onePost } from "../rows";

export const dynamic = "force-dynamic";

/* the words, and the ones the form was filled from with them */
const MAX = 400_000;
const idOk = (id: string) => /^\d{1,15}$/.test(id);

/* One post. PATCH changes only what is sent: its words, address (slug), cover, and/or { status } (the next step, as
   components/site/blogRules.ts BLOG_NEXT allows). Going live, and an edit of one that is live, needs every field of
   LIVE_NEEDS. The first time a post goes live it gets today's date (Jordan), the one the website shows. `was`: the words
   the form was filled from. Answers "ok", "bad" with the field, "missing", "taken", "step", "not-ready" with the field,
   "changed" (409, with the row as it is now: another staff member changed it since, and nothing is saved). Going live
   sends `was` too, the post as the list showed it (and `from`, its step there), and is refused the same way; hiding it
   or back to a draft never is. */
export const PATCH = staffRoute("announce", async (req: NextRequest, me, { params }) => {
  if (!idOk(params.id)) return answer({ result: "missing" }, 404);
  const body = await readJson(req, MAX);
  if (!body) return answer({ result: "bad" }, 400);
  const p = cleanPost(body, true);
  if ("bad" in p) return answer({ result: "bad", field: p.bad }, 400);
  let status: BlogStatus | null = null;
  if ("status" in body) {
    status = BLOG_STATUSES.includes(body.status as BlogStatus) ? (body.status as BlogStatus) : null;
    if (!status) return answer({ result: "bad", field: "status" }, 400);
  }
  const keys = Object.keys(p) as (keyof BlogInput)[];
  const pool = await blogDb();

  type Out = { no: "missing" | "step" | "changed" | "same" } | { no: "not-ready"; field: string } | { cur: Record<string, unknown> };
  let out: Out;
  try {
    out = await inTransaction(async (c): Promise<Out> => {
      const cur = (await c.query(`SELECT * FROM blog_posts WHERE id = $1 FOR UPDATE`, [params.id])).rows[0];
      if (!cur) return { no: "missing" };
      const goesLive = status === "live";
      if (status === cur.status) status = null;
      else if (status && !BLOG_NEXT[cur.status as BlogStatus].includes(status)) return { no: "step" };
      const now = Object.fromEntries(Object.entries(BLOG_COLUMNS).map(([k, col]) => [k, cur[col]]));
      /* the same save sent again after a lost answer is already there */
      if ((keys.length || goesLive) && changedMeanwhile(body.was, now)) return { no: keys.length && !status && sameFields(p, now, keys) ? "same" : "changed" };
      if (goesLive && status && changedMeanwhile(body.from, cur.status)) return { no: "changed" };
      if ((status ?? cur.status) === "live" && (status || keys.length)) {
        for (const k of LIVE_NEEDS) if (!String(p[k] ?? cur[BLOG_COLUMNS[k]] ?? "").trim()) return { no: "not-ready", field: k };
      }
      if (!keys.length && !status) return { no: "same" };
      const sets = keys.map((k, i) => `${BLOG_COLUMNS[k]} = $${i + 2}`);
      const values: unknown[] = keys.map((k) => p[k]);
      if (status) {
        values.push(status);
        sets.push(`status = $${values.length + 1}`);
        if (status === "live") {
          values.push(publishDay());
          sets.push(`published_on = COALESCE(published_on, $${values.length + 1}::date)`, `published_at = COALESCE(published_at, now())`);
        }
      }
      values.push(me.id);
      sets.push(`updated_by = $${values.length + 1}`, `updated_at = now()`);
      await c.query(`UPDATE blog_posts SET ${sets.join(", ")} WHERE id = $1`, plainParams([params.id, ...values]));
      return { cur };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return answer({ result: "taken", field: "slug" }, 409);
    throw e;
  }
  if ("no" in out) {
    if (out.no === "missing") return answer({ result: "missing" }, 404);
    if (out.no === "step") return answer({ result: "step" }, 409);
    if (out.no === "not-ready") return answer({ result: "not-ready", field: out.field }, 409);
    return out.no === "changed" ? answer({ result: "changed", row: await onePost(params.id) }, 409) : answer({ result: "ok", row: await onePost(params.id) });
  }
  const { cur } = out;
  if (p.cover) await adoptPlatformMedia(pool, p.cover);
  forgetLivePosts();
  /* both titles, so the staff log names the post in the staff's language even after it is deleted */
  const titles = { titleEn: p.titleEn ?? cur.title_en, titleAr: p.titleAr ?? cur.title_ar };
  if (keys.length) await audit(req, me.id, "blog.edit", { type: "blog", id: params.id }, null, { slug: p.slug ?? cur.slug, ...titles, changed: keys });
  if (status) await audit(req, me.id, "blog.status", { type: "blog", id: params.id }, null, { slug: p.slug ?? cur.slug, ...titles, from: cur.status, to: status });
  return answer({ result: "ok", row: await onePost(params.id) });
});

/** Deletes a post that was never published (one readers or search engines may have seen is hidden instead). Answers
    "ok", "missing", "not-allowed". */
export const DELETE = staffRoute("announce", async (req: NextRequest, me, { params }) => {
  if (!idOk(params.id)) return answer({ result: "missing" }, 404);
  const pool = await blogDb();
  const { rows } = await pool.query(
    `DELETE FROM blog_posts WHERE id = $1 AND status IN ('draft', 'review', 'declined') AND published_at IS NULL RETURNING slug, title_en, title_ar`,
    [params.id],
  );
  if (!rows[0]) {
    const exists = (await pool.query(`SELECT 1 FROM blog_posts WHERE id = $1`, [params.id])).rowCount;
    return answer({ result: exists ? "not-allowed" : "missing" }, exists ? 409 : 404);
  }
  forgetLivePosts();
  await audit(req, me.id, "blog.delete", { type: "blog", id: params.id }, null, { slug: rows[0].slug, title: rows[0].title_en, titleEn: rows[0].title_en, titleAr: rows[0].title_ar });
  return answer({ result: "ok" });
});
