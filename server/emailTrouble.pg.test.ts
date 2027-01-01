/* Diwan > Emails (server/emailTrouble.ts, server/emailFailures.ts): what waits, what never went and why, store by store,
   and never who it was for. On a real Postgres, with a stand-in for Resend; nothing is sent.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_trouble_test npx vitest run server/emailTrouble.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const resend = { status: 200 };
vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => undefined }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers() }));
vi.stubEnv("RESEND_API_KEY", "x");
vi.stubEnv("EMAIL_FROM", "Bastah <no-reply@example.test>");
vi.stubGlobal("fetch", async (url: string) => {
  if (!url.startsWith("https://api.resend.com/")) throw new Error(`not to be called: ${url}`);
  return new Response("{}", { status: resend.status });
});
const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";

describe.skipIf(!ok)("the emails that wait or never went", () => {
  let pool: import("pg").Pool;
  let trouble: typeof import("./emailTrouble");
  let get: (r: NextRequest, c?: unknown) => Promise<Response>;
  let cookie = "";
  let n = 0;
  const base = Date.now() % 1_000_000_000;
  const store = async () => {
    const slug = `tr-${base}-${++n}`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('Owner', $1, $1, 'none') RETURNING id`, [`${slug}@example.test`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    for (const [key, value] of [["seen-setup", { name: slug, slug, pickup: true, pays: ["cash"] }], ["seen-products", []]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, name: slug };
  };
  const order = async (account: string, number: number) => {
    const { seal } = await import("./crypto");
    return String((await pool.query(
      `INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, customer_email, payment_method, payment_status, lang)
       VALUES ($1, $2, 'pending', '[{"id":1,"name":"Oud","qty":1,"price":5}]', 5, 5, 'pickup', $3, $4, $5, 'cash', 'test', 'en') RETURNING id`,
      [account, number, seal("Sara Private"), seal("+962791234567"), seal("sara-private@example.test")],
    )).rows[0].id);
  };
  const ask = async (q: string, c = cookie) => (await get(new NextRequest(`http://${HOST}/api/diwan/emails?${q}`, { headers: { host: HOST, cookie: c } }))).json();
  const one = async (id: string) => (await trouble.emailsOfStore(id))!;

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    trouble = await import("./emailTrouble");
    get = (await import("@/app/api/diwan/emails/route")).GET as never;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rows } = await pool.query(`INSERT INTO staff (email, email_hash, name, role, password_hash) VALUES ($1, $1, 'M', 'owner', 'none') RETURNING id`, [`tr-${base}`]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/x`, { headers: { host: HOST } }), String(rows[0].id), "none", true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 90_000);
  afterAll(async () => void (await pool?.end()));

  it("an order's email waits while Resend is busy, fails when it is refused, and goes from the list once sent", async () => {
    const s = await store();
    const id = await order(s.id, 41);
    const { orderMailLine } = await import("./orderMail");
    const line = orderMailLine({ table: "store_order_notices_sent", what: "step", log: "t", stage: () => null, email: async () => ({ to: "sara-private@example.test", lang: "en", subject: "s", heading: "h", text: "t" }) });
    const go = async (status: number) => ((resend.status = status), await pool.query(`UPDATE store_order_notices_sent SET email_at = now() WHERE order_id = $1 AND email_at IS NOT NULL`, [id]), line.sendNow((await line.claim(s.id, id, "ready", true)) ?? { order_id: id, what: "ready", at: String((await pool.query(`SELECT extract(epoch from sent_at)::text AS at FROM store_order_notices_sent WHERE order_id = $1`, [id])).rows[0].at), account_id: s.id }));
    await go(429);
    expect(await one(s.id)).toMatchObject({ shopName: s.name, failed: [], waiting: [{ kind: "notice", order: 41, count: 1 }] });
    await go(422);
    expect(await one(s.id)).toMatchObject({ waiting: [], failed: [{ kind: "notice", order: 41, count: 1, tries: 1, status: 422 }] });
    await go(422);
    expect((await one(s.id)).failed).toMatchObject([{ tries: 2 }]);
    /* never the customer */
    const seen = JSON.stringify([await ask(`shop=${s.id}`), await ask("show=all"), (await pool.query(`SELECT * FROM email_failures WHERE account_id = $1`, [s.id])).rows]);
    expect(seen).not.toMatch(/sara|Sara|9627/);
    await go(200);
    expect(await one(s.id)).toMatchObject({ waiting: [], failed: [] });
  }, 60_000);

  it("a notice to a merchant whose address is refused is one line, however often", async () => {
    const s = await store();
    const { emailNotice } = await import("./notify");
    resend.status = 422;
    for (let i = 1; i <= 2; i++) {
      emailNotice(s.id, "shipFailed", { number: 7, note: "x" });
      await vi.waitFor(async () => expect((await one(s.id)).failed).toMatchObject([{ kind: "owner", order: null, count: i, status: 422 }]), { timeout: 8_000 });
    }
  }, 60_000);

  it("a merchant's own message that was refused is noted with its order", async () => {
    const s = await store();
    const id = await order(s.id, 5);
    const { emailOrderCustomer } = await import("./customerMail");
    resend.status = 422;
    expect((await emailOrderCustomer(s.id, id, { subject: "Hi", message: "Private words" })).body).toEqual({ result: "failed" });
    expect((await one(s.id)).failed).toMatchObject([{ kind: "customer", order: 5, status: 422 }]);
    resend.status = 200;
    expect((await emailOrderCustomer(s.id, id, { subject: "Hi", message: "Private words" })).body).toEqual({ result: "ok" });
    expect((await one(s.id)).failed).toEqual([]);
  }, 60_000);

  it("campaigns, back in stock and next-order codes are counted; old failures and other channels are not", async () => {
    const s = await store();
    await pool.query(`INSERT INTO store_campaigns (account_id, channel, status, recipients, sent, failed, started_at, finished_at) VALUES
      ($1, 'email', 'sending', 100, 60, 10, now(), NULL), ($1, 'email', 'sent', 9, 5, 4, now(), now()), ($1, 'email', 'sent', 9, 5, 4, now() - interval '40 days', now() - interval '40 days'), ($1, 'mobile', 'failed', 9, 0, 9, now(), now())`, [s.id]);
    await pool.query(`INSERT INTO store_signups (account_id, kind, email, email_hash, lang, source, product_id, claim_key, claimed_at) VALUES ($1, 'back_in_stock', 'a', 'a', 'en', 'product', 1, 'k', now()), ($1, 'back_in_stock', 'b', 'b', 'en', 'product', 1, NULL, NULL)`, [s.id]);
    await order(s.id, 8);
    await pool.query(`UPDATE store_orders SET status = 'delivered', payment_status = 'paid', delivered_at = now() WHERE account_id = $1 AND number = 8`, [s.id]);
    await pool.query(`INSERT INTO email_failures (account_id, kind, ref, status, at) VALUES ($1, 'cart', 'old', 422, now() - interval '31 days')`, [s.id]);
    const d = await one(s.id);
    expect(d.failed.map((x) => [x.kind, x.count]).sort()).toEqual([["campaign", 10], ["campaign", 4]]);
    expect(d.waiting.map((x) => [x.kind, x.count]).sort()).toEqual([["back-in-stock", 1], ["campaign", 30]]);
    const all = await ask("show=failed");
    expect(all.rows.find((r: { id: string }) => r.id === s.id)).toMatchObject({ failed: 14, waiting: 31, shopName: s.name, ownerName: "Owner" });
  }, 60_000);

  it("the list of stores goes page by page, each once, and its totals are of all of them", async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 55; i++) {
      const s = await store();
      ids.add(s.id);
      await pool.query(`INSERT INTO email_failures (account_id, kind, ref, status) VALUES ($1, 'cart', 'x', 422)`, [s.id]);
    }
    const a = await ask("show=failed");
    const b = await ask(`show=failed&${a.next}`);
    expect(a.rows).toHaveLength(50);
    const seen = [...a.rows, ...b.rows].map((r: { id: string }) => r.id);
    expect(new Set(seen).size).toBe(seen.length);
    expect([...ids].every((x) => seen.includes(x))).toBe(true);
    expect(a.failed).toBe([...a.rows, ...b.rows].reduce((sum: number, r: { failed: number }) => sum + r.failed, 0));
    expect(b.next).toBeNull();
    /* past the end, and nonsense: no rows, no error */
    expect((await ask("show=failed&page=9")).rows).toEqual([]);
    expect((await ask("show=x&page=-1")).result).toBe("ok");
  }, 60_000);

  it("only staff read it; a store that isn't there is said so", async () => {
    expect((await ask("show=all", "")).rows).toBeUndefined();
    expect(await ask("shop=999999999")).toEqual({ result: "none" });
    expect(await ask("shop=1;x")).toEqual({ result: "none" });
  });

  it("a failure that can't be noted never breaks the sending", async () => {
    const { noteEmailFailure } = await import("./emailFailures");
    await expect(noteEmailFailure({ accountId: "999999999", kind: "cart", ref: "x", status: 422 })).resolves.toBeUndefined();
  });
});
