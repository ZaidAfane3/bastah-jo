/* What staff change in Diwan and its line in the log are saved together or not at all: with the log refusing the line,
   nothing is changed. On a real Postgres.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_together_test npx vitest run server/auditTogether.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers() }));
const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PASS = "the boss password 9";
type Route = (r: NextRequest, c?: unknown) => Promise<Response>;

describe.skipIf(!ok)("a change in Diwan and its line in the log", () => {
  let pool: import("pg").Pool;
  let cookie = "";
  let shop = "";
  let member = "";
  let campaign = "";
  const k = Date.now() % 1_000_000_000;
  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    vi.spyOn(console, "error").mockImplementation(() => {});
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    const auth = await import("./auth");
    const hash = await auth.hashPassword(PASS);
    const staff = async (x: string) => String((await pool.query(`INSERT INTO staff (email, email_hash, name, role, password_hash) VALUES ($1, $1, 'M', 'owner', $2) RETURNING id`, [`${x}-${k}`, hash])).rows[0].id);
    const boss = await staff("boss");
    member = await staff("member");
    shop = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash, totp_on) VALUES ('T', $1, $1, 'none', true) RETURNING id`, [`tog-${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, 'S') ON CONFLICT DO NOTHING`, [shop]);
    campaign = String((await pool.query(`INSERT INTO store_campaigns (account_id, status, subject, body, recipients, started_at) VALUES ($1, 'sending', 'x', 'y', 3, now()) RETURNING id`, [shop])).rows[0].id);
    await pool.query(`INSERT INTO store_campaign_recipients (campaign_id, contact_hash, contact, lang, status) VALUES ($1, 'h', 'c', 'en', 'waiting')`, [campaign]).catch(() => {});
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/x`, { headers: { host: HOST } }), boss, hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    /* the log refuses every line these write, while `app.nolog` is on for the database */
    await pool.query(`CREATE OR REPLACE FUNCTION no_log_test() RETURNS trigger AS $f$ BEGIN IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'no_log_now') THEN RAISE EXCEPTION 'log refused'; END IF; RETURN NEW; END $f$ LANGUAGE plpgsql`);
    await pool.query(`DROP TRIGGER IF EXISTS no_log_test ON audit_log; CREATE TRIGGER no_log_test BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION no_log_test()`);
  }, 90_000);
  afterAll(async () => {
    await pool?.query(`DROP TABLE IF EXISTS no_log_now; DROP TRIGGER IF EXISTS no_log_test ON audit_log; DROP FUNCTION IF EXISTS no_log_test()`);
    await pool?.end();
  });
  const call = async (route: Route, method: string, body: unknown, id?: string) => {
    const r = await route(new NextRequest(`http://${HOST}/x`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ id }) }).catch(() => null);
    return r ? r.status : 500;
  };
  const lines = async () => Number((await pool.query(`SELECT count(*) FROM audit_log`)).rows[0].count);

  const cases: { name: string; run: () => Promise<number>; state: () => Promise<unknown> }[] = [
    { name: "a store suspended", run: async () => call((await import("@/app/api/diwan/shops/[id]/status/route")).POST as Route, "POST", { action: "suspend", reason: "a good reason", myPassword: PASS }, shop), state: async () => (await pool.query(`SELECT status, suspend_reason IS NULL AS clean FROM shops WHERE account_id = $1`, [shop])).rows },
    { name: "a store reopened", run: async () => call((await import("@/app/api/diwan/shops/[id]/status/route")).POST as Route, "POST", { action: "reactivate", reason: "a good reason", myPassword: PASS }, shop), state: async () => (await pool.query(`SELECT status FROM shops WHERE account_id = $1`, [shop])).rows },
    { name: "2-step turned off", run: async () => call((await import("@/app/api/diwan/shops/[id]/totp/route")).POST as Route, "POST", { reason: "a good reason", myPassword: PASS }, shop), state: async () => (await pool.query(`SELECT totp_on FROM accounts WHERE id = $1`, [shop])).rows },
    { name: "a member added", run: async () => call((await import("@/app/api/diwan/staff/route")).POST as Route, "POST", { name: "New", email: `new-${k}@people.test`, password: "Temp-pass-99!", myPassword: PASS }), state: async () => (await pool.query(`SELECT count(*)::int FROM staff`)).rows },
    { name: "a member's access removed", run: async () => call((await import("@/app/api/diwan/staff/[id]/route")).PATCH as unknown as Route, "PATCH", { action: "active", active: false, reason: "a good reason", myPassword: PASS }, member), state: async () => (await pool.query(`SELECT active FROM staff WHERE id = $1`, [member])).rows },
    { name: "a campaign stopped", run: async () => call((await import("@/app/api/diwan/campaigns/[id]/stop/route")).POST as Route, "POST", {}, campaign), state: async () => (await pool.query(`SELECT status, skipped FROM store_campaigns WHERE id = $1`, [campaign])).rows },
  ];
  for (const c of cases)
    it(`${c.name}: with its line, or not at all`, async () => {
      const [was, n] = [await c.state(), await lines()];
      await pool.query(`CREATE TABLE no_log_now ()`);
      const refused = await c.run().finally(() => pool.query(`DROP TABLE no_log_now`));
      expect(refused).toBeGreaterThanOrEqual(500);
      expect(await c.state()).toEqual(was);
      expect(await lines()).toBe(n);
      expect(await c.run()).toBe(200);
      expect(await c.state()).not.toEqual(was);
      expect(await lines()).toBe(n + 1);
    }, 30_000);
});
