/* The funnel's "How they heard about Bastah" with what merchants wrote under "Other", and the one switch that counts
   opens and clicks, on a real Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_funnel_test npx vitest run server/diwanFunnel.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /^postgres(ql)?:\/\/[^/]*(127\.0\.0\.1|localhost)[^/]*\/[^?]*_test(\?|$)/.test(url);
const HOST = "localhost:3999";

describe.skipIf(!ok)("on a local Postgres", () => {
  let pool: import("pg").Pool;
  const n = String(Date.now()).slice(-9);
  const at = { params: Promise.resolve({}) } as never;
  const req = (p: string, cookie: string) => new NextRequest(`http://${HOST}${p}`, { headers: { host: HOST, cookie } });
  const signIn = async (role: string) => {
    const hash = await (await import("./auth")).hashPassword("Funnel-test-1!");
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', $2, $3) RETURNING id`, [`funnel-${role}${n}@example.test`, role, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/", ""), String(s.rows[0].id), hash, true);
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  };
  const shop = async (k: string, choice: string | null, note: string | null, days: number) => {
    const { seal } = await import("./crypto");
    const id = String((await pool.query(`INSERT INTO accounts (email, name, phone, password_hash, heard_about, heard_about_note, heard_about_at) VALUES ($1, 'Owner', '', 'none', $2, $3, now() - make_interval(days => $4)) RETURNING id`, [`fn-${k}${n}@example.test`, choice, note === null ? null : seal(note), days])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, created_at) VALUES ($1, $2, $3, now() - make_interval(days => $4)) ON CONFLICT (account_id) DO UPDATE SET name = EXCLUDED.name, created_at = EXCLUDED.created_at`, [id, k === "noname" ? "" : `Shop ${k}`, `fn-${k}-${n}`, days]);
    return id;
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await (await import("./shops")).prepareShops();
  }, 60_000);
  afterAll(() => pool?.end());

  it("lists what they wrote, newest first, with its store, in the same period; not for a role that can't open stores", async () => {
    const { GET } = await import("@/app/api/diwan/funnel/route");
    const cookie = await signIn("owner");
    const old = await shop("old", "other", "من صديقي", 60);
    const a = await shop("a", "other", "A <b>flyer</b> at the mall", 3);
    const b = await shop("noname", "other", "كشك في العبدلي", 1);
    await shop("quiet", "other", null, 1);
    await shop("picked", "tiktok", null, 1);
    await shop("spaces", "other", "   ", 1);
    const mine = new Set([old, a, b]);
    const heard = async (period: string) => {
      const r = await GET(req(`/api/diwan/funnel?period=${period}`, cookie), at);
      expect(r.status).toBe(200);
      return (await r.json()).heard as { choices: { id: string; n: number }[]; notes: { id: string; name: string; note: string }[] };
    };
    const month = await heard("30");
    expect(month.notes.filter((x) => mine.has(x.id))).toMatchObject([{ id: b, name: "", note: "كشك في العبدلي" }, { id: a, name: "Shop a", note: "A <b>flyer</b> at the mall" }]);
    expect(month.notes.every((x) => x.note)).toBe(true);
    expect((await heard("7")).notes.map((x) => x.id)).not.toContain(old);
    const ever = await heard("all");
    expect(ever.notes.filter((x) => mine.has(x.id)).map((x) => x.id)).toEqual([b, a, old]);
    expect(ever.choices.map((c) => c.id)).toContain("other");
    expect((await GET(req("/api/diwan/funnel", ""), at)).status).toBe(401);
  }, 60_000);

  it("opens and clicks stay off when either of the two old switches was off, and can be turned on again", async () => {
    const { DIWAN_SCHEMA } = await import("./schema");
    const { readSetting } = await import("./settings");
    const put = (k: string, on: boolean) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [k, JSON.stringify({ on })]);
    const counting = async () => (await readSetting("campaign_tracking")).on;
    for (const [stores, merchants, want] of [[true, false, false], [null, false, false], [false, true, false], [true, true, true], [null, true, true]] as const) {
      await pool.query(`DELETE FROM platform_settings WHERE key IN ('campaign_tracking', 'merchant_campaign_opens')`);
      if (stores !== null) await put("campaign_tracking", stores);
      await put("merchant_campaign_opens", merchants);
      await pool.query(DIWAN_SCHEMA);
      expect([stores, merchants, await counting()]).toEqual([stores, merchants, want]);
    }
    /* once only: turned on by staff later, it stays on at the next start */
    await put("campaign_tracking", true);
    await pool.query(DIWAN_SCHEMA);
    expect(await counting()).toBe(true);
    await pool.query(`DELETE FROM platform_settings WHERE key = 'campaign_tracking'`);
  }, 120_000);
});
