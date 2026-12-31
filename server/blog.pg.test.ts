/* The website's blog written in Diwan (server/blogPosts.ts, app/api/diwan/blog), on a real Postgres: the first posts are
   there once, a draft is published only with all its words and a cover, then shows on the website and in the sitemaps at
   once, and leaves them when hidden; a published post is never deleted. It writes rows, so it runs only with LOCAL_PG=1
   and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_blog_test npx vitest run server/blog.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { BLOG_SEED } from "@/components/site/blogContent";

vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => false,
  sendEmail: async () => undefined,
  sendEmailSoon: () => undefined,
  sendEmailBatch: async () => 200,
}));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const HOST = "localhost:3999";
const PASSWORD = "Blog-test-1!";

describe.skipIf(!ok)("the website's blog, written in Diwan", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  let ipN = 0;
  const req = (path: string, method = "GET", body?: unknown) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.3.0.${++ipN % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const read = async (r: Response) => ({ status: r.status, body: await r.json() });
  const at = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`b${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/"), String(s.rows[0].id), hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);

  it("an empty blog gets the first posts once, live and in their order", async () => {
    const { blogDb, livePosts, seedBlog, forgetLivePosts } = await import("./blogPosts");
    await blogDb();
    await seedBlog(pool);
    forgetLivePosts();
    const live = (await livePosts()).map((p) => p.slug);
    for (const p of BLOG_SEED) expect(live.filter((s) => s === p.slug)).toHaveLength(1);
    /* the first posts keep the order they had in the code */
    const seeded = live.filter((s) => BLOG_SEED.some((p) => p.slug === s));
    expect(seeded).toEqual(BLOG_SEED.map((p) => p.slug).filter((s) => seeded.includes(s)));
  });

  it("a draft goes live only complete, then shows on the website and in both sitemaps; hidden, it leaves them", async () => {
    const list = await import("@/app/api/diwan/blog/route");
    const one = await import("@/app/api/diwan/blog/[id]/route");
    const { livePost } = await import("./blogPosts");
    const { arabicPages, englishPages } = await import("./sitemaps");
    const slug = `post-${++n}`;
    const made = await read(await list.POST(req("/api/diwan/blog", "POST", { slug, titleEn: "A post", titleAr: "مقال" }), at("")));
    expect(made.status).toBe(200);
    const { id } = made.body.row;
    expect(made.body.row.status).toBe("draft");
    const go = async (body: object) => read(await one.PATCH(req(`/api/diwan/blog/${id}`, "PATCH", body), at(id)));
    const row = async () => (await read(await list.GET(req("/api/diwan/blog"), at("")))).body.posts.find((p: { id: string }) => p.id === id);
    const wasOf = (r: Record<string, unknown>) => Object.fromEntries(["slug", "titleEn", "titleAr", "topicEn", "topicAr", "summaryEn", "summaryAr", "bodyEn", "bodyAr", "cover", "coverAltEn", "coverAltAr"].map((k) => [k, r[k]]));

    /* a draft is nowhere on the website */
    expect(await livePost(slug)).toBeNull();
    let r = await go({ status: "live", was: wasOf(await row()), from: "draft" });
    expect(r).toMatchObject({ status: 409, body: { result: "not-ready", field: "topicEn" } });

    /* a cover from anywhere else is refused */
    expect((await go({ cover: "https://elsewhere.example/x.jpg" })).body).toMatchObject({ result: "bad", field: "cover" });
    const words = {
      topicEn: "Tips", topicAr: "نصائح", summaryEn: "One line.", summaryAr: "سطر.", bodyEn: "Text\n\n## Part\n\n- one", bodyAr: "نص\n\n## جزء\n\n- واحد",
      cover: "/landing/blog/busy-season-checklist", coverAltEn: "Clothes", coverAltAr: "ملابس",
    };
    r = await go({ ...words, was: wasOf(await row()) });
    expect(r.status).toBe(200);
    r = await go({ status: "live", was: wasOf(await row()), from: "draft" });
    expect(r.status).toBe(200);
    expect(r.body.row.status).toBe("live");
    expect(r.body.row.publishedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    /* on the website at once, and in both sitemaps */
    const post = await livePost(slug);
    expect(post?.title).toEqual({ en: "A post", ar: "مقال" });
    expect(post?.date).toBe(r.body.row.publishedOn);
    expect(await arabicPages()).toContain(`https://bastah.co/blog/${slug}`);
    expect(await englishPages()).toContain(`https://bastah.co/en/blog/${slug}`);

    /* live, it keeps its words: an edit that empties one is refused */
    expect((await go({ bodyAr: "", was: wasOf(await row()) })).body).toMatchObject({ result: "not-ready", field: "bodyAr" });
    /* an edit from a form filled before another's save goes over nothing */
    const stale = wasOf(await row());
    expect((await go({ summaryEn: "Newer line.", was: stale })).status).toBe(200);
    expect((await go({ summaryEn: "Older line.", was: stale })).body.result).toBe("changed");

    /* a published post is hidden, never deleted, and the step order holds */
    expect((await read(await one.DELETE(req(`/api/diwan/blog/${id}`, "DELETE"), at(id)))).body.result).toBe("not-allowed");
    expect((await go({ status: "draft" })).body.result).toBe("step");
    expect((await go({ status: "hidden" })).status).toBe(200);
    expect(await livePost(slug)).toBeNull();
    expect(await arabicPages()).not.toContain(`https://bastah.co/blog/${slug}`);

    /* shown again, it keeps the day it was first published */
    const again = await go({ status: "live", was: wasOf(await row()), from: "hidden" });
    expect(again.body.row.publishedOn).toBe(r.body.row.publishedOn);

    /* every change is in the staff log */
    const log = await pool.query(`SELECT action FROM audit_log WHERE target_type = 'blog' AND target_id = $1 ORDER BY id`, [id]);
    expect(log.rows.map((x) => x.action)).toEqual(expect.arrayContaining(["blog.create", "blog.edit", "blog.status"]));
  });

  it("an address is one post's, and a draft never published can be deleted", async () => {
    const list = await import("@/app/api/diwan/blog/route");
    const one = await import("@/app/api/diwan/blog/[id]/route");
    const slug = `twin-${++n}`;
    const a = await read(await list.POST(req("/api/diwan/blog", "POST", { slug, titleEn: "A", titleAr: "أ" }), at("")));
    expect(a.status).toBe(200);
    expect((await read(await list.POST(req("/api/diwan/blog", "POST", { slug, titleEn: "B", titleAr: "ب" }), at("")))).body.result).toBe("taken");
    expect((await read(await list.POST(req("/api/diwan/blog", "POST", { slug: "Bad Address", titleEn: "B", titleAr: "ب" }), at("")))).body).toMatchObject({ result: "bad", field: "slug" });
    const id = a.body.row.id;
    expect((await read(await one.DELETE(req(`/api/diwan/blog/${id}`, "DELETE"), at(id)))).body.result).toBe("ok");
    expect((await read(await one.DELETE(req(`/api/diwan/blog/${id}`, "DELETE"), at(id)))).status).toBe(404);
  });
});
