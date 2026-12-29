/* The address a store's marketing emails come from (server/storeMailbox.ts): its own, the same for a whole campaign, never
   handed to the link's next store within a month; every other email keeps Bastah's. On a real Postgres, with a stand-in for
   Resend: nothing leaves the computer.
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_mailbox_test npx vitest run server/storeMailbox.pg.test.ts */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => {} }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

type Sent = { from: string; reply_to: string; to: string[]; headers?: Record<string, string> };
const NORMAL = "noreply@bastah.co";

describe.skipIf(!ok)("the address a store's emails come from", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let sent: Sent[] = [];
  let keys: string[] = [];
  /* run while Resend is being asked */
  let during: (() => Promise<unknown>) | null = null;

  const store = async (slug = `box-${++n}`) => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`b${k}@shop.test`, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $3, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $3, published = true, plan = 'pro'`, [id, `Shop ${k}`, slug]);
    const setup = { name: `Shop ${k}`, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen", city: "Amman", address: "Street 1" }, pays: ["cash"] };
    const products = [{ id: 1, name: "Bag", price: 10, quantity: 99, kind: "standard" }, { id: 2, name: "Cup", price: 5, quantity: 0, kind: "standard" }];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug, email: `b${k}@shop.test` };
  };
  type Store = Awaited<ReturnType<typeof store>>;
  const moveTo = (s: Store, slug: string) => pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [s.id, slug]);
  const readers = async (s: Store, many: number) => {
    const { newsletterSignup } = await import("./storeSignups");
    for (let i = 0; i < many; i++) expect((await newsletterSignup(s.slug, { email: `r${i}-${s.id}@people.test`, lang: "en" })).body).toEqual({ result: "ok" });
  };
  const campaign = async (s: Store) => {
    const id = String((await pool.query(`INSERT INTO store_campaigns (account_id, subject, body) VALUES ($1, 'Sale', 'Come by') RETURNING id`, [s.id])).rows[0].id);
    expect((await (await import("./campaigns")).startCampaign(s.id, id)).body).toMatchObject({ result: "ok" });
    return id;
  };
  const ended = (id: string) => vi.waitFor(async () => expect((await pool.query(`SELECT status FROM store_campaigns WHERE id = $1`, [id])).rows[0].status).toBe("sent"), { timeout: 20_000, interval: 100 });
  const to = (s: Store) => sent.filter((m) => m.to[0].endsWith(`-${s.id}@people.test`));
  const addresses = (list: Sent[]) => [...new Set(list.map((m) => /<(.+)>$/.exec(m.from)?.[1]))];
  const cart = async (s: Store) => {
    const { seal, emailKey } = await import("./crypto");
    const email = `cart${++n}-${s.id}@people.test`;
    await pool.query(`INSERT INTO store_cart_auto (account_id, enabled, first_hours, on_since) VALUES ($1, true, 1, now() - interval '9 days') ON CONFLICT (account_id) DO UPDATE SET enabled = true`, [s.id]);
    await pool.query(`INSERT INTO store_carts (account_id, key_hash, email, email_hash, lang, items, subtotal, updated_at) VALUES ($1, $2, $3, $4, 'en', '[{"id":1,"name":"Bag","qty":1,"price":10}]', 10, now() - interval '3 hours')`, [s.id, `k${n}-${s.id}`, seal(email), emailKey(email)]);
    await (await import("./storeCarts")).sweepCartReminders();
    return sent.filter((m) => m.to[0] === email);
  };

  beforeAll(async () => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", `Bastah <${NORMAL}>`);
    vi.stubEnv("STORE_EMAIL_DOMAIN", "");
    vi.stubGlobal("fetch", async (_: string, o: { body: string; headers: Record<string, string> }) => {
      const hook = during;
      during = null;
      await hook?.();
      sent.push(...([] as Sent[]).concat(JSON.parse(o.body)));
      keys.push(o.headers["Idempotency-Key"]);
      return new Response("{}", { status: 200 });
    });
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await import("./storeSignups");
  }, 60_000);
  beforeEach(() => {
    sent = [];
    keys = [];
    during = null;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await new Promise((r) => setTimeout(r, 200));
    await pool?.end();
  });

  it("a link changed while a campaign is being sent: every email of it has the address it started with", async () => {
    const s = await store();
    await readers(s, 60);
    during = () => moveTo(s, `${s.slug}-new`);
    await ended(await campaign(s));
    expect(keys.length).toBeGreaterThan(1);
    expect(to(s)).toHaveLength(60);
    expect(addresses(to(s))).toEqual([`${s.slug}@bastah.co`]);
    expect(new Set(to(s).map((m) => m.reply_to))).toEqual(new Set(["hello@bastah.co"]));

    /* the unsubscribe link of an email sent under the old link still works */
    const { unsubscribe, optedOut } = await import("./campaigns");
    const m = to(s)[0];
    expect(m.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const token = new URL(String(m.headers?.["List-Unsubscribe"]).slice(1, -1)).searchParams.get("t");
    expect(await unsubscribe(token)).toMatchObject({ result: "ok" });
    expect(await optedOut(s.id, m.to[0])).toBe(true);
  }, 60_000);

  it("a batch sent again after a restart goes under its key from the campaign's address, not the store's new one", async () => {
    const { seal } = await import("./crypto");
    const s = await store();
    const add = async (mailbox: string | null, key: string) => {
      const id = String((await pool.query(`INSERT INTO store_campaigns (account_id, subject, body, status, recipients, sender, mailbox, started_at) VALUES ($1, 'Sale', 'Come by', 'sending', 1, 'Shop', $2, now()) RETURNING id`, [s.id, mailbox])).rows[0].id);
      await pool.query(`INSERT INTO store_campaign_recipients (campaign_id, contact_hash, contact, status, batch, claimed_at, key_at) VALUES ($1, 'h', $2, 'sending', $3, now() - interval '5 minutes', now() - interval '5 minutes')`, [id, seal(`again-${key}-${s.id}@people.test`), key]);
      return id;
    };
    const mine = await add("box-before", `k1-${s.id}`);
    /* one started before stores had addresses of their own */
    const older = await add(null, `k2-${s.id}`);
    (await import("./campaigns")).kickCampaigns();
    await ended(mine);
    await ended(older);
    const from = (key: string) => addresses(sent.filter((m) => m.to[0] === `again-${key}-${s.id}@people.test`));
    expect([from(`k1-${s.id}`), from(`k2-${s.id}`)]).toEqual([["box-before@bastah.co"], [NORMAL]]);
    expect(keys.sort()).toEqual([`k1-${s.id}`, `k2-${s.id}`]);
  }, 60_000);

  it("the link's next store sends from Bastah's address until a month after the last email, then from its own", async () => {
    const { sendTest } = await import("./campaigns");
    const first = await store();
    expect(addresses(await cart(first))).toEqual([`${first.slug}@bastah.co`]);
    await moveTo(first, `${first.slug}-new`);
    const next = await store(first.slug);
    const test = async (s: Store) => {
      sent = [];
      expect((await sendTest(s, { channel: "email", subject: "Sale", body: "Come by" })).status).toBe(200);
      return addresses(sent);
    };
    await readers(next, 1);
    await ended(await campaign(next));
    expect([addresses(to(next)), addresses(await cart(next)), await test(next)]).toEqual([[NORMAL], [NORMAL], [NORMAL]]);

    /* its first store takes the link back: its address was never lost */
    await moveTo(next, `${first.slug}-other`);
    await moveTo(first, first.slug);
    expect(addresses(await cart(first))).toEqual([`${first.slug}@bastah.co`]);
    await moveTo(first, `${first.slug}-new`);
    await moveTo(next, first.slug);

    await pool.query(`UPDATE store_mailboxes SET used_at = now() - interval '32 days' WHERE mailbox = $1`, [first.slug]);
    expect(await test(next)).toEqual([`${first.slug}@bastah.co`]);
    /* a test holds nothing */
    expect((await pool.query(`SELECT account_id FROM store_mailboxes WHERE mailbox = $1`, [first.slug])).rows).toEqual([{ account_id: first.id }]);
    expect(addresses(await cart(next))).toEqual([`${first.slug}@bastah.co`]);
    expect((await pool.query(`SELECT account_id FROM store_mailboxes WHERE mailbox = $1`, [first.slug])).rows).toEqual([{ account_id: next.id }]);
  }, 60_000);

  it("an address stays held when its account is deleted, and two stores asking at once never both get it", async () => {
    const { takeMailbox } = await import("./storeMailbox");
    const gone = await store();
    expect(await takeMailbox(pool, gone.id, gone.slug)).toBe(gone.slug);
    await pool.query(`DELETE FROM accounts WHERE id = $1`, [gone.id]);
    expect(await takeMailbox(pool, (await store()).id, gone.slug)).toBe("");
    const free = `box-${++n}`;
    const both = await Promise.all([takeMailbox(pool, "990001", free), takeMailbox(pool, "990002", free)]);
    expect(both.filter(Boolean)).toEqual([free]);
  }, 60_000);

  it("a store that already has a name Bastah keeps sends from Bastah's address", async () => {
    await pool.query(`UPDATE shops SET slug = slug || '-' || account_id WHERE slug = 'hello'`);
    const s = await store("hello");
    expect(addresses(await cart(s))).toEqual([NORMAL]);
    expect((await pool.query(`SELECT 1 FROM store_mailboxes WHERE mailbox = 'hello'`)).rows).toEqual([]);
  }, 60_000);

  it("orders, back in stock and a message to a customer keep Bastah's address", async () => {
    const s = await store();
    const buyer = `buyer-${s.id}@people.test`;
    const so = await import("./storeOrders");
    expect((await so.placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Sara Test", phone: "0791112223", pay: "cash", email: buyer, city: "Amman", address: "Street 1", fulfil: "delivery" }, lang: "en" })).body).toMatchObject({ result: "ok" });
    await vi.waitFor(() => expect(to(s).length).toBeGreaterThan(0), { timeout: 5_000 });
    const order = String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1`, [s.id])).rows[0].id);
    expect((await (await import("./customerMail")).emailOrderCustomer(s.id, order, { subject: "Hi", message: "Hello" })).status).toBe(200);
    const su = await import("./storeSignups");
    expect((await su.backInStockSignup(s.slug, { email: `back-${s.id}@people.test`, lang: "en", product: 2 })).body).toEqual({ result: "ok" });
    await pool.query(`UPDATE store_data SET value = replace(value, '"quantity":0', '"quantity":9') WHERE account_id = $1 AND key = 'seen-products'`, [s.id]);
    expect((await su.notifyBackInStock(s.id, { product: 2 })).status).toBe(200);
    await vi.waitFor(() => expect(to(s).some((m) => m.to[0].startsWith("back-"))).toBe(true), { timeout: 5_000 });
    expect(to(s).length).toBeGreaterThanOrEqual(3);
    expect(addresses(to(s))).toEqual([NORMAL]);
  }, 60_000);
});
