/* «حسّن الصورة» / "Improve photo" (server/photoAi.ts, app/api/photo-edits, app/api/diwan/photos) on a real Postgres, with a
   fake AI service in place of OpenRouter: nothing leaves this computer. It writes rows, so it runs only with LOCAL_PG=1 and
   a DATABASE_URL given in the environment of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../photoai_test npx vitest run server/photoAi.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PHOTO_AI_DEFAULT, type PhotoAiInfo, type PhotoAiSetting, type PhotoRow } from "@/components/photoAi";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
type Who = { id: string; cookie: string };
type Params = Record<string, string>;

describe.skipIf(!ok)("Improve photo on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let staff = "";
  /* the fake AI service: what it was sent, and what it answers */
  let asked: { url: string; headers: Record<string, string>; body: any }[] = [];
  let reply: () => Promise<Response> | Response;
  const made = async (cost: unknown = 0.01) => {
    const jpg = await sharp(randomBytes(80 * 80 * 3), { raw: { width: 80, height: 80, channels: 3 } }).resize(2_000, 2_000).jpeg().toBuffer();
    return Response.json({ data: [{ b64_json: jpg.toString("base64") }], usage: { cost } });
  };

  const setting = (o: Partial<PhotoAiSetting> = {}) =>
    pool.query(`INSERT INTO platform_settings (key, value) VALUES ('photo_ai', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...PHOTO_AI_DEFAULT, on: true, ...o })]);
  const merchant = async (plan: string | null = "basic"): Promise<Who> => {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`ph${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, plan, plan_paid_until) VALUES ($1, $2, $3, current_date + 20) ON CONFLICT (account_id) DO UPDATE SET name = $2, plan = $3, plan_paid_until = current_date + 20`, [id, `Shop ${k}`, plan]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), id);
    return { id, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  };
  const photoOf = async (who: Who, bytes?: Uint8Array) => {
    const data = bytes ?? new Uint8Array(await sharp(randomBytes(60 * 40 * 3), { raw: { width: 60, height: 40, channels: 3 } }).png().toBuffer());
    const r = await (await import("./media")).putMedia(pool, who.id, "product", data);
    if (!r.ok) throw new Error(r.problem);
    return r.url;
  };
  const hit = async (route: Record<string, any>, method: string, cookie: string, { body, params = {}, query = "", headers = {} }: { body?: unknown; params?: Params; query?: string; headers?: Record<string, string> } = {}) => {
    const req = new NextRequest(`http://${HOST}/api/x${query}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return (await route[method](req, { params: Promise.resolve(params) })) as Response;
  };
  const all = () => import("@/app/api/photo-edits/route");
  const one = () => import("@/app/api/photo-edits/[id]/route");
  const info = async (who: Who) => (await (await hit(await all(), "GET", who.cookie)).json()) as PhotoAiInfo & { on: true };
  const ask = async (who: Who, photo: string, o: Record<string, unknown> = {}, headers = {}) => {
    const r = await hit(await all(), "POST", who.cookie, { body: { photo, style: "studio", accept: true, ...o }, headers });
    return { status: r.status, data: (await r.json()) as any };
  };
  const rowOf = async (id: string) => (await pool.query(`SELECT * FROM photo_edits WHERE id = $1`, [id])).rows[0];
  const settled = (id: string) => vi.waitFor(async () => expect((await rowOf(id)).status).not.toBe("running"), { timeout: 15_000, interval: 40 });
  const makeOne = async (who: Who, photo: string, o: Record<string, unknown> = {}) => {
    const r = await ask(who, photo, o);
    expect(r).toMatchObject({ status: 200, data: { result: "ok" } });
    await settled(r.data.edit.id);
    return r.data.edit.id as string;
  };
  const diwan = async (query: string, cookie = staff) => {
    const r = await hit(await import("@/app/api/diwan/photos/route"), "GET", cookie, { query });
    return { status: r.status, data: (await r.json()) as any };
  };
  const pictureFor = async (id: string, cookie: string) => hit(await import("@/app/api/photo-edits/[id]/picture/route"), "GET", cookie, { params: { id } });
  const staffPicture = async (id: string, which: string, cookie = staff) => hit(await import("@/app/api/diwan/photos/[id]/picture/route"), "GET", cookie, { params: { id }, query: `?which=${which}` });

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const auth = await import("./auth");
    const hash = await auth.hashPassword("Photo-test-1!");
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`ph${++n}@staff.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.rows[0].id), hash, true);
    staff = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);
  afterAll(async () => void (await pool?.end()));
  beforeEach(async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-key");
    asked = [];
    reply = () => made();
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      asked.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return reply();
    });
    await pool.query(`DELETE FROM photo_edits`);
    /* what the other photo tests on the same database set up (packs on sale), as on a new Bastah */
    await pool.query(`DELETE FROM platform_settings WHERE key = 'photo_credits'`);
    await setting();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("starts off, and is off without the server's key", async () => {
    const m = await merchant();
    const photo = await photoOf(m);
    await pool.query(`DELETE FROM platform_settings WHERE key = 'photo_ai'`);
    expect(await info(m)).toEqual({ result: "ok", on: false });
    expect(await ask(m, photo)).toMatchObject({ status: 409, data: { result: "off" } });
    await setting();
    vi.stubEnv("OPENROUTER_API_KEY", "");
    expect(await info(m)).toEqual({ result: "ok", on: false });
    expect(await ask(m, photo)).toMatchObject({ status: 409, data: { result: "off" } });
    expect(asked).toHaveLength(0);
  });

  it("nothing is sent before he accepts; the date is kept once", async () => {
    const m = await merchant();
    const photo = await photoOf(m);
    expect((await info(m)).accepted).toBe(false);
    expect(await ask(m, photo, { accept: undefined })).toMatchObject({ status: 409, data: { result: "accept" } });
    expect(await ask(m, photo, { accept: "yes" })).toMatchObject({ status: 409, data: { result: "accept" } });
    expect(asked).toHaveLength(0);
    const date = async () => (await pool.query(`SELECT photo_ai_accepted_at AS at FROM accounts WHERE id = $1`, [m.id])).rows[0].at as Date | null;
    expect(await date()).toBeNull();
    await makeOne(m, photo);
    const first = await date();
    expect(Date.now() - first!.getTime()).toBeLessThan(60_000);
    await makeOne(m, photo, { accept: undefined });
    await makeOne(m, photo);
    expect(await date()).toEqual(first);
    expect((await info(m)).accepted).toBe(true);
  });

  it("sends the photo without its place, and nothing about the store", async () => {
    const m = await merchant();
    const withPlace = await sharp(randomBytes(300 * 200 * 3), { raw: { width: 300, height: 200, channels: 3 } })
      .withExif({ IFD0: { Make: "SecretPhone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "31/1 57/1 0/1" } }).jpeg().toBuffer();
    expect((await sharp(withPlace).metadata()).exif).toBeTruthy();
    const photo = await photoOf(m, new Uint8Array(withPlace));
    const id = await makeOne(m, photo, { product: "Olive soap", style: "clean" });
    expect(asked).toHaveLength(1);
    const { headers, body } = asked[0];
    expect(headers.Authorization).toBe("Bearer test-key");
    expect(body).toMatchObject({ model: PHOTO_AI_DEFAULT.model, n: 1, aspect_ratio: "3:2", provider: { data_collection: "deny" } });
    const sent = Buffer.from(body.input_references[0].image_url.url.split(",")[1], "base64");
    const meta = await sharp(sent).metadata();
    expect([meta.format, meta.width, meta.height, meta.exif, meta.xmp, meta.iptc]).toEqual(["jpeg", 300, 200, undefined, undefined, undefined]);
    expect(sent.includes("SecretPhone")).toBe(false);
    expect(JSON.stringify({ ...body, input_references: 0 })).not.toMatch(/olive|soap|shop|example\.test/i);
    expect((await rowOf(id)).prompt).toBe(body.prompt);
    /* the new one is our size and format, and has no hidden data either */
    const got = Buffer.from(await (await pictureFor(id, m.cookie)).arrayBuffer());
    const g = await sharp(got).metadata();
    expect([g.format, g.width, g.height, g.exif]).toEqual(["webp", 1_600, 1_600, undefined]);
  });

  it("counts every photo made, Try again too, up to the plan's limit; one that failed isn't counted", async () => {
    await setting({ limits: { basic: 2, growth: 3, pro: 4 } });
    const m = await merchant("basic");
    const photo = await photoOf(m);
    reply = () => Response.json({ error: { message: "upstream" } }, { status: 502 });
    const bad = await makeOne(m, photo);
    expect(await rowOf(bad)).toMatchObject({ status: "failed", picture: null, cost: null });
    expect((await rowOf(bad)).problem).toContain("502");
    expect(await info(m)).toMatchObject({ limit: 2, used: 0, open: [] });
    reply = () => made();
    await makeOne(m, photo);
    const again = await makeOne(m, photo);
    expect(await info(m)).toMatchObject({ limit: 2, used: 2, open: [{ id: again, photo, status: "done" }] });
    expect(await ask(m, photo)).toMatchObject({ status: 409, data: { result: "limit" } });
    expect(asked).toHaveLength(3);
    /* a bigger plan has more; a new month starts again (Jordan's) */
    await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [m.id]);
    expect(await info(m)).toMatchObject({ limit: 3, used: 2 });
    await makeOne(m, photo);
    await pool.query(`UPDATE photo_edits SET created_at = (date_trunc('month', now() AT TIME ZONE 'Asia/Amman') AT TIME ZONE 'Asia/Amman') - interval '1 minute' WHERE account_id = $1`, [m.id]);
    expect(await info(m)).toMatchObject({ limit: 3, used: 0 });
  });

  it("a plan with 0 photos, or 0 for all of Bastah, has no button; a photo made before is still his to answer", async () => {
    await setting();
    const m = await merchant("pro");
    const photo = await photoOf(m);
    const id = await makeOne(m, photo);
    for (const none of [{ limits: { basic: 7, growth: 8, pro: 0 } }, { total: 0 }]) {
      await setting(none);
      expect(await info(await merchant("pro"))).toEqual({ result: "ok", on: false });
      expect(await info(m)).toMatchObject({ on: true, open: [{ id, status: "done" }] });
    }
  });

  it("a store on its free start has Basic's photos", async () => {
    await setting({ limits: { basic: 7, growth: 8, pro: 9 } });
    expect((await info(await merchant(null))).limit).toBe(7);
  });

  it("stops for everyone at Bastah's limit, also when many ask at once", async () => {
    await setting({ total: 3 });
    const stores = await Promise.all(Array.from({ length: 6 }, () => merchant()));
    const photos = await Promise.all(stores.map((m) => photoOf(m)));
    const r = await Promise.all(stores.map((m, i) => ask(m, photos[i])));
    expect(r.map((x) => x.data.result).sort()).toEqual(["full", "full", "full", "ok", "ok", "ok"]);
    await Promise.all(r.filter((x) => x.data.result === "ok").map((x) => settled(x.data.edit.id)));
    expect(asked).toHaveLength(3);
    expect((await info(stores[0])).full).toBe(true);
  });

  it("a double press makes one photo: the second meets the first", async () => {
    let let_go = () => {};
    const wait = new Promise<void>((r) => (let_go = r));
    reply = async () => (await wait, made());
    const m = await merchant();
    const photo = await photoOf(m);
    const r = await Promise.all([ask(m, photo), ask(m, photo), ask(m, photo, { style: "real" })]);
    expect(r.map((x) => x.data.result).sort()).toEqual(["busy", "busy", "ok"]);
    expect(new Set(r.map((x) => x.data.edit.id)).size).toBe(1);
    let_go();
    await settled(r[0].data.edit.id);
    expect(asked).toHaveLength(1);
    expect((await info(m)).used).toBe(1);
  });

  it("only a photo of his own store, of a kind that can be sent", async () => {
    const [a, b] = await Promise.all([merchant(), merchant()]);
    const theirs = await photoOf(b);
    for (const photo of [theirs, "https://example.com/a.jpg", "/media/none", `${theirs}?x=1`, "data:image/png;base64,AAAA", ""]) expect((await ask(a, photo)).status, photo).toBe(400);
    expect((await ask(a, await photoOf(a), { style: "<b>" })).status).toBe(400);
    expect((await ask({ id: "", cookie: "" }, theirs)).status).toBe(401);
    expect(asked).toHaveLength(0);
  });

  it("another store can't read, use or drop his new photo", async () => {
    const [a, b] = await Promise.all([merchant(), merchant()]);
    const id = await makeOne(a, await photoOf(a));
    for (const method of ["GET", "POST", "DELETE"]) expect((await hit(await one(), method, b.cookie, { params: { id }, ...(method === "GET" ? {} : { body: {} }) })).status, method).toBe(404);
    expect((await pictureFor(id, b.cookie)).status).toBe(404);
    expect((await pictureFor(id, "")).status).toBe(401);
    expect((await rowOf(id)).status).toBe("done");
    expect((await info(b)).open).toEqual([]);
  });

  it("Use keeps the new photo as a file of the store, once, and never touches the original", async () => {
    const m = await merchant();
    const photo = await photoOf(m);
    const files = async () => (await pool.query(`SELECT id, sha256 FROM media WHERE account_id = $1 ORDER BY id`, [m.id])).rows;
    const before = await files();
    const id = await makeOne(m, photo);
    expect(await files()).toEqual(before);
    const use = async () => (await hit(await one(), "POST", m.cookie, { params: { id }, body: {} })).json();
    const [x, y] = [await use(), await use()];
    expect(x).toMatchObject({ result: "ok", url: expect.stringMatching(/^\/media\//) });
    expect(y).toEqual(x);
    expect(x.url).not.toBe(photo);
    const after = await files();
    expect(after).toHaveLength(before.length + 1);
    expect(after).toEqual(expect.arrayContaining(before));
    expect(await rowOf(id)).toMatchObject({ status: "used", picture: null });
  });

  it("offers only his last one: not an older one after Use, but the good one before a failure", async () => {
    const m = await merchant();
    const photo = await photoOf(m);
    const first = await makeOne(m, photo);
    reply = () => Response.json({}, { status: 502 });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await makeOne(m, photo);
    expect((await info(m)).open.map((e) => e.id)).toEqual([first]);
    reply = () => made();
    const second = await makeOne(m, photo);
    expect((await info(m)).open.map((e) => e.id)).toEqual([second]);
    await hit(await one(), "POST", m.cookie, { params: { id: second }, body: {} });
    expect((await info(m)).open).toEqual([]);
  });

  it("a new photo he hasn't answered stays offered beside another photo's, for as long as it is kept", async () => {
    const m = await merchant();
    const [a, b] = [await photoOf(m), await photoOf(m)];
    const first = await makeOne(m, a);
    const second = await makeOne(m, b);
    await pool.query(`UPDATE photo_edits SET created_at = now() - interval '9 days' WHERE id = $1`, [first]);
    expect((await info(m)).open.map((e) => [e.id, e.photo]).sort()).toEqual([[first, a], [second, b]].sort());
    await hit(await one(), "DELETE", m.cookie, { params: { id: second } });
    expect((await info(m)).open.map((e) => e.id)).toEqual([first]);
    await pool.query(`UPDATE photo_edits SET picture = NULL WHERE id = $1`, [first]);
    expect((await info(m)).open).toEqual([]);
  });

  it("a moving picture, or one that can't be opened, is told at once and never sent", async () => {
    const m = await merchant();
    const { default: sharp } = await import("sharp");
    const frame = (c: string) => sharp({ create: { width: 40, height: 40, channels: 3, background: c } }).png().toBuffer();
    const moving = await sharp([await frame("red"), await frame("blue")], { join: { animated: true } }).webp().toBuffer();
    expect((await sharp(moving).metadata()).pages).toBe(2);
    const { putMedia } = await import("./media");
    const kept = await putMedia(pool, m.id, "product", moving);
    if (!kept.ok) throw new Error(kept.problem);
    const r = await hit(await all(), "POST", m.cookie, { body: { photo: kept.url, style: "studio", accept: true } });
    expect([r.status, (await r.json()).result]).toEqual([400, "invalid"]);
    expect((await pool.query(`SELECT 1 FROM photo_edits WHERE account_id = $1`, [m.id])).rowCount).toBe(0);
  });

  it("money the service took for a photo that failed is in Diwan's cost, and a refusal says so", async () => {
    const m = await merchant();
    const photo = await photoOf(m);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const cost = async () => (await diwan("?view=overview")).data.costUsd as number;
    const before = await cost();
    reply = () => Response.json({ data: [{ b64_json: Buffer.from("not a picture").toString("base64") }], usage: { cost: 0.04 } });
    await makeOne(m, photo);
    reply = () => Response.json({ data: [], usage: { cost: 0.02 } });
    await makeOne(m, photo);
    expect((await cost()) - before).toBeCloseTo(0.06, 6);
    reply = () => Response.json({ error: { message: "policy" } }, { status: 403 });
    const id = await makeOne(m, photo);
    expect((await cost()) - before).toBeCloseTo(0.06, 6);
    expect(((await (await hit(await one(), "GET", m.cookie, { params: { id } })).json()) as any).edit).toMatchObject({ status: "failed", refused: true });
  });

  it("is kept for the days he was told, or fewer, never more", async () => {
    const { clearOldPhotos } = await import("./photoAi");
    const m = await merchant();
    const photo = await photoOf(m);
    await setting({ keepDays: 10 });
    const short = await makeOne(m, photo);
    await setting({ keepDays: 90 });
    const long = await makeOne(m, photo);
    await pool.query(`UPDATE photo_edits SET created_at = now() - interval '11 days' WHERE account_id = $1`, [m.id]);
    await clearOldPhotos(pool);
    expect([(await rowOf(short)).picture === null, (await rowOf(long)).picture === null]).toEqual([true, false]);
    await setting({ keepDays: 5 });
    await clearOldPhotos(pool);
    expect((await rowOf(long)).picture).toBeNull();
  });

  it("Cancel stops offering it, still counts it, and leaves it to staff", async () => {
    const m = await merchant();
    const id = await makeOne(m, await photoOf(m));
    expect((await hit(await one(), "DELETE", m.cookie, { params: { id } })).status).toBe(200);
    expect(await info(m)).toMatchObject({ used: 1, open: [] });
    expect((await hit(await one(), "POST", m.cookie, { params: { id }, body: {} })).status).toBe(409);
    expect((await staffPicture(id, "result")).status).toBe(200);
  });

  it("every kind of failure is said and gives the photo back", async () => {
    const m = await merchant();
    const photo = await photoOf(m);
    const fails: [string, () => Response | Promise<Response>][] = [
      ["setup", () => Response.json({ error: { message: "no credit" } }, { status: 402 })],
      ["busy", () => Response.json({}, { status: 429 })],
      ["refused", () => Response.json({ error: { message: "policy" } }, { status: 403 })],
      ["answer", () => Response.json({ data: [{ b64_json: Buffer.from("not a picture").toString("base64") }] })],
      ["answer", () => Response.json({ data: [] })],
      ["busy", () => Promise.reject(new TypeError("down"))],
      ["slow", () => Promise.reject(new DOMException("late", "TimeoutError"))],
    ];
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const [why, answer] of fails) {
      reply = answer;
      const id = await makeOne(m, photo);
      const r = await rowOf(id);
      expect([r.status, String(r.problem).split(":")[0]]).toEqual(["failed", why]);
      expect(((await (await hit(await one(), "GET", m.cookie, { params: { id } })).json()) as any).edit.status).toBe("failed");
    }
    expect((await info(m)).used).toBe(0);
  });

  it("one cut off by a restart fails after five minutes, and he can ask again", async () => {
    const m = await merchant();
    const photo = await photoOf(m);
    await makeOne(m, photo);
    await pool.query(`INSERT INTO photo_edits (account_id, photo, style, prompt, model, created_at) VALUES ($1, 'x', 'clean', 'p', 'm', now() - interval '6 minutes')`, [m.id]);
    expect(await info(m)).toMatchObject({ used: 1 });
    await makeOne(m, photo);
  });

  it("an unused photo's picture goes after Diwan's days, its record stays; with the store everything goes", async () => {
    await setting({ keepDays: 10 });
    const m = await merchant();
    const photo = await photoOf(m);
    const [old, dropped, fresh] = [await makeOne(m, photo), await makeOne(m, photo), await makeOne(m, photo)];
    await hit(await one(), "DELETE", m.cookie, { params: { id: dropped } });
    await pool.query(`UPDATE photo_edits SET created_at = now() - interval '10 days 1 minute' WHERE id = ANY($1::bigint[])`, [[old, dropped]]);
    await pool.query(`UPDATE photo_edits SET created_at = now() - interval '9 days 23 hours' WHERE id = $1`, [fresh]);
    const { clearOldPhotos } = await import("./photoAi");
    await clearOldPhotos(pool);
    expect([(await rowOf(old)).picture, (await rowOf(dropped)).picture]).toEqual([null, null]);
    expect((await rowOf(fresh)).picture).not.toBeNull();
    expect((await staffPicture(old, "result")).status).toBe(404);
    const list = (await diwan(`?shop=${m.id}`)).data.rows as PhotoRow[];
    expect(list.map((r) => [r.id, r.kept])).toEqual([[fresh, true], [dropped, false], [old, false]]);
    await pool.query(`DELETE FROM accounts WHERE id = $1`, [m.id]);
    expect((await pool.query(`SELECT 1 FROM photo_edits WHERE account_id = $1`, [m.id])).rowCount).toBe(0);
  });

  describe("Diwan's Photos page", () => {
    it("is for signed-in staff only, its pictures too, and gives no store's public address", async () => {
      const m = await merchant();
      const id = await makeOne(m, await photoOf(m));
      for (const cookie of ["", m.cookie]) {
        for (const q of ["", "?view=overview", "?view=stores"]) expect((await diwan(q, cookie)).status, q).toBe(401);
        for (const w of ["original", "result"]) expect((await staffPicture(id, w, cookie)).status).toBe(401);
      }
      for (const w of ["original", "result"]) {
        const r = await staffPicture(id, w);
        expect(r.status).toBe(200);
        expect(r.headers.get("cache-control")).toBe("private, no-store");
      }
      expect(JSON.stringify((await diwan("")).data)).not.toContain("/media/");
    });

    it("says what was sent, made and paid, and filters by store, day, style and status", async () => {
      const [a, b] = [await merchant("pro"), await merchant()];
      const [pa, pb] = [await photoOf(a), await photoOf(b)];
      const used = await makeOne(a, pa, { style: "clean", product: "Olive soap" });
      await hit(await one(), "POST", a.cookie, { params: { id: used }, body: {} });
      reply = () => made("free");
      const unused = await makeOne(a, pa, { style: "real" });
      vi.spyOn(console, "warn").mockImplementation(() => {});
      reply = () => Response.json({ error: { message: "policy" } }, { status: 403 });
      const failed = await makeOne(b, pb, { style: "clean" });
      const { data } = await diwan("");
      expect(data.rows.map((r: PhotoRow) => [r.id, r.fate, r.style, r.costUsd])).toEqual([[failed, "failed", "clean", null], [unused, "unused", "real", null], [used, "used", "clean", 0.01]]);
      expect(data.rows[2]).toMatchObject({ shopId: a.id, product: "Olive soap", prompt: asked[0].body.prompt, model: PHOTO_AI_DEFAULT.model, kept: true });
      expect(data.rows[0].problem).toContain("policy");
      const ids = async (q: string) => (await diwan(q)).data.rows.map((r: PhotoRow) => r.id);
      expect(await ids(`?shop=${b.id}`)).toEqual([failed]);
      expect(await ids("?style=real")).toEqual([unused]);
      expect(await ids("?status=used")).toEqual([used]);
      expect(await ids("?status=failed&style=real")).toEqual([]);
      await pool.query(`UPDATE photo_edits SET created_at = '2026-03-10T22:30:00Z' WHERE id = $1`, [used]);
      /* 1:30 at night in Jordan on the 11th */
      expect(await ids("?from=2026-03-11&to=2026-03-11")).toEqual([used]);
      expect(await ids("?to=2026-03-10")).toEqual([]);
      expect((await diwan("?view=overview")).data).toMatchObject({ made: 1, failed: 1, total: 3_000, costUsd: 0.01, keepDays: 30, on: true, ready: true });
      /* this test's stores: the other photo tests' stores with bought photos stay on the same database */
      const stores = (await diwan("?view=stores")).data.rows.filter((r: any) => [a.id, b.id].includes(r.id));
      expect(stores.map((r: any) => [r.id, r.used, r.limit, r.all])).toEqual([[a.id, 1, 300, 2], [b.id, 0, 30, 0]]);
    });

    it("gives 30 at a time", async () => {
      const m = await merchant();
      await pool.query(`INSERT INTO photo_edits (account_id, photo, style, prompt, model, status) SELECT $1, 'x', 'clean', 'p', 'm', 'failed' FROM generate_series(1, 31)`, [m.id]);
      const first = (await diwan("")).data;
      expect(first.rows).toHaveLength(30);
      const rest = (await diwan(`?before=${first.next}`)).data;
      expect([rest.rows.length, rest.next]).toEqual([1, null]);
    });
  });
});
