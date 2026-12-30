/* The merchant's side of paying for a plan (app/api/plan/pay, server/planPay.ts) on a real Postgres. It writes rows, so
   it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on
   this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../planpay_test npx vitest run server/planPay.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { payOutcome, type PlanPayInfo } from "@/components/planPay";
import { PLANS_DEFAULT } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";

describe.skipIf(!ok)("paying for a plan on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const setting = (key: string, value: unknown) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  const open = () => setting("plan_cliq", { cliq: "TESTNAME", name: "Test Holder" });

  /* the receipt every request needs (server/transferReceipts.ts): one of his own */
  const receipts = new Map<string, string>();
  const receiptFor = async (account: string) => {
    if (!receipts.has(account)) receipts.set(account, ((await (await import("./transferReceipts")).keepReceipt(account, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id);
    return receipts.get(account)!;
  };

  const call = async (method: "GET" | "POST" | "DELETE", who: { cookie: string; id?: string }, body?: unknown, headers: Record<string, string> = {}) => {
    if (method === "POST" && who.id && body && typeof body === "object" && "reference" in body) body = { receipt: await receiptFor(who.id), ...body };
    const route = await import("@/app/api/plan/pay/route");
    const req = new NextRequest(`http://${HOST}/api/plan/pay`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie: who.cookie, "content-type": "application/json", ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const res = (await route[method](req, {} as never)) as Response;
    return { status: res.status, data: (await res.json()) as Record<string, any> };
  };
  async function store(plan: string | null = null, paidUntil: string | null = null) {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`p${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan, plan_paid_until) VALUES ($1, $2, $2, 9, true, $3, $4::date)
       ON CONFLICT (account_id) DO UPDATE SET plan = $3, plan_paid_until = $4::date`,
      [id, `pay-${k}`, plan, paidUntil],
    );
    await (await import("./storeNumber")).giveStoreNumber(pool, id);
    const { startSession } = await import("./auth");
    const res = NextResponse.json({});
    await startSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), id);
    return { id, email: `p${k}@example.test`, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const kept = async (id: string) => (await pool.query(`SELECT id, plan, amount::float AS amount, reference, status FROM plan_requests WHERE account_id = $1 ORDER BY id`, [id])).rows;
  const paid = (reference = "REF 1", plan = "growth", price: unknown = 19.99) => ({ plan, price, reference });

  beforeAll(async () => {
    pool = await (await import("./db")).db();
  }, 60_000);
  beforeEach(async () => {
    await setting("plans", PLANS_DEFAULT);
    await open();
  });

  it("the page's facts: where to pay, his store number, and one month of each plan", async () => {
    const s = await store("growth", storeToday());
    const { status, data } = await call("GET", s);
    expect(status).toBe(200);
    const info = data as PlanPayInfo;
    expect(info).toMatchObject({ cliq: { cliq: "TESTNAME", name: "Test Holder" }, plan: "growth", paidUntil: storeToday(), request: null });
    expect(info.storeNumber).toMatch(/^\d{5}$/);
    const now = { plan: "growth" as const, paidUntil: storeToday(), planDay: null };
    expect(info.plans.map((p) => [p.id, p.until])).toEqual((["basic", "growth", "pro"] as const).map((id) => [id, payOutcome(PLANS_DEFAULT, now, id, storeToday()).until]));
    expect((await call("GET", { cookie: "" })).status).toBe(401);
  });

  it("keeps one waiting request, at the plan's price, and changes no plan", async () => {
    const s = await store();
    const r = await call("POST", s, paid("  REF 1 "));
    expect(r).toMatchObject({ status: 200, data: { result: "ok", request: { plan: "growth", amount: 19.99, reference: "REF 1", status: "waiting" } } });
    expect(await call("POST", s, paid("REF 2", "pro", 39.99))).toMatchObject({ status: 409, data: { result: "waiting" } });
    expect(await kept(s.id)).toHaveLength(1);
    expect((await pool.query(`SELECT plan FROM shops WHERE account_id = $1`, [s.id])).rows[0].plan).toBeNull();
    expect((await call("GET", s)).data.request).toMatchObject({ reference: "REF 1", status: "waiting" });
    /* Home and Settings say it is being checked, until staff answer */
    const { planForMerchant } = await import("./plans");
    expect([(await planForMerchant(s.id)).checking, (await planForMerchant((await store()).id)).checking]).toEqual([true, false]);
    await pool.query(`UPDATE plan_requests SET status = 'refused', decided_at = now() WHERE account_id = $1`, [s.id]);
    expect((await planForMerchant(s.id)).checking).toBe(false);
    /* as the bank writes it, whatever keyboard he has */
    const ar = await store();
    expect((await call("POST", ar, paid("٥٥٠ ١٢"))).data).toMatchObject({ request: { reference: "550 12" } });
  });

  it("two sent at the same moment: one is kept, the other is told", async () => {
    const s = await store();
    const both = await Promise.all([call("POST", s, paid("REF A")), call("POST", s, paid("REF B"))]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await kept(s.id)).toHaveLength(1);
  });

  it("refuses what is not right, and keeps nothing", async () => {
    const s = await store();
    for (const b of [{}, paid("ab"), paid("x".repeat(41)), paid("REF", "gold"), paid("REF", "growth", "19.99"), { plan: "growth", price: 19.99 }]) expect(await call("POST", s, b), JSON.stringify(b)).toMatchObject({ status: 400, data: { result: "invalid" } });
    const t = await store();
    /* the price moved since he opened the page: the new one is said, his is never taken */
    await setting("plans", { ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, growth: { ...PLANS_DEFAULT.plans.growth, price: 24.5 } } });
    expect(await call("POST", t, paid())).toMatchObject({ status: 409, data: { result: "price-changed", price: 24.5 } });
    await setting("plan_cliq", { cliq: "", name: "" });
    expect(await call("POST", t, paid("REF", "growth", 24.5))).toMatchObject({ status: 409, data: { result: "not-open" } });
    await open();
    /* another site, or a tab left on another account */
    expect((await call("POST", t, paid(), { origin: "https://evil.example" })).status).toBe(403);
    const { ACCOUNT_HEADER } = await import("@/components/session");
    expect(await call("POST", t, paid("REF", "growth", 24.5), { [ACCOUNT_HEADER]: encodeURIComponent(s.email) })).toMatchObject({ status: 409, data: { result: "other-account" } });
    expect([...(await kept(s.id)), ...(await kept(t.id))]).toEqual([]);
  });

  /* DELETE: only for pages opened before another request replaced withdrawing (app/api/plan/pay) */
  it("takes back only his own waiting request; a refused one is shown with its reason and he sends another", async () => {
    const [s, other] = [await store(), await store()];
    const id = (await call("POST", s, paid())).data.request.id as string;
    await call("DELETE", other, { id });
    expect(await kept(s.id)).toHaveLength(1);
    expect((await call("DELETE", s, { id: "1; DROP" })).status).toBe(400);
    expect(await call("DELETE", s, { id })).toMatchObject({ status: 200, data: { result: "ok" } });
    expect(await kept(s.id)).toEqual([]);
    /* taken back already, on another device: it is gone, as he asked */
    expect(await call("DELETE", s, { id })).toMatchObject({ status: 200, data: { result: "ok" } });

    const again = (await call("POST", s, paid("REF 9"))).data.request.id as string;
    await pool.query(`UPDATE plan_requests SET status = 'refused', reason = 'No such transfer', decided_at = now() WHERE id = $1`, [again]);
    expect(await call("DELETE", s, { id: again })).toMatchObject({ status: 409, data: { result: "decided" } });
    expect((await call("GET", s)).data.request).toMatchObject({ status: "refused", reason: "No such transfer" });
    expect((await call("POST", s, paid("REF 10"))).status).toBe(200);
    expect((await kept(s.id)).map((r) => r.status)).toEqual(["refused", "waiting"]);
    /* once received, that is told for 2 days */
    await pool.query(`UPDATE plan_requests SET status = 'received', decided_at = now() WHERE account_id = $1 AND status = 'waiting'`, [s.id]);
    expect((await call("GET", s)).data.request).toMatchObject({ reference: "REF 10", status: "received" });
    await pool.query(`UPDATE plan_requests SET decided_at = now() - interval '3 days' WHERE account_id = $1 AND status = 'received'`, [s.id]);
    expect((await call("GET", s)).data.request).toBeNull();
  });

  it("another request takes the place of the one that waits: a new id, the first one's moment, and only that one", async () => {
    const [s, other] = [await store("growth", storeToday()), await store()];
    const first = (await call("POST", s, paid("WRONG 1"))).data.request.id as string;
    await pool.query(`UPDATE plan_requests SET created_at = now() - interval '2 days' WHERE id = $1`, [first]);
    const at = (await call("GET", s)).data.request.sentAt;
    const theirs = (await call("POST", other, paid("THEIRS"))).data.request.id as string;
    const one = async () => (await kept(s.id)).map((r) => [String(r.id) === first, r.reference, r.status]);

    /* refused for any reason: the first stays as it was */
    for (const [b, status, result] of [
      [{ ...paid("RIGHT 1"), replaces: theirs }, 409, "waiting"], [{ ...paid("RIGHT 1"), replaces: "1; DROP" }, 400, "invalid"], [{ ...paid("RIGHT 1"), replaces: 7 }, 400, "invalid"],
      [{ ...paid("RIGHT 1", "growth", 5), replaces: first }, 409, "price-changed"], [{ ...paid("RIGHT 1"), cliq: "OLDNAME", replaces: first }, 409, "cliq-changed"], [{ ...paid("x"), replaces: first }, 400, "invalid"],
    ] as const)
      expect(await call("POST", s, b), JSON.stringify(b)).toMatchObject({ status, data: { result } });
    expect(await one()).toEqual([[true, "WRONG 1", "waiting"]]);

    /* sent twice, its first answer lost, and from another tab: one new request */
    const { REQUEST_KEY } = await import("@/components/sendChange");
    const right = { ...paid("RIGHT 1", "pro", 39.99), replaces: first };
    const key = { [REQUEST_KEY]: `again-${s.id}-0123456789` };
    const both = await Promise.all([call("POST", s, right, key), call("POST", s, right, key)]);
    for (const r of both) expect(r).toMatchObject({ status: 200, data: { result: "ok", request: { plan: "pro", amount: 39.99, reference: "RIGHT 1", sentAt: at, status: "waiting" } } });
    expect(both[0].data.request.id).toBe(both[1].data.request.id);
    expect(await call("POST", s, { ...right, reference: "OTHER TAB" })).toMatchObject({ status: 409, data: { result: "waiting" } });
    expect(await one()).toEqual([[false, "RIGHT 1", "waiting"]]);
    expect((await kept(other.id)).map((r) => String(r.id))).toEqual([theirs]);

    /* staff answered it meanwhile: nothing is saved */
    for (const status of ["refused", "received"]) {
      await pool.query(`UPDATE plan_requests SET status = $2, decided_at = now() WHERE id = $1`, [theirs, status]);
      expect(await call("POST", other, { ...paid("RIGHT 2"), replaces: theirs })).toMatchObject({ status: 409, data: { result: "decided" } });
      expect(await kept(other.id)).toHaveLength(1);
    }
  });

  it("the same number sent again after a refusal is a new request, also when the first press never got its answer", async () => {
    const s = await store();
    const { REQUEST_KEY } = await import("@/components/sendChange");
    const key = { [REQUEST_KEY]: `lost-${s.id}-0123456789` };
    const first = (await call("POST", s, paid("LOST 1"), key)).data.request.id as string;
    /* sent twice while it waits: still one */
    expect((await call("POST", s, paid("LOST 1"), key)).data.request.id).toBe(first);
    await pool.query(`UPDATE plan_requests SET status = 'refused', reason = 'Not in the bank yet', decided_at = now() WHERE id = $1`, [first]);
    const again = await call("POST", s, paid("LOST 1"), key);
    expect(again).toMatchObject({ status: 200, data: { result: "ok", request: { status: "waiting" } } });
    expect(again.data.request.id).not.toBe(first);
    expect((await kept(s.id)).map((r) => r.status)).toEqual(["refused", "waiting"]);
  });

  it("a refusal is over once staff recorded a payment by hand after it, not by one from before", async () => {
    const s = await store("growth", storeToday());
    const pay = (ago: string) => pool.query(`INSERT INTO payments (account_id, amount, method, paid_on, created_at) VALUES ($1, 39.99, 'cliq', current_date, now() - $2::interval)`, [s.id, ago]);
    await pay("5 days");
    const id = (await call("POST", s, paid("REF 7", "pro", 39.99))).data.request.id as string;
    await pool.query(`UPDATE plan_requests SET status = 'refused', reason = 'Not found', decided_at = now() - interval '1 day' WHERE id = $1`, [id]);
    expect((await call("GET", s)).data.request).toMatchObject({ status: "refused" });
    await pay("1 hour");
    expect((await call("GET", s)).data.request).toBeNull();
  });

  it("refuses a request that names a CliQ name replaced since the page opened", async () => {
    const s = await store();
    expect(await call("POST", s, { ...paid(), cliq: "OLDNAME" })).toMatchObject({ status: 409, data: { result: "cliq-changed" } });
    expect(await kept(s.id)).toEqual([]);
    expect((await call("POST", s, { ...paid(), cliq: "TESTNAME" })).status).toBe(200);
  });

  it("10 tries in an hour, then slow down", async () => {
    const s = await store();
    for (let i = 0; i < 10; i++) await call("POST", s, {});
    expect(await call("POST", s, paid())).toMatchObject({ status: 429, data: { result: "slow-down" } });
  });
});
