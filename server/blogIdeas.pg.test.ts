/* The blog's suggestions by Claude (server/blogIdeas.ts, app/api/diwan/blog/ideas) on a real Postgres, with Claude replaced
   by a stand-in (server/blogWriter.ts): titles come once a week and on asking, within the daily limit; an approved title
   becomes a post awaiting review, never a live one; a declined one is not written; a failed one can be tried again.
   It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL of a database on this computer ending in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_blog_test npx vitest run server/blogIdeas.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => undefined, sendEmailSoon: () => undefined }));

const writer = vi.hoisted(() => ({ fail: false, titles: 0, articles: 0 }));
vi.mock("./blogWriter", () => ({
  BLOG_MODEL: "stand-in",
  blogWriterReady: () => true,
  suggestTitles: async () => {
    writer.titles++;
    const n = writer.titles;
    return {
      ok: true,
      spent: { input: 100, output: 50 },
      value: [1, 2, 3, 4, 5].map((i) => ({ titleEn: `Idea ${n}.${i}`, titleAr: `فكرة ${n}.${i}`, keyword: `search ${i}`, angleEn: "Helps.", angleAr: "تفيد." })),
    };
  },
  writeArticle: async (i: { titleEn: string; titleAr: string }) => {
    writer.articles++;
    if (writer.fail) return { ok: false, problem: "529 overloaded", spent: { input: 0, output: 0 } };
    return {
      ok: true,
      spent: { input: 3000, output: 9000 },
      value: {
        slug: "Same Address", titleEn: i.titleEn, titleAr: i.titleAr, topicEn: "Growth", topicAr: "النمو", summaryEn: "A summary.", summaryAr: "ملخص.",
        bodyEn: "An answer.\n\n## Steps\n\n- One", bodyAr: "جواب.\n\n## الخطوات\n\n- واحد", coverAltEn: "A shop", coverAltAr: "متجر",
      },
    };
  },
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

describe.skipIf(!ok)("the blog's suggestions by Claude", () => {
  let pool: import("pg").Pool;
  let cookie = "";
  let ip = 0;
  const req = (path: string, method = "GET", body?: unknown) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.4.0.${++ip % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const read = async (r: Response) => ({ status: r.status, body: await r.json() });
  const at = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
  const until = async (f: () => Promise<boolean>) => {
    for (let i = 0; i < 100 && !(await f()); i++) await new Promise((r) => setTimeout(r, 50));
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await (await import("./blogPosts")).blogDb();
    await pool.query(`DELETE FROM blog_ideas; DELETE FROM blog_idea_runs; DELETE FROM blog_posts WHERE slug LIKE 'same-address%'`);
    const hash = await (await import("./auth")).hashPassword("Ideas-test-1!");
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`i${Date.now()}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/"), String(s.rows[0].id), hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);

  it("suggests titles by itself once a week, and on asking within the day's limit", async () => {
    const { weeklyIdeas, TITLES_A_DAY } = await import("./blogIdeas");
    expect(await weeklyIdeas()).toBe("ok");
    expect(await weeklyIdeas()).toBe("not yet");
    expect(await weeklyIdeas(Date.now() + 8 * 24 * 3600 * 1000)).toBe("ok");
    expect(writer.titles).toBe(2);
    const route = await import("@/app/api/diwan/blog/ideas/route");
    for (let i = 2; i < TITLES_A_DAY; i++) expect((await read(await route.POST(req("/api/diwan/blog/ideas", "POST"), {} as never))).body.result).toBe("ok");
    const over = await read(await route.POST(req("/api/diwan/blog/ideas", "POST"), {} as never));
    expect(over.status).toBe(429);
    expect(over.body.result).toBe("limit");
    const list = await read(await route.GET(req("/api/diwan/blog/ideas"), {} as never));
    expect(list.body.ready).toBe(true);
    expect(list.body.ideas).toHaveLength(5 * TITLES_A_DAY);
    expect(list.body.left.titles).toBe(0);
    expect(list.body.nextAt).toBeTruthy();
  });

  it("an approved title becomes a post awaiting review; declined, it is not written; a failure can be tried again", async () => {
    const one = await import("@/app/api/diwan/blog/ideas/[id]/route");
    const { rows } = await pool.query(`SELECT id FROM blog_ideas WHERE status = 'suggested' ORDER BY id LIMIT 3`);
    const [a, b, c] = rows.map((r) => String(r.id));

    const ok1 = await read(await one.PATCH(req(`/api/diwan/blog/ideas/${a}`, "PATCH", { action: "approve" }), at(a)));
    expect(ok1.body.result).toBe("ok");
    await until(async () => (await pool.query(`SELECT status FROM blog_ideas WHERE id = $1`, [a])).rows[0].status === "written");
    const idea = (await pool.query(`SELECT * FROM blog_ideas WHERE id = $1`, [a])).rows[0];
    expect(idea.status).toBe("written");
    const post = (await pool.query(`SELECT * FROM blog_posts WHERE id = $1`, [idea.post_id])).rows[0];
    expect(post).toMatchObject({ status: "review", slug: "same-address", cover: "", published_on: null });
    expect(post.body_ar).toContain("## الخطوات");
    /* approved again, nothing more is written */
    expect((await read(await one.PATCH(req(`/api/diwan/blog/ideas/${a}`, "PATCH", { action: "approve" }), at(a)))).body.result).toBe("gone");

    expect((await read(await one.PATCH(req(`/api/diwan/blog/ideas/${b}`, "PATCH", { action: "decline" }), at(b)))).body.result).toBe("ok");
    expect((await read(await one.PATCH(req(`/api/diwan/blog/ideas/${b}`, "PATCH", { action: "approve" }), at(b)))).body.result).toBe("gone");

    writer.fail = true;
    await one.PATCH(req(`/api/diwan/blog/ideas/${c}`, "PATCH", { action: "approve" }), at(c));
    await until(async () => (await pool.query(`SELECT status FROM blog_ideas WHERE id = $1`, [c])).rows[0].status === "failed");
    expect((await pool.query(`SELECT problem FROM blog_ideas WHERE id = $1`, [c])).rows[0].problem).toBe("529 overloaded");
    writer.fail = false;
    await one.PATCH(req(`/api/diwan/blog/ideas/${c}`, "PATCH", { action: "approve" }), at(c));
    await until(async () => (await pool.query(`SELECT status FROM blog_ideas WHERE id = $1`, [c])).rows[0].status === "written");
    /* the same address is taken: the second article gets the next free one */
    const second = (await pool.query(`SELECT p.slug FROM blog_ideas i JOIN blog_posts p ON p.id = i.post_id WHERE i.id = $1`, [c])).rows[0];
    expect(second.slug).toBe("same-address-2");

    const runs = (await pool.query(`SELECT kind, ok, tokens_out FROM blog_idea_runs WHERE kind = 'article' ORDER BY id`)).rows;
    expect(runs).toEqual([{ kind: "article", ok: true, tokens_out: 9000 }, { kind: "article", ok: false, tokens_out: 0 }, { kind: "article", ok: true, tokens_out: 9000 }]);
    const bad = await read(await one.PATCH(req(`/api/diwan/blog/ideas/x1`, "PATCH", { action: "approve" }), at("x1")));
    expect(bad.status).toBe(400);
  });
});
