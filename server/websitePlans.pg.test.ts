/* The website says the plans as Diwan has them now, on a real Postgres. It writes rows, so it runs only with a database on
   this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../plans_test npx vitest run server/websitePlans.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PLANS_DEFAULT, type PlansSetting } from "@/components/plans";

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

describe.skipIf(!ok)("the plans on the website", () => {
  let pool: import("pg").Pool;
  let cookie = "";
  const save = async (value: unknown, was: unknown) => {
    const { PUT } = await import("@/app/api/diwan/settings/route");
    const req = new NextRequest(`http://${HOST}/x`, { method: "PUT", headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json" }, body: JSON.stringify({ key: "plans", value, was }) });
    return (await PUT(req, {} as never)).status;
  };
  const now = async () => (await import("./websitePlans")).websitePlans();
  const more: PlansSetting = { ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, products: 150 } } };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await pool.query(`DELETE FROM platform_settings WHERE key = 'plans'`);
    const hash = await (await import("./auth")).hashPassword("Plans-test-1!");
    const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`wpl${Date.now()}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(rows[0].id), hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  });
  afterEach(() => (revalidatePath.mockClear(), vi.unstubAllEnvs()));
  afterAll(async () => void (await pool.query(`DELETE FROM platform_settings WHERE key = 'plans'`)));

  it("follow a limit saved in Diwan, and the pages are drawn again at once in both languages", async () => {
    expect(await now()).toEqual(PLANS_DEFAULT);
    expect(await save(more, PLANS_DEFAULT)).toBe(200);
    expect(await now()).toEqual(more);
    expect(revalidatePath.mock.calls.map(([p]) => p)).toEqual(expect.arrayContaining(["/", "/en", "/pricing", "/en/pricing", "/faq", "/en/faq", "/blog/online-store-cost-jordan", "/en/blog/online-store-cost-jordan"]));
  });
  it("stay when the save is refused", async () => {
    expect(await save({ ...more, freeOrders: 0 }, more)).toBe(400);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("are the code's while the app is built, with no database", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect(await now()).toEqual(PLANS_DEFAULT);
  });
});
