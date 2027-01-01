/* Many orders moved at once: each customer gets his step's email and his invoice, though Resend refuses most at first, on a
   real Postgres: LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_ordermail_test npx vitest run server/orderMail.pg.test.ts */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/* Resend: how many it still takes now (then 429), the answer it gives instead, and what it was sent under which key */
const resend = { takes: Infinity, status: 0, went: [] as { to: string; key: string; subject: string; text: string }[], turns: 0 };
vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => void resend.turns++ }));
vi.stubEnv("RESEND_API_KEY", "x");
vi.stubEnv("EMAIL_FROM", "Bastah <no-reply@example.test>");
vi.stubGlobal("fetch", async (url: string, o: { headers: Record<string, string>; body: string }) => {
  if (!url.startsWith("https://api.resend.com/")) throw new Error(`not to be called: ${url}`);
  if (resend.status) return new Response("{}", { status: resend.status });
  if (resend.takes <= 0) return new Response("{}", { status: 429 });
  resend.takes--;
  const mail = JSON.parse(o.body);
  resend.went.push({ to: mail.to[0], key: o.headers["Idempotency-Key"], subject: mail.subject, text: mail.text });
  return new Response("{}");
});

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("the emails of many orders", () => {
  let pool: import("pg").Pool;
  let so: typeof import("./storeOrders");
  let id = "";
  let n = 0;
  const TABLES = ["store_order_notices_sent", "store_invoice_emails_sent"] as const;
  /* orders with their customers' emails, as waiting for the merchant */
  const orders = async (count: number): Promise<string[]> => {
    const { seal } = await import("./crypto");
    return Promise.all(Array.from({ length: count }, async () => {
      const k = ++n;
      return String((await pool.query(
        `INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, customer_email, payment_method, payment_status, lang)
         VALUES ($1, $2, 'pending', '[{"id":1,"name":"Oud","qty":1,"price":5}]', 5, 5, 'pickup', $3, $4, $5, 'cash', 'test', 'en') RETURNING id`,
        [id, k, seal("Sara"), seal("+962791234567"), seal(`c${k}@example.test`)],
      )).rows[0].id);
    }));
  };
  const waiting = async () => Number((await pool.query(TABLES.map((t) => `SELECT 1 FROM ${t} WHERE email_at IS NOT NULL`).join(" UNION ALL "))).rowCount);
  /* the minute's sweep, once the wait of what was refused is over */
  const sweep = async () => {
    for (const t of TABLES) await pool.query(`UPDATE ${t} SET email_at = now() WHERE email_at IS NOT NULL`);
    await Promise.all([(await import("./orderNotices")).sweepOrderNotices(), (await import("./invoiceEmails")).sweepInvoiceEmails()]);
  };
  const settled = () => new Promise((r) => setTimeout(r, 500));

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    so = await import("./storeOrders");
    /* emails other tests left in line on this database: they would be counted and sent with this file's */
    for (const t of TABLES) await pool.query(`UPDATE ${t} SET email_at = NULL WHERE email_at IS NOT NULL`);
    const slug = `mail-${Date.now() % 1_000_000_000}`;
    id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, '+962790000009', 'none') RETURNING id`, [`${slug}@example.test`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    for (const [key, value] of [["seen-setup", { name: slug, slug, pickup: true, pays: ["cash"] }], ["seen-products", [{ id: 1, name: "Oud", price: 5, quantity: 999, kind: "standard" }]]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
  }, 60_000);
  beforeEach(() => void Object.assign(resend, { takes: Infinity, status: 0, went: [], turns: 0 }));
  afterAll(async () => void (await settled(), await pool?.end()));

  it("each gets both of his once, whatever Resend refuses for a moment", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    resend.takes = 5;
    const list = await orders(20);
    for (const r of await Promise.all(list.map((o) => so.setStoreOrderStatus(id, o, "delivered", "pending")))) expect(r).toMatchObject({ result: "ok" });
    await vi.waitFor(async () => expect((await waiting()) + resend.went.length).toBe(40), { timeout: 10_000 });
    await settled();
    /* the line stopped at the refusal: no refusals one after another */
    expect(resend.went).toHaveLength(5);
    expect(resend.turns).toBeLessThanOrEqual(8);
    resend.takes = 12;
    await sweep();
    expect(resend.went).toHaveLength(17);
    resend.takes = Infinity;
    await sweep();
    await sweep();
    expect(await waiting()).toBe(0);
    const each = new Map<string, number>();
    for (const m of resend.went) each.set(m.to, (each.get(m.to) ?? 0) + 1);
    expect([each.size, [...new Set(each.values())], new Set(resend.went.map((m) => m.key)).size]).toEqual([20, [2], 40]);
    /* back and forth: none a second time */
    await so.setStoreOrderStatus(id, list[0], "processing", "delivered");
    await vi.waitFor(() => expect(resend.went).toHaveLength(41));
    await so.setStoreOrderStatus(id, list[0], "delivered", "processing");
    await settled();
    expect(resend.went).toHaveLength(41);
  }, 60_000);

  it("one whose answer was lost goes again under its key; one Resend won't take is left; one cancelled since is told only that", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const [a, b] = await orders(2);
    resend.status = 500;
    await so.setStoreOrderStatus(id, a, "processing", "pending");
    await so.setStoreOrderStatus(id, b, "processing", "pending");
    await vi.waitFor(async () => expect(await waiting()).toBe(2));
    await settled();
    await so.setStoreOrderStatus(id, b, "cancelled", "processing");
    /* (409: Resend has that key: the first try went) */
    resend.status = 409;
    await sweep();
    expect(await waiting()).toBe(0);
    const claims = async (o: string) => (await pool.query(`SELECT step FROM store_order_notices_sent WHERE order_id = $1`, [o])).rows.map((r) => r.step);
    expect([await claims(a), await claims(b)]).toEqual([["confirmed"], ["cancelled"]]);
    const [c] = await orders(1);
    resend.status = 422;
    await so.setStoreOrderStatus(id, c, "processing", "pending");
    await settled();
    expect([await waiting(), await claims(c), resend.went]).toEqual([0, [], []]);
  }, 60_000);

  it("a cancelled order's customer is told once, with a button to that order; one put back before it went is not", async () => {
    const [a, b] = await orders(2);
    await so.setStoreOrderStatus(id, a, "cancelled", "pending");
    await vi.waitFor(() => expect(resend.went).toHaveLength(1));
    const number = (await pool.query(`SELECT number FROM store_orders WHERE id = $1`, [a])).rows[0].number;
    expect(resend.went[0].subject).toContain("أُلغي طلبك");
    expect(resend.went[0].text).toContain(`?account=orders#o=${number}`);
    await so.setStoreOrderStatus(id, a, "pending", "cancelled");
    await so.setStoreOrderStatus(id, a, "cancelled", "pending");
    await settled();
    expect(resend.went).toHaveLength(1);
    resend.takes = 0;
    await so.setStoreOrderStatus(id, b, "cancelled", "pending");
    await settled();
    await so.setStoreOrderStatus(id, b, "pending", "cancelled");
    resend.takes = Infinity;
    await sweep();
    expect([resend.went.length, await waiting()]).toEqual([1, 0]);
  }, 60_000);
});
