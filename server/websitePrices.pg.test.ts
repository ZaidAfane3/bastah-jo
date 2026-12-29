/* The themes' prices on the website are the theme store's own, on a real Postgres. It writes rows, so it runs only with a
   database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../prices_test npx vitest run server/websitePrices.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_PRICES } from "@/components/themePrices";

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";

describe.skipIf(!ok)("the themes' prices on the website", () => {
  let pool: import("pg").Pool;
  let cookie = "";
  const save = async (id: string, body: object) => {
    const { PATCH } = await import("@/app/api/diwan/themes/[id]/route");
    const req = new NextRequest(`http://${HOST}/x`, { method: "PATCH", headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await PATCH(req, { params: Promise.resolve({ id }) } as never)).status;
  };
  const now = async () => (await import("./websitePrices")).websitePrices();

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const hash = await (await import("./auth")).hashPassword("Price-test-1!");
    const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`wp${Date.now()}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(rows[0].id), hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  });
  beforeEach(async () => {
    revalidatePath.mockClear();
    await pool.query(`UPDATE catalog_themes SET status = 'live', price = CASE id WHEN 'lamma' THEN 39 WHEN 'atelier' THEN 19.99 ELSE 0 END WHERE source = 'code'`);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("start as the prices written in the code", async () => {
    expect(await now()).toEqual(THEME_PRICES);
  });
  it("follow a price saved in Diwan, and the pages are drawn again at once", async () => {
    expect(await save("wishah", { price: 12.5 })).toBe(200);
    expect(await now()).toMatchObject({ wishah: 12.5, lamma: 39 });
    const made = revalidatePath.mock.calls.map(([p]) => p);
    expect(made).toEqual(expect.arrayContaining(["/solutions/themes", "/en/solutions/themes", "/industries/fashion", "/en/industries/fashion"]));
    expect(made).not.toContain("/solutions/payments");
  });
  it("say nothing for a theme taken out of the store", async () => {
    expect(await save("lamma", { status: "hidden" })).toBe(200);
    expect(await now()).not.toHaveProperty("lamma");
    expect(revalidatePath).toHaveBeenCalled();
  });
  it("leave the pages alone when something else is saved, or the save is refused", async () => {
    expect(await save("lamma", { featured: true })).toBe(200);
    expect(await save("lamma", { price: -1 })).toBe(400);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("are the code's while the app is built, with no database", async () => {
    await pool.query(`UPDATE catalog_themes SET price = 5 WHERE id = 'lamma'`);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect((await now()).lamma).toBe(39);
  });
});
