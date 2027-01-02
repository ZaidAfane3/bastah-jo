/* The merchant's Meta Pixel ID on a real Postgres: who may save it, what is kept, and when the public store gets it.
   It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this
   computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../pixel_test npx vitest run server/metaPixel.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PLANS_DEFAULT, type PlanId } from "@/components/plans";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const ID = "123456789012345";

describe.skipIf(!ok)("Meta Pixel on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let route: typeof import("@/app/api/meta-pixel/route");

  const req = (method = "GET", body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}/api/meta-pixel`, {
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
    const put = async (v: unknown, body: object = { id: v }) => {
      const r = await route.PUT(req("PUT", body, cookie), { params: Promise.resolve({}) } as never);
      return { status: r.status, body: await r.json() };
    };
    const get = async () => (await route.GET(req("GET", undefined, cookie), { params: Promise.resolve({}) } as never)).json();
    const shown = async () => ((await (await import("./publicStore")).publicStore(slug)) as { pixel?: string }).pixel;
    const setPlan = (p: PlanId | null) => pool.query(`UPDATE shops SET plan = $2 WHERE account_id = $1`, [id, p]);
    const flip = (on: boolean) => put(null, { on });
    return { id, slug, put, flip, get, shown, setPlan };
  }

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify(PLANS_DEFAULT)]);
    route = await import("@/app/api/meta-pixel/route");
  }, 120_000);
  afterAll(async () => void (await pool?.end()));

  it("Launch and Growth save it, and the public store gets it; taken away, it is gone from the store", async () => {
    for (const plan of ["growth", "pro"] as const) {
      const s = await store(plan);
      expect(await s.shown()).toBeUndefined();
      expect(await s.put(ID)).toEqual({ status: 200, body: { result: "ok", id: ID, on: true } });
      expect(await s.get()).toMatchObject({ result: "ok", allowed: true, live: true, id: ID, on: true });
      expect(await s.shown()).toBe(ID);
      expect((await s.put("")).status).toBe(200);
      expect(await s.shown()).toBeUndefined();
    }
  });

  it("Start and the free start are refused, and nothing is kept", async () => {
    for (const plan of ["basic", null] as const) {
      const s = await store(plan);
      expect(await s.put(ID)).toMatchObject({ status: 403, body: { result: "plan", plan: "growth" } });
      expect(await s.get()).toMatchObject({ allowed: false, from: "growth", id: "" });
    }
  });

  it("only digits are ever kept", async () => {
    const s = await store("growth");
    for (const bad of ["12345", "1".repeat(21), `${ID} `, `<script>fbq('init','${ID}')</script>`, `${ID}');alert(1)//`, "١٢٣٤٥٦٧٨٩٠١", Number(ID), null, [ID], { id: ID }, undefined]) expect((await s.put(bad)).status, String(bad)).toBe(400);
    expect((await s.get()).id).toBe("");
    await expect(pool.query(`UPDATE shops SET meta_pixel = 'x' WHERE account_id = $1`, [s.id])).rejects.toThrow();
  });

  it("a lower plan stops it in the store at once and keeps the number; it can still be removed", async () => {
    const s = await store("growth");
    await s.put(ID);
    await s.setPlan("basic");
    expect(await s.shown()).toBeUndefined();
    expect(await s.get()).toMatchObject({ allowed: false, id: ID });
    await s.setPlan("growth");
    expect(await s.shown()).toBe(ID);
    await s.setPlan("basic");
    expect((await s.put("")).status).toBe(200);
    expect((await s.get()).id).toBe("");
  });

  it("never on a paused store or its loading screen, and one store's never reaches another", async () => {
    const [a, b] = [await store("growth"), await store("growth")];
    await a.put(ID);
    expect(await b.shown()).toBeUndefined();
    const { storeRows, storeLoadingLook, publicStore } = await import("./publicStore");
    const rows = await storeRows(a.slug);
    if (!rows) throw new Error("the store has no rows");
    expect(JSON.stringify(await storeLoadingLook(rows))).not.toContain(ID);
    await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [a.id]);
    expect(JSON.stringify(await publicStore(a.slug))).not.toContain(ID);
  });

  it("his own switch: off, the store has none and the ID stays, also when he changes it; removed and saved again, it is on", async () => {
    const s = await store("growth");
    const other = "555555555555555";
    /* nothing saved: nothing to switch */
    expect((await s.flip(false)).body).toMatchObject({ result: "ok", id: "", on: true });
    await s.put(ID);
    expect((await s.flip(false)).body).toEqual({ result: "ok", id: ID, on: false });
    expect(await s.shown()).toBeUndefined();
    expect((await s.put(other)).body).toEqual({ result: "ok", id: other, on: false });
    expect(await s.shown()).toBeUndefined();
    await s.flip(true);
    expect(await s.shown()).toBe(other);
    await s.flip(false);
    await s.put("");
    expect((await s.put(ID)).body).toEqual({ result: "ok", id: ID, on: true });
    /* a lower plan can switch it off, not on */
    await s.setPlan("basic");
    expect((await s.flip(false)).status).toBe(200);
    expect(await s.flip(true)).toMatchObject({ status: 403, body: { result: "plan" } });
  });

  it("switched off in Diwan: no store has it, and the merchant is told; on again, it is back", async () => {
    const s = await store("pro");
    await s.put(ID);
    const diwan = (on: boolean) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ('meta_pixel', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ on })]);
    try {
      await diwan(false);
      expect(await s.shown()).toBeUndefined();
      expect(await s.get()).toMatchObject({ live: false, id: ID, on: true });
      await diwan(true);
      expect(await s.shown()).toBe(ID);
    } finally {
      await pool.query(`DELETE FROM platform_settings WHERE key = 'meta_pixel'`);
    }
  });

  it("signed out: refused", async () => {
    expect((await route.PUT(req("PUT", { id: ID }), { params: Promise.resolve({}) } as never)).status).toBe(401);
  });
});
