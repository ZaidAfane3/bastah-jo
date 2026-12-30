/* The receipt of a CliQ transfer to Bastah (server/transferReceipts.ts, app/api/plan/receipt, app/api/diwan/receipts) on a
   real Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read
   from .env.local) of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../receipts_test npx vitest run server/transferReceipts.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PHOTO_AI_DEFAULT } from "@/components/photoAi";
import { PLANS_DEFAULT } from "@/components/plans";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
type Who = { id: string; cookie: string };

describe.skipIf(!ok)("the receipt of a transfer", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let staff = "";
  const rowsOf = async (sql: string, v: unknown[] = []) => (await pool.query(sql, v)).rows;
  const jar = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  const ask = async (route: unknown, method: string, cookie: string, body?: unknown, id = "") =>
    (route as Record<string, (r: NextRequest, c: object) => Promise<Response>>)[method](
      new NextRequest(`http://${HOST}/api/x`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.9.0.${++n % 250}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
      { params: Promise.resolve({ id }) },
    );
  const said = async (r: Response): Promise<{ status: number } & Record<string, any>> => ({ status: r.status, ...(await r.json()) });
  const store = async (): Promise<Who> => {
    const k = ++n;
    const id = String((await rowsOf(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`tr${k}@shop.test`, `+9627${k}`]))[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published) VALUES ($1, $2, $2, 9, true) ON CONFLICT (account_id) DO NOTHING`, [id, `tr-${k}`]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), id);
    return { id, cookie: jar(res) };
  };
  const upload = async (who: { cookie: string }, data: unknown = PNG, name: unknown = "my receipt.png") => said(await ask(await import("@/app/api/plan/receipt/route"), "POST", who.cookie, { name, data }));
  const plan = async (who: Who, o: object) => said(await ask(await import("@/app/api/plan/pay/route"), "POST", who.cookie, { plan: "growth", price: PLANS_DEFAULT.plans.growth.price, reference: `FT ${++n}`, cliq: "TESTNAME", ...o }));
  const theme = async (who: Who, o: object) => said(await ask(await import("@/app/api/themes/pay/route"), "POST", who.cookie, { theme: "lamma", price: 39, reference: `FT ${++n}`, cliq: "TESTNAME", ...o }));
  const credits = async (who: Who, o: object) => said(await ask(await import("@/app/api/photo-credits/route"), "POST", who.cookie, { credits: 50, price: 7.5, reference: `FT ${++n}`, cliq: "TESTNAME", ...o }));
  const open = async (id: string, cookie = staff) => ask(await import("@/app/api/diwan/receipts/[id]/route"), "GET", cookie, undefined, id);
  const kept = async (who: Who) => (await rowsOf(`SELECT public_id FROM transfer_receipts WHERE account_id = $1 ORDER BY id`, [who.id])).map((r) => r.public_id as string);

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ||= randomBytes(32).toString("base64");
    pool = await (await import("./db")).db();
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plan_cliq', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ cliq: "TESTNAME", name: "Test Holder" })]);
    vi.stubEnv("OPENROUTER_API_KEY", "test-only");
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('photo_ai', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...PHOTO_AI_DEFAULT, on: true })]);
    await pool.query(`DELETE FROM platform_settings WHERE key = 'photo_credits'`);
    await pool.query(`UPDATE catalog_themes SET price = 39, status = 'live' WHERE id = 'lamma'`);
    const [s] = await rowsOf(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', 'none') RETURNING id`, [`tr${++n}@example.test`]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.id), "none", true);
    staff = jar(res);
  }, 60_000);

  it("a plan, a theme or photo credits are asked for only with a receipt of his own", async () => {
    const [a, b] = [await store(), await store()];
    const mine = await upload(a);
    expect(mine).toMatchObject({ status: 200, result: "ok", receipt: { id: expect.stringMatching(/^[0-9a-f]{64}$/), name: "my receipt.png" } });
    for (const send of [plan, theme, credits])
      for (const o of [{}, { receipt: "" }, { receipt: "0".repeat(64) }, { receipt: mine.receipt.id }]) expect(await send(b, o), JSON.stringify(o)).toMatchObject({ status: 409, result: "no-receipt" });
    expect(await rowsOf(`SELECT id FROM plan_requests WHERE account_id = $1 UNION ALL SELECT id FROM theme_requests WHERE account_id = $1 UNION ALL SELECT id FROM photo_credit_requests WHERE account_id = $1`, [b.id])).toEqual([]);
    expect(await plan(a, { receipt: mine.receipt.id })).toMatchObject({ status: 200, request: { status: "waiting", receipt: mine.receipt } });
    expect(await theme(b, { receipt: (await upload(b)).receipt.id })).toMatchObject({ status: 200, request: { status: "waiting", receipt: { name: "my receipt.png" } } });
    expect(await credits(b, { receipt: (await upload(b)).receipt.id })).toMatchObject({ status: 200, request: { status: "waiting", receipt: { name: "my receipt.png" } } });
  });

  it("takes only a real picture or PDF of 5 MB at most, from a signed-in merchant, and keeps it encrypted", async () => {
    const a = await store();
    for (const data of [null, "", "not base64!", Buffer.from("<html>").toString("base64")]) expect(await upload(a, data)).toMatchObject({ status: 400, result: "invalid" });
    expect(await upload(a, "A".repeat(7_500_000))).toMatchObject({ status: 413, result: "too-big" });
    expect((await upload({ cookie: "" })).status).toBe(401);
    expect(await kept(a)).toEqual([]);
    await upload(a, PNG, "../../etc/<b>r</b>.png");
    /* read past the pool's own opening of sealed values */
    const [r] = await rowsOf(`SELECT position($2::bytea in data) AS plain, mime, public_id, length(public_id) AS l FROM transfer_receipts WHERE account_id = $1`, [a.id, Buffer.from("PNG")]);
    expect(r).toMatchObject({ plain: 0, mime: "image/png", l: 64 });
  });

  it("opens for staff alone, and only once a request names it", async () => {
    const a = await store();
    const { id } = (await upload(a)).receipt;
    /* not sent with a request: not staff's to see */
    expect((await open(id)).status).toBe(404);
    await plan(a, { receipt: id });
    const r = await open(id);
    expect([r.status, r.headers.get("content-type"), r.headers.get("cache-control")]).toEqual([200, "image/png", expect.stringContaining("no-store")]);
    expect(Buffer.from(await r.arrayBuffer()).subarray(1, 4).toString()).toBe("PNG");
    /* no one, and the merchant himself */
    for (const cookie of ["", a.cookie]) expect((await open(id, cookie)).status).toBe(401);
    const [row] = await rowsOf(`SELECT id::text AS id FROM transfer_receipts WHERE public_id = $1`, [id]);
    for (const guess of [row.id, "1; DROP", "f".repeat(64)]) expect((await open(guess)).status).toBe(404);
    const list = await said(await ask(await import("@/app/api/diwan/plan-requests/route"), "GET", staff));
    expect(list.rows.find((x: { shopId: string }) => x.shopId === a.id).receipt).toEqual({ id, name: "my receipt.png", picture: true });
  });

  it("another request keeps the receipt, or takes a new one; the page reads it back", async () => {
    const a = await store();
    const first = (await upload(a)).receipt;
    for (const send of [plan, theme]) {
      const one = await send(a, { receipt: first.id });
      const two = await send(a, { receipt: first.id, replaces: one.request.id });
      expect(two).toMatchObject({ status: 200, request: { receipt: first } });
      const next = (await upload(a, PNG, "right.png")).receipt;
      expect(await send(a, { receipt: next.id, replaces: two.request.id })).toMatchObject({ status: 200, request: { receipt: next } });
    }
    expect((await said(await ask(await import("@/app/api/plan/pay/route"), "GET", a.cookie))).request.receipt.name).toBe("right.png");
  });

  it("keeps few that no request names, and lets go of them after a day, never of one a request names", async () => {
    const { LOOSE } = await import("./transferReceipts");
    const a = await store();
    const sent = (await upload(a)).receipt.id as string;
    await plan(a, { receipt: sent });
    const loose: string[] = [];
    for (let i = 0; i < LOOSE + 2; i++) loose.push((await upload(a, PNG, `${i}.png`)).receipt.id);
    expect(await kept(a)).toEqual([sent, ...loose.slice(-LOOSE)]);
    await pool.query(`UPDATE transfer_receipts SET created_at = now() - interval '25 hours' WHERE account_id = $1 AND public_id <> $2`, [a.id, loose.at(-1)]);
    /* the server's own sweep, with nobody uploading */
    await import("./freeStart");
    (globalThis as unknown as { bastahFreeStarts: { tick: () => void } }).bastahFreeStarts.tick();
    await vi.waitFor(async () => expect(await kept(a)).toEqual([sent, loose.at(-1)]), { timeout: 20_000, interval: 200 });
  });

  it("20 uploads in an hour, then slow down", async () => {
    const a = await store();
    for (let i = 0; i < 20; i++) await upload(a, "");
    expect(await upload(a)).toMatchObject({ status: 429, result: "too-many-tries" });
  });
});
