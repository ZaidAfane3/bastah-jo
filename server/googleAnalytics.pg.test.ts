/* The merchant's Google Analytics on a real Postgres: who may save it, what is kept, when the public store gets it, and
   that a visit from an email is counted as one.
   It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this
   computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../ga_test npx vitest run server/googleAnalytics.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLANS_DEFAULT, type PlanId } from "@/components/plans";
import { DIWAN_SCHEMA } from "./schema";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const ID = "G-AB12CD34EF";

describe.skipIf(!ok)("Google Analytics on a local Postgres", { timeout: 30_000 }, () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let route: typeof import("@/app/api/google-analytics/route");

  const req = (method = "GET", body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}/api/google-analytics`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.9.0.${n % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  async function store(plan: PlanId | null) {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`t${k}@example.test`, `+9627${k}`])).rows[0].id);
    const slug = `shop-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, $3)
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = $3`,
      [id, slug, plan],
    );
    for (const [key, value] of [["seen-setup", { name: slug, slug }], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req(), id);
    const cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    const put = async (v: unknown) => {
      const r = await route.PUT(req("PUT", v, cookie), { params: Promise.resolve({}) } as never);
      return { status: r.status, body: await r.json() };
    };
    const get = async () => (await route.GET(req("GET", undefined, cookie), { params: Promise.resolve({}) } as never)).json();
    const shown = async () => ((await (await import("./publicStore")).publicStore(slug)) as { analytics?: string }).analytics;
    const setPlan = (p: PlanId | null) => pool.query(`UPDATE shops SET plan = $2 WHERE account_id = $1`, [id, p]);
    const logged = async () => (await pool.query(`SELECT action FROM merchant_log WHERE account_id = $1 AND action LIKE 'analytics.%' ORDER BY id`, [id])).rows.map((r) => r.action);
    return { id, slug, put, get, shown, setPlan, logged };
  }
  const setting = (key: string, value: object) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await setting("plans", PLANS_DEFAULT);
    route = await import("@/app/api/google-analytics/route");
  }, 120_000);
  beforeEach(() => setting("google_analytics", { on: true }));
  afterAll(async () => void (await pool?.end()));

  it("Launch and Growth save it, and the public store gets it only while it is on", async () => {
    for (const plan of ["growth", "pro"] as const) {
      const s = await store(plan);
      expect(await s.shown()).toBeUndefined();
      expect(await s.put({ id: ID, on: true })).toEqual({ status: 200, body: { result: "ok", id: ID, on: true } });
      expect(await s.get()).toMatchObject({ result: "ok", allowed: true, offered: true, id: ID, on: true });
      expect(await s.shown()).toBe(ID);
      await s.put({ id: ID, on: false });
      expect([await s.shown(), (await s.get()).id]).toEqual([undefined, ID]);
      await s.put({ id: ID, on: true });
      await s.put({ id: "", on: true });
      expect([await s.shown(), await s.get()]).toMatchObject([undefined, { id: "", on: false }]);
    }
  });

  it("Start and the free start are refused, and nothing is kept", async () => {
    for (const plan of ["basic", null] as const) {
      const s = await store(plan);
      expect(await s.put({ id: ID, on: true })).toMatchObject({ status: 403, body: { result: "plan", plan: "growth" } });
      expect(await s.get()).toMatchObject({ allowed: false, from: "growth", id: "" });
    }
  });

  it("only an ID is ever kept", async () => {
    const s = await store("growth");
    for (const id of ["G-1", "g-ab12cd34ef", `${ID} `, `${ID}\n`, `<script>gtag('config','${ID}')</script>`, `${ID}');alert(1)//`, "UA-1234567-1", 5, null, [ID], undefined]) expect((await s.put({ id, on: true })).status, String(id)).toBe(400);
    for (const on of ["true", 1, null, undefined]) expect((await s.put({ id: ID, on })).status).toBe(400);
    expect((await s.get()).id).toBe("");
    await expect(pool.query(`UPDATE shops SET ga_id = 'x' WHERE account_id = $1`, [s.id])).rejects.toThrow();
  });

  it("a lower plan or Diwan's switch stops it in the store at once and keeps the ID; it can still be turned off, not on", async () => {
    const s = await store("growth");
    await s.put({ id: ID, on: true });
    await s.setPlan("basic");
    expect([await s.shown(), (await s.get()).id]).toEqual([undefined, ID]);
    expect((await s.put({ id: ID, on: false })).status).toBe(200);
    expect((await s.put({ id: ID, on: true })).status).toBe(403);
    await s.setPlan("growth");
    await s.put({ id: ID, on: true });
    await setting("google_analytics", { on: false });
    expect(await s.get()).toMatchObject({ offered: false, id: ID, on: true });
    expect(await s.shown()).toBeUndefined();
    expect(await s.put({ id: "G-ZZ12CD34EF", on: true })).toMatchObject({ status: 403, body: { result: "off" } });
    expect((await s.put({ id: "", on: false })).status).toBe(200);
  });

  it("his record says when he turned it on and off, once each", async () => {
    const s = await store("growth");
    await s.put({ id: ID, on: true });
    await s.put({ id: ID, on: true });
    await s.put({ id: ID, on: false });
    await expect.poll(s.logged).toEqual(["analytics.on", "analytics.off"]);
    /* only the ID changed, or one that was off taken away: nothing was turned on or off */
    await s.put({ id: "G-ZZ12CD34EF", on: false });
    await s.put({ id: "", on: false });
    await expect.poll(s.logged).toEqual(["analytics.on", "analytics.off", "analytics.id", "analytics.id"]);
  });

  it("what a visitor's browser keeps is the store's own: it stays when the link changes, and another store on the old link gets another", async () => {
    const seatAt = async (slug: string) => ((await (await import("./publicStore")).publicStore(slug)) as { seat?: string }).seat;
    const [a, b] = [await store("growth"), await store("growth")];
    const first = await seatAt(a.slug);
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    await pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [a.id, `${a.slug}-new`]);
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-setup'`, [a.id, JSON.stringify({ name: a.slug, slug: `${a.slug}-new` })]);
    expect(await seatAt(`${a.slug}-new`)).toBe(first);
    await pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [b.id, a.slug]);
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-setup'`, [b.id, JSON.stringify({ name: b.slug, slug: a.slug })]);
    const other = await seatAt(a.slug);
    expect(other).toMatch(/^[0-9a-f]{16}$/);
    expect(other).not.toBe(first);
  });

  it("a campaign's counted button opens the store in the campaign's language, with its labels", async () => {
    const s = await store("growth");
    const { noteCampaignView } = await import("./campaigns");
    const { blind } = await import("./crypto");
    const pressed = async (subject: string, url: string) => {
      const id = String((await pool.query(`INSERT INTO store_campaigns (account_id, channel, status, subject, body, button_label, button_url, tracked) VALUES ($1, 'email', 'sent', $2, $2, 'Open', $3, true) RETURNING id`, [s.id, subject, url])).rows[0].id);
      const hash = "a".repeat(64);
      const at = await noteCampaignView(`${id}-${hash}-${blind(`campaign-track:${id}:${hash}`).slice(0, 32)}`, true);
      const p = new URL(String(at.url)).searchParams;
      return [p.get("utm_campaign") === `e${id}`, p.get("p"), p.get("lang")];
    };
    const at = `https://bastah.co/${s.slug}?p=3`;
    expect(await pressed("New tea is here", at)).toEqual([true, "3", "en"]);
    expect(await pressed("New tea is here", `${at}&lang=ar`)).toEqual([true, "3", "ar"]);
    expect(await pressed("وصل شاي جديد", at)).toEqual([true, "3", null]);
  });

  it("a visit can be counted as coming from an email, on a table made before that too", async () => {
    const def = async () => String((await pool.query(`SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'store_visits_source_check' AND conrelid = 'store_visits'::regclass`)).rows[0].d);
    await pool.query(`DELETE FROM store_visits`);
    await pool.query(`ALTER TABLE store_visits DROP CONSTRAINT store_visits_source_check, ADD CONSTRAINT store_visits_source_check CHECK (source IN ('whatsapp', 'instagram', 'facebook', 'tiktok', 'google', 'direct', 'other'))`);
    expect(await def()).not.toContain("'email'");
    /* the tables made ready again, as the server does when it starts */
    await pool.query(DIWAN_SCHEMA);
    expect(await def()).toContain("'email'");
  }, 60_000);
});
