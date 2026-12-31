/* The website's visitors on a real Postgres (server/siteVisits.ts, app/api/public/site/visit, app/api/diwan/website): a
   page opened is counted once, a store's page or a program is not, the page's leave adds how far it was read and its
   clicks, and Diwan reads them back. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_site_test npx vitest run server/siteVisits.pg.test.ts */
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";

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
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";

describe.skipIf(!ok)("the website's visitors", () => {
  let pool: import("pg").Pool;
  let ip = 0;
  const send = (body: unknown, ua = PHONE, address = `10.9.0.${++ip}`) =>
    new NextRequest(`http://${HOST}/api/public/site/visit`, {
      method: "POST",
      headers: { host: HOST, origin: `http://${HOST}`, "content-type": "text/plain", "user-agent": ua, "x-forwarded-for": address },
      body: JSON.stringify(body),
    });
  const key = () => `k${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`.padEnd(20, "x");
  const settle = () => new Promise((r) => setTimeout(r, 300));

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await pool.query("DELETE FROM site_views");
    await pool.query("DELETE FROM site_clicks");
  }, 60_000);

  it("counts a page of the website once, with where it came from, and never a store or a program", async () => {
    const { POST } = await import("@/app/api/public/site/visit/route");
    const view = key();
    expect((await POST(send({ t: "view", view, path: "/en/pricing", w: 390, ref: "chatgpt.com" }, PHONE, "10.9.1.1"))).status).toBe(204);
    await POST(send({ t: "view", view, path: "/en/pricing", w: 390, ref: "chatgpt.com" }, PHONE, "10.9.1.1"));
    await POST(send({ t: "view", view: key(), path: "/some-store", w: 390 }));
    await POST(send({ t: "view", view: key(), path: "/pricing", w: 1280 }, "Googlebot/2.1 (+http://www.google.com/bot.html)"));
    await settle();
    const { rows } = await pool.query("SELECT page, lang, source, device, new_visit FROM site_views");
    expect(rows).toEqual([{ page: "/pricing", lang: "en", source: "chatgpt", device: "phone", new_visit: true }]);

    /* leaving: how far it was read and where it was clicked */
    await POST(send({ t: "leave", view, depth: 72, w: 390, clicks: [{ x: 500, y: 300, t: "/signup" }, { x: 2000, y: 1 }] }, PHONE, "10.9.1.1"));
    await settle();
    expect((await pool.query("SELECT depth FROM site_views WHERE view_key = $1", [view])).rows[0].depth).toBe(72);
    const clicks = await pool.query("SELECT page, device, x, y, width, target FROM site_clicks");
    expect(clicks.rows).toEqual([{ page: "/pricing", device: "phone", x: 500, y: 300, width: 390, target: "/signup" }]);

    /* the same visitor's next page within the half hour is the same visit */
    await POST(send({ t: "view", view: key(), path: "/blog", w: 390 }, PHONE, "10.9.1.1"));
    await settle();
    expect((await pool.query("SELECT new_visit FROM site_views WHERE page = '/blog'")).rows[0].new_visit).toBe(false);
  });

  it("gives Diwan the period's numbers and a page's clicks", async () => {
    const { siteStats, siteClicks } = await import("./siteVisits");
    const s = await siteStats(30);
    expect(s.totals).toMatchObject({ visitors: 1, visits: 1, views: 2, startFree: 1 });
    expect(s.pages.find((p) => p.page === "/pricing")).toMatchObject({ views: 1, startFree: 1, clicks: 1, depth: 72 });
    expect(s.sources).toEqual([{ key: "chatgpt", n: 1 }]);
    expect(s.devices).toEqual([{ key: "phone", n: 1 }]);
    expect(s.daily).toHaveLength(1);
    expect(s.targets).toEqual([{ target: "/signup", n: 1 }]);
    expect(await siteClicks("/pricing", "phone", 30, "en")).toEqual({ points: [{ x: 500, y: 300, w: 390 }], total: 1 });
    expect((await siteClicks("/pricing", "phone", 30, "ar")).total).toBe(0);
    expect((await siteClicks("/not-a-page", "phone", 30, "en")).total).toBe(0);
  });
});
