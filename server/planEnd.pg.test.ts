/* A store whose paid plan ended is closed to its customers (server/planEnd.ts; owner, 29 Dec 2026), on a real Postgres. It
   writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of
   a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_planend_test npx vitest run server/planEnd.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { storeToday } from "@/components/jordanTime";
import { MAINTENANCE_KEY } from "@/components/maintenance";
import { PLANS_DEFAULT, type PlanId } from "@/components/plans";
import { changeAs } from "./store/changeAs";

vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async () => {},
  sendEmailSoon: () => {},
  sendEmailBatch: async () => 200,
}));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const HOST = "localhost:3999";
const PASSWORD = "Plans-test-1!";
type Json = Record<string, unknown>;

describe.skipIf(!ok)("a plan's end on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let staffCookie = "";
  let ipN = 0;

  const req = (path: string, method = "GET", body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.2.${Math.floor(++ipN / 250)}.${ipN % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const cookieOf = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  const plus = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
  const day = (k: number) => plus(storeToday(), k);

  type Store = { id: string; slug: string; cookie: string };
  async function store(plan: PlanId | null, until: string | null): Promise<Store> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`e${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const slug = `end-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, opened_at, plan, plan_paid_until) VALUES ($1, $2, $2, 6, true, now(), $3, $4::date)
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, opened_at = now(), plan = $3, plan_paid_until = $4::date`,
      [id, slug, plan, until],
    );
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true }, done: Array(6).fill(true) };
    const product = { id: 1, name: "Vase", price: 5, unlimited: true, quantity: 500, kind: "physical" };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [product]], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const { startSession } = await import("./auth");
    const res = NextResponse.json({});
    await startSession(res, req("/"), id);
    return { id, slug, cookie: cookieOf(res) };
  }
  const paidTo = (s: Store, until: string | null) => pool.query(`UPDATE shops SET plan_paid_until = $2::date WHERE account_id = $1`, [s.id, until]);
  let who = 0;
  const order = async (s: Store) => {
    const { placeStoreOrder } = await import("./storeOrders");
    const p = String(1_000_000 + (++who % 8_999_999));
    const r = await placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Test Person", phone: `079${p}`, email: `c${p}@example.test`, fulfil: "pickup", pay: "cash" }, lang: "en" });
    return { status: r.status, result: (r.body as Json).result ?? null, body: r.body as Json };
  };
  /* what a customer's browser is given, through the public address */
  const page = async (s: Store) => {
    const { GET } = await import("@/app/api/public/store/[slug]/route");
    const res = await GET(req(`/api/public/store/${s.slug}`), { params: Promise.resolve({ slug: s.slug }) });
    return { status: String((((await res.json()) as Json).store as Json).status), cache: res.headers.get("cache-control") };
  };
  const transfer = async (s: Store, sent: Date | null = null) =>
    String((await pool.query(`INSERT INTO plan_requests (account_id, plan, amount, reference, created_at) VALUES ($1, 'growth', 19.99, $2, COALESCE($3, now())) RETURNING id`, [s.id, `TR-${++who}`, sent])).rows[0].id);
  /* noon in Jordan, `k` days from today */
  const noon = (k: number) => new Date(Date.parse(`${day(k)}T09:00:00Z`));
  const state = async (s: Store) => {
    const { publicStore } = await import("./publicStore");
    return String(((await publicStore(s.slug)) as Json | null)?.status);
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const { hashPassword } = await import("./auth");
    const hash = await hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`e${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    const { startStaffSession } = await import("./staff");
    expect(await startStaffSession(res, req("/"), String(s.rows[0].id), hash, true)).toBe(true);
    staffCookie = cookieOf(res);
  }, 60_000);
  afterAll(() => pool.query(`DELETE FROM platform_settings WHERE key = 'plans'`));

  it("open to the end of the last paid day; then the closed page, and an order from a page already open is refused", async () => {
    const s = await store("growth", day(1));
    for (const k of [1, 0]) {
      await paidTo(s, day(k));
      expect([await page(s), (await order(s)).status]).toEqual([{ status: "open", cache: "no-store" }, 200]);
    }
    await paidTo(s, day(-1));
    expect(await page(s)).toEqual({ status: "paused", cache: "no-store" });
    const count = async () => (await pool.query(`SELECT count(*)::int AS n FROM store_orders WHERE account_id = $1`, [s.id])).rows[0].n;
    const before = await count();
    expect(await order(s)).toMatchObject({ status: 409, result: "closed" });
    expect(await count()).toBe(before);
    /* nothing was written: his own choice is as he left it */
    expect((await pool.query(`SELECT paused, published FROM shops WHERE account_id = $1`, [s.id])).rows[0]).toEqual({ paused: false, published: true });
  });

  it("closes at midnight in Jordan, not in UTC", async () => {
    /* the rule with the database's clock put at a moment: one minute before and after Jordan's midnight */
    const { planClosedSql } = await import("./planEnd");
    const s = await store("growth", "2031-05-10");
    const at = async (iso: string) => (await pool.query(`SELECT ${planClosedSql("s").replaceAll("now()", `'${iso}'::timestamptz`)} AS c FROM shops s WHERE account_id = $1`, [s.id])).rows[0].c;
    expect(planClosedSql("s")).toContain("now()");
    expect([await at("2031-05-10T20:59:00Z"), await at("2031-05-10T21:00:00Z"), await at("2031-05-10T21:01:00Z")]).toEqual([false, true, true]);
  });

  it("everywhere a closed store counts: link check, visits, carts, Diwan's status, the opening pop-up", async () => {
    const s = await store("growth", day(-1));
    const twin = await store("growth", null);
    await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [twin.id]);
    /* the same answers as a store its merchant closed */
    const answers = async (x: Store) => {
      const exists = (await import("@/app/api/store-exists/[slug]/route")).GET;
      const e = await exists(req(`/api/store-exists/${x.slug}`), { params: Promise.resolve({ slug: x.slug }) });
      const coupon = (await import("@/app/api/public/store/[slug]/coupon/route")).POST;
      const c = await coupon(req(`/api/public/store/${x.slug}/coupon`, "POST", { code: "NOPE", items: [{ id: 1, qty: 1 }] }), { params: Promise.resolve({ slug: x.slug }) });
      const opened = (await import("@/app/api/shop/opened/route")).POST;
      const o = await opened(req("/api/shop/opened", "POST", {}, x.cookie));
      const words = async (r: Response) => [r.status, (await r.text()).replaceAll(x.slug, "SLUG")];
      return [await words(e), await words(c), await words(o), await state(x)];
    };
    expect(await answers(s)).toEqual(await answers(twin));
    const { STATUS_SQL } = await import("./shops");
    const status = async (x: Store) => (await pool.query(`SELECT (${STATUS_SQL}) AS s FROM shops s WHERE account_id = $1`, [x.id])).rows[0].s;
    expect([await status(s), await status(twin)]).toEqual(["ended", "paused"]);
    await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [s.id]);
    expect(await status(s)).toBe("ended");
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [s.id]);
    expect(await status(s)).toBe("suspended");
  }, 30_000);

  it("a transfer sent before the end keeps it open until staff answer; refused after the end, it closes at once", async () => {
    const s = await store("growth", day(-2));
    const t = await transfer(s, noon(-2));
    expect([await state(s), (await order(s)).status]).toEqual(["open", 200]);
    await pool.query(`UPDATE plan_requests SET status = 'refused', decided_at = now() WHERE id = $1`, [t]);
    expect([await state(s), (await order(s)).status]).toEqual(["paused", 409]);
  });

  it("sent a minute before midnight in Jordan it counts, a minute after it doesn't; the plan's features stay on meanwhile", async () => {
    const [s, late] = [await store("growth", day(-1)), await store("growth", day(-1))];
    await transfer(s, new Date(`${day(-1)}T23:59:00+03:00`));
    await transfer(late, new Date(`${day(0)}T00:01:00+03:00`));
    expect([await state(s), (await order(s)).status, await state(late), (await order(late)).status]).toEqual(["open", 200, "paused", 409]);
    const { planOf } = await import("./plans");
    expect((await planOf(s.id)).plan).toBe("growth");
  });

  it("refused after the end: closed at once with the reason in his bell, and sending again doesn't open it; confirming does", async () => {
    const s = await store("growth", day(-2));
    const t = await transfer(s, noon(-2));
    const { POST } = await import("@/app/api/diwan/plan-requests/[id]/route");
    const answerTo = async (id: string, body: object) => {
      const r = await POST(req(`/api/diwan/plan-requests/${id}`, "POST", { myPassword: PASSWORD, ...body }, staffCookie), { params: Promise.resolve({ id }) });
      return { status: r.status, body: (await r.json()) as Json };
    };
    expect(await state(s)).toBe("open");
    expect((await answerTo(t, { refuse: true, reason: "No transfer with this number" })).status).toBe(200);
    expect([await state(s), (await order(s)).status]).toEqual(["paused", 409]);
    expect((await pool.query(`SELECT params FROM notifications WHERE account_id = $1 AND kind = 'planPaymentRefused'`, [s.id])).rows[0].params).toMatchObject({ reason: "No transfer with this number" });
    const { askPlan, planPayInfo } = await import("./planPay");
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plan_cliq', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ cliq: "BASTAH", name: "Bastah" })]);
    const again = await askPlan(s.id, { plan: "growth", price: PLANS_DEFAULT.plans.growth.price, reference: `AG${++who}${n}`, cliq: "BASTAH", receipt: ((await (await import("./transferReceipts")).keepReceipt(s.id, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id });
    if (again.result !== "ok") throw new Error(String(again.result));
    expect([await state(s), (await order(s)).status]).toEqual(["paused", 409]);
    const until = (await planPayInfo(s.id)).plans.find((p) => p.id === "growth")!.until;
    expect(until > day(27)).toBe(true);
    expect((await answerTo(again.request.id, { confirm: true, until })).status).toBe(200);
    expect([await state(s), (await order(s)).status]).toEqual(["open", 200]);
  }, 30_000);

  it("a theme's transfer sent in time keeps nothing open", async () => {
    const s = await store("growth", day(-1));
    await pool.query(`INSERT INTO theme_requests (account_id, theme_id, amount, reference, created_at) VALUES ($1, 'lamma', 39, $2, $3)`, [s.id, `TH-${++who}`, noon(-1)]);
    expect([await state(s), (await order(s)).status]).toEqual(["paused", 409]);
  });

  it("a transfer sent after the end doesn't open it; one sent in time keeps it open, also when another replaces it", async () => {
    const [s, late] = [await store("growth", day(-1)), await store("growth", day(-1))];
    const { askPlan } = await import("./planPay");
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plan_cliq', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ cliq: "BASTAH", name: "Bastah" })]);
    /* sent in time: open */
    const first = await transfer(s, noon(-1));
    expect(await state(s)).toBe("open");
    /* the right number in its place today: a new request that counts from when the first was sent, still open */
    const ask = async (x: Store, replaces?: string) => askPlan(x.id, { receipt: ((await (await import("./transferReceipts")).keepReceipt(x.id, "r.png", { bytes: Buffer.from("x"), mime: "image/png", size: 1 })) as { id: string }).id, plan: "growth", price: PLANS_DEFAULT.plans.growth.price, reference: `RE${++who}${n}`, cliq: "BASTAH", replaces });
    const right = await ask(s, first);
    expect(right).toMatchObject({ result: "ok", request: { sentAt: noon(-1).toISOString(), status: "waiting" } });
    expect((await pool.query(`SELECT id::text AS id FROM plan_requests WHERE account_id = $1`, [s.id])).rows).toEqual([{ id: right.result === "ok" ? right.request.id : "" }]);
    expect([await state(s), (await order(s)).status]).toEqual(["open", 200]);
    /* his pages: the date no longer depends on the day it is confirmed, and "stays open" only while customers can open it */
    const { planForMerchant } = await import("./plans");
    const { planPayInfo } = await import("./planPay");
    expect([(await planPayInfo(s.id)).sentInTime, (await planForMerchant(s.id)).live]).toEqual([true, true]);
    expect((await changeAs(s.cookie, [{ op: "set", kind: "pause", id: "main", was: { on: false }, set: { on: true } }])).status).toBe(200);
    expect(await planForMerchant(s.id)).toMatchObject({ checking: true, live: false, renewal: { state: "held" } });
    await pool.query(`UPDATE shops SET paused = false, published = false WHERE account_id = $1`, [s.id]);
    expect((await planForMerchant(s.id)).live).toBe(false);
    /* sent after the end: closed, and so is the one that replaces it */
    const after = await ask(late);
    expect(after.result === "ok" && (await ask(late, after.request.id)).result).toBe("ok");
    expect([await state(late), (await order(late)).status]).toEqual(["paused", 409]);
    expect((await planPayInfo(late.id)).sentInTime).toBe(false);
  });

  it("staff confirm the payment: open again by itself, unless he had closed it himself", async () => {
    const { POST } = await import("@/app/api/diwan/shops/[id]/payments/route");
    const pay = async (s: Store) =>
      (await POST(req(`/api/diwan/shops/${s.id}/payments`, "POST", { amount: "19.99", method: "cliq", paidOn: day(0), months: 1, plan: "growth", was: { plan: "growth", paidUntil: day(-1) }, myPassword: PASSWORD }, staffCookie), { params: Promise.resolve({ id: s.id }) })).status;
    const [s, shut] = [await store("growth", day(-1)), await store("growth", day(-1))];
    expect((await changeAs(shut.cookie, [{ op: "set", kind: "pause", id: "main", was: { on: false }, set: { on: true } }])).status).toBe(200);
    expect([await state(s), await state(shut)]).toEqual(["paused", "paused"]);
    expect([await pay(s), await pay(shut)]).toEqual([200, 200]);
    expect([await state(s), await state(shut)]).toEqual(["open", "paused"]);
    expect((await order(s)).status).toBe(200);
  }, 30_000);

  it("while it has ended he can close the store himself but not open it, and the rest of the dashboard saves", async () => {
    const s = await store("growth", day(-1));
    const pause = (on: boolean) => changeAs(s.cookie, [{ op: "set", kind: "pause", id: "main", was: { on: !on }, set: { on } }]);
    expect((await pause(true)).status).toBe(200);
    const no = await pause(false);
    expect([no.status, no.body.result]).toEqual([409, "plan-ended"]);
    expect((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2`, [s.id, MAINTENANCE_KEY])).rows[0].value).toContain('"on":true');
    const mine = { customer: "By hand", phone: "0791234567", way: "pickup", pay: "cash", lines: [{ id: 1, qty: 1 }] };
    expect((await changeAs(s.cookie, [{ op: "add", kind: "orders", id: "nbyhand0001", value: mine, expect: 5 }])).status).toBe(200);
    await paidTo(s, day(30));
    expect((await pause(false)).status).toBe(200);
    expect(await state(s)).toBe("open");
  }, 30_000);

  it("a customer who ordered before gets the same return page as at a store its merchant closed", async () => {
    const s = await store("growth", day(5));
    const { returnsWhilePaused, storeRows } = await import("./publicStore");
    const seen = async () => returnsWhilePaused((await storeRows(s.slug)) as NonNullable<Awaited<ReturnType<typeof storeRows>>>);
    expect(await seen()).toBe(null);
    await paidTo(s, day(-1));
    const ended = await seen();
    await paidTo(s, day(5));
    await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [s.id]);
    expect(ended).toMatchObject({ status: "open", products: [] });
    expect(ended).toEqual(await seen());
  });

  it("a suspension lifted: told it is open only when customers can open it", async () => {
    const { POST } = await import("@/app/api/diwan/shops/[id]/status/route");
    const { shopReactivatedEmail } = await import("./emailWords");
    for (const [until, params] of [[day(-1), { planEnded: 1 }], [day(5), {}]] as const) {
      const s = await store("growth", until);
      await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [s.id]);
      const res = await POST(req(`/api/diwan/shops/${s.id}/status`, "POST", { action: "reactivate", myPassword: PASSWORD }, staffCookie), { params: Promise.resolve({ id: s.id }) });
      expect(res.status).toBe(200);
      const { rows } = await pool.query(`SELECT params FROM notifications WHERE account_id = $1 AND kind = 'shopReactivated'`, [s.id]);
      expect(rows).toEqual([{ params }]);
      expect(await state(s)).toBe("planEnded" in params ? "paused" : "open");
    }
    expect(shopReactivatedEmail("en", true).text).not.toMatch(/order/);
    expect(shopReactivatedEmail("en", true).button?.url).toMatch(/\/settings\/plan$/);
  }, 30_000);

  it("a Diwan page from before the grace days went can still save the plans, and ask for the ended ones", async () => {
    await pool.query(`DELETE FROM platform_settings WHERE key = 'plans'`);
    const { PUT } = await import("@/app/api/diwan/settings/route");
    const old = { overdue: "pause", graceDays: 7 };
    const res = await PUT(req("/api/diwan/settings", "PUT", { key: "plans", was: { ...PLANS_DEFAULT, ...old }, value: { ...PLANS_DEFAULT, ...old, freeOrders: 6 } }, staffCookie), { params: Promise.resolve({}) });
    expect([res.status, ((await res.json()) as Json).result]).toEqual([200, "ok"]);
    const s = await store("growth", day(-1));
    const { GET } = await import("@/app/api/diwan/plans/route");
    const list = async (state: string) => (((await (await GET(req(`/api/diwan/plans?state=${state}&q=${s.slug}`, "GET", undefined, staffCookie), { params: Promise.resolve({}) })).json()) as Json).rows as Json[]).map((r) => r.id);
    expect([await list("overdue"), await list("closed")]).toEqual([[s.id], [s.id]]);
  }, 30_000);

  it("settings saved with the old choices follow the one rule; no date and the free start are as before", async () => {
    const [s, noDate, free] = [await store("pro", day(-1)), await store("pro", null), await store(null, null)];
    for (const was of [{ overdue: "notice", graceDays: 7 }, { overdue: "basic", graceDays: 7 }, { overdue: "pause", graceDays: 90 }]) {
      await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, price: 8 } }, ...was })]);
      const { planOf } = await import("./plans");
      const p = await planOf(s.id);
      /* read with his own prices, not the starting ones */
      expect([p.setting.plans.basic.price, await state(s), await state(noDate), await state(free)]).toEqual([8, "paused", "open", "open"]);
    }
    /* the free start's end pauses orders and leaves the store visible */
    await pool.query(`UPDATE shops SET free_used_at = now() - interval '10 days', free_used_of = 5 WHERE account_id = $1`, [free.id]);
    expect([await state(free), await order(free)]).toMatchObject(["open", { status: 409, result: "orders-paused" }]);
  });

  it("a campaign being sent stops when the store closes, and goes on for one still open", async () => {
    const { seal } = await import("./crypto");
    const { kickCampaigns } = await import("./campaigns");
    const send = async (until: string) => {
      const s = await store("growth", until);
      const id = String((await pool.query(`INSERT INTO store_campaigns (account_id, status, subject, body, recipients, started_at) VALUES ($1, 'sending', $2, $2, 1, now()) RETURNING id`, [s.id, seal("Offers")])).rows[0].id);
      await pool.query(`INSERT INTO store_campaign_recipients (campaign_id, contact_hash, contact, lang) VALUES ($1, 'h', $2, 'en')`, [id, seal("reader@example.test")]);
      return id;
    };
    const [closed, open] = [await send(day(-1)), await send(day(0))];
    kickCampaigns();
    const at = async (id: string) => (await pool.query(`SELECT status, note, sent, skipped FROM store_campaigns WHERE id = $1`, [id])).rows[0];
    await vi.waitFor(async () => expect([await at(closed), await at(open)]).toEqual([
      { status: "stopped", note: "plan-ended", sent: 0, skipped: 1 },
      { status: "sent", note: null, sent: 1, skipped: 0 },
    ]), { timeout: 20_000, interval: 300 });
  }, 40_000);
});
