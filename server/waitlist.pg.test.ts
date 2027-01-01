/* Waitlist mode on a real Postgres, through the routes: while it is on, sign-up makes no account and the waitlist takes the
   visitor (once per email, sealed); Diwan lists, marks and removes them; once it is off the waitlist says sign-up is open.
   It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_test npx vitest run server/waitlist.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CONTACT_HUMAN_MS } from "@/components/limits";

/* the switch, per test (the database's own row is left alone: other test files run beside this one) */
const mode = vi.hoisted(() => ({ on: true }));
vi.mock("./waitlist", async (real) => ({ ...(await real<typeof import("./waitlist")>()), waitlistOn: async () => mode.on }));
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => {}, sendEmailSoon: () => {} }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";

describe.skipIf(!ok)("Waitlist mode on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  const newIp = () => `10.${(++n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
  const req = (path: string, method: string, body?: unknown, c = "") =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie: c, "content-type": "application/json", "x-forwarded-for": newIp() },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const join = async (body: Record<string, unknown>) => {
    const { POST } = await import("@/app/api/waitlist/route");
    const r = await POST(req("/api/waitlist", "POST", { lang: "ar", website: "", took: CONTACT_HUMAN_MS + 50, ...body }));
    return { status: r.status, body: await r.json() };
  };
  const diwan = async (method: "GET" | "POST" | "DELETE", body?: unknown, query = "") => {
    const route = await import("@/app/api/diwan/waitlist/route");
    const r = await route[method](req(`/api/diwan/waitlist${query}`, method, body, cookie));
    return { status: r.status, body: await r.json() };
  };

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    const auth = await import("./auth");
    const hash = await auth.hashPassword("a-long-test-password-1");
    const k = ++n;
    const staff = String((await pool.query(`INSERT INTO staff (email, email_hash, name, role, password_hash) VALUES ($1, $1, 'W', 'owner', $2) RETURNING id`, [`wl-${k}`, hash])).rows[0].id);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/x`, { headers: { host: HOST } }), staff, hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 90_000);
  afterAll(async () => void (await pool?.end()));

  it("makes no account while it is on: sign-up answers 403 waitlist", async () => {
    mode.on = true;
    const email = `wl-signup-${++n}@example.test`;
    const { POST } = await import("@/app/api/auth/signup/route");
    const r = await POST(req("/api/auth/signup", "POST", { email, name: "Sara Test", phone: `079${1_000_000 + (n % 8_999_999)}`, password: "a-long-test-password-1", lang: "en" }));
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ result: "waitlist" });
    const { emailKey } = await import("./crypto");
    expect((await pool.query(`SELECT 1 FROM signup_pending WHERE email_hash = $1 UNION ALL SELECT 1 FROM accounts WHERE email_hash = $1`, [emailKey(email)])).rows).toEqual([]);
  });

  it("takes the visitor once per email, sealed, and Diwan lists, marks and removes them", async () => {
    mode.on = true;
    const k = ++n;
    const email = `wl-${k}@example.test`;
    expect(await join({ name: "هدى", email, sells: "عطور", phone: "0791234567" })).toEqual({ status: 200, body: { result: "ok", already: false } });
    /* the same email again: one row, updated, and the answer says it was already on the list */
    expect(await join({ name: "هدى علي", email: email.toUpperCase(), sells: "عطور وبخور", lang: "en" })).toEqual({ status: 200, body: { result: "ok", already: true } });
    const { emailKey } = await import("./crypto");
    const raw = await pool.query(`SELECT * FROM waitlist WHERE email_hash = $1`, [emailKey(email)]);
    expect(raw.rows).toHaveLength(1);
    /* nothing private is stored as plain text (checked in SQL: the pool opens sealed values as it reads them) */
    const stored = await pool.query(`SELECT position('example.test' in email) = 0 AND position('ع' in name) = 0 AND position('ع' in sells) = 0 AS sealed FROM waitlist WHERE email_hash = $1`, [emailKey(email)]);
    expect(stored.rows[0].sealed).toBe(true);
    expect(raw.rows[0].lang).toBe("en");

    const list = await diwan("GET", undefined, `?q=${encodeURIComponent(`wl-${k}`)}`);
    expect(list.status).toBe(200);
    expect(list.body.on).toBe(true);
    expect(list.body.rows).toEqual([expect.objectContaining({ name: "هدى علي", email, phone: "", sells: "عطور وبخور", lang: "en", toldAt: null })]);
    const id = list.body.rows[0].id as string;

    expect(await diwan("POST", { id, told: true })).toEqual({ status: 200, body: { result: "ok" } });
    expect((await diwan("GET", undefined, `?q=wl-${k}&told=yes`)).body.rows).toHaveLength(1);
    expect((await diwan("GET", undefined, `?q=wl-${k}&told=no`)).body.rows).toHaveLength(0);

    expect(await diwan("DELETE", { id })).toEqual({ status: 200, body: { result: "ok" } });
    expect((await pool.query(`SELECT 1 FROM waitlist WHERE id = $1`, [id])).rows).toEqual([]);
    expect((await pool.query(`SELECT 1 FROM audit_log WHERE action = 'waitlist.remove' AND target_id = $1`, [id])).rows).toHaveLength(1);
    expect(await diwan("DELETE", { id })).toEqual({ status: 404, body: { result: "gone" } });
  });

  it("names the boxes to correct, and answers a script as if it joined without keeping it", async () => {
    mode.on = true;
    expect(await join({ name: "", email: "nope", sells: "" })).toEqual({ status: 400, body: { result: "invalid", fields: ["name", "email", "sells"] } });
    const email = `wl-trap-${++n}@example.test`;
    expect(await join({ name: "Bot", email, sells: "x x", website: "spam" })).toEqual({ status: 200, body: { result: "ok", already: false } });
    const { emailKey } = await import("./crypto");
    expect((await pool.query(`SELECT 1 FROM waitlist WHERE email_hash = $1`, [emailKey(email)])).rows).toEqual([]);
  });

  it("says sign-up is open once it is off, and keeps nobody new", async () => {
    mode.on = false;
    expect(await join({ name: "Sara", email: `wl-off-${++n}@example.test`, sells: "Clothes" })).toEqual({ status: 409, body: { result: "open" } });
    mode.on = true;
  });

  it("is for Diwan's team only", async () => {
    const { GET } = await import("@/app/api/diwan/waitlist/route");
    expect((await GET(req("/api/diwan/waitlist", "GET"))).status).toBe(401);
  });
});
