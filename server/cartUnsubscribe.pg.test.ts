/* The unsubscribe link of a store's cart reminders (29 Dec 2026): the same link and list as its campaigns, asked right
   before each email. On a real Postgres, with a stand-in for Resend: nothing leaves the computer.
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_cartunsub_test npx vitest run server/cartUnsubscribe.pg.test.ts */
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

type Sent = { to: string[]; html: string; text: string; headers?: Record<string, string> };

describe.skipIf(!ok)("a cart reminder's unsubscribe link", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let sent: Sent[] = [];
  /* what Resend answers */
  let status = 200;

  const store = async () => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`u${k}@shop.test`, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $3, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $3, published = true, plan = 'pro'`, [id, `Shop ${k}`, `unsub-${k}`]);
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-products', $2)`, [id, JSON.stringify([{ id: 1, name: "Bag", price: 10, quantity: 99, kind: "standard" }])]);
    await pool.query(`INSERT INTO store_cart_auto (account_id, enabled, first_hours, second_hours, on_since) VALUES ($1, true, 1, 24, now() - interval '9 days')`, [id]);
    return { id, slug: `unsub-${k}` };
  };
  type Store = Awaited<ReturnType<typeof store>>;
  const cart = async (s: Store, email: string) => {
    const { seal, emailKey } = await import("./crypto");
    return String((await pool.query(`INSERT INTO store_carts (account_id, key_hash, email, email_hash, lang, items, subtotal, updated_at) VALUES ($1, $2, $3, $4, 'en', '[{"id":1,"name":"Bag","qty":1,"price":10}]', 10, now() - interval '3 hours') RETURNING id`, [s.id, `k${++n}`, seal(email), emailKey(email)])).rows[0].id);
  };
  /* one sweep, with no cart resting from the one before; gives what it sent to this address */
  const sweep = async (email: string) => {
    sent = [];
    (globalThis as { dukkanCartAuto?: { rest?: Map<string, number> } }).dukkanCartAuto?.rest?.clear();
    await (await import("./storeCarts")).sweepCartReminders();
    return sent.filter((m) => m.to[0] === email);
  };
  const reminders = async (id: string) => Number((await pool.query(`SELECT reminders FROM store_carts WHERE id = $1`, [id])).rows[0].reminders);
  const tokenIn = (m: Sent) => new URL(String(m.headers?.["List-Unsubscribe"]).slice(1, -1)).searchParams.get("t");

  beforeAll(async () => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", "Bastah <noreply@bastah.co>");
    vi.stubGlobal("fetch", async (_: string, o: { body: string }) => {
      sent.push(...([] as Sent[]).concat(JSON.parse(o.body)));
      return new Response("{}", { status });
    });
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    await import("./storeCarts");
  }, 60_000);
  beforeEach(() => {
    sent = [];
    status = 200;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await new Promise((r) => setTimeout(r, 200));
    await pool?.end();
  });

  it("the link in the email and the mail app's own button name the same reader, and stop every later reminder", async () => {
    const s = await store();
    const email = `a${++n}@people.test`;
    const id = await cart(s, email);
    const [m] = await sweep(email);
    expect(m.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const token = tokenIn(m);
    /* a store in Arabic only: its email, and the page its link opens, are Arabic whatever the basket was kept in */
    expect(m.html).toContain(`/unsubscribe?t=${token}&amp;l=ar`);
    expect(m.text).toContain(`/unsubscribe?t=${token}&l=ar`);
    expect(await reminders(id)).toBe(1);

    const { unsubscribe, optedOut } = await import("./campaigns");
    expect(await unsubscribe(token)).toMatchObject({ result: "ok" });
    expect(await optedOut(s.id, email)).toBe(true);
    /* the second step is due now: not sent, and not counted */
    await pool.query(`UPDATE store_carts SET updated_at = now() - interval '27 hours', reminded_at = now() - interval '25 hours' WHERE id = $1`, [id]);
    expect(await sweep(email)).toEqual([]);
    expect(await reminders(id)).toBe(1);
    /* "Undo" brings it back */
    await unsubscribe(token, "undo");
    expect(await sweep(email)).toHaveLength(1);
    expect(await reminders(id)).toBe(2);
  }, 60_000);

  it("whoever unsubscribed from the store's campaigns gets no reminder, whatever the case they typed; another store's still comes", async () => {
    const [s, other] = [await store(), await store()];
    const email = `b${++n}@people.test`;
    const { newsletterSignup } = await import("./storeSignups");
    const { startCampaign, unsubscribe } = await import("./campaigns");
    await newsletterSignup(s.slug, { email, lang: "en" });
    const c = String((await pool.query(`INSERT INTO store_campaigns (account_id, subject, body) VALUES ($1, 'Sale', 'Come by') RETURNING id`, [s.id])).rows[0].id);
    await startCampaign(s.id, c);
    await vi.waitFor(() => expect(sent.filter((m) => m.to[0] === email)).toHaveLength(1), { timeout: 20_000, interval: 100 });
    await unsubscribe(tokenIn(sent.filter((m) => m.to[0] === email)[0]));

    const mine = await cart(s, email.toUpperCase());
    await cart(other, email);
    const got = await sweep(email);
    expect(got).toHaveLength(1);
    expect(got[0].text).toContain(other.slug);
    expect(sent.some((m) => m.to[0].toLowerCase() === email && m.text.includes(s.slug))).toBe(false);
    expect(await reminders(mine)).toBe(0);
  }, 60_000);

  it("whoever unsubscribed from a reminder gets no campaign either", async () => {
    const s = await store();
    const email = `c${++n}@people.test`;
    await cart(s, email);
    const [m] = await sweep(email);
    const { newsletterSignup } = await import("./storeSignups");
    await newsletterSignup(s.slug, { email, lang: "en" });
    const { countAudience, unsubscribe } = await import("./campaigns");
    const everyone = { who: "all" as const, days: 0 as const, minOrders: 0 };
    expect((await countAudience(s.id, "email", everyone)).count).toBe(1);
    await unsubscribe(tokenIn(m));
    expect((await countAudience(s.id, "email", everyone)).count).toBe(0);
  }, 60_000);

  it("a reminder Resend may have lost is not tried again once its reader unsubscribed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const s = await store();
    const email = `d${++n}@people.test`;
    const id = await cart(s, email);
    status = 500;
    const [m] = await sweep(email);
    status = 200;
    await (await import("./campaigns")).unsubscribe(tokenIn(m));
    expect(await sweep(email)).toEqual([]);
    expect(await reminders(id)).toBe(1);
  }, 60_000);

  it("a shopper who turned promotional messages off for every Bastah store gets no reminder, and gets them again once it is on", async () => {
    const m = await import("./shoppers");
    const { seal } = await import("./crypto");
    const s = await store();
    const email = `promo${++n}@people.test`;
    const { rows } = await pool.query(`INSERT INTO shopper_accounts (email, email_hash) VALUES ($1, $2) RETURNING id`, [seal(email), m.shopperKey(email)]);
    const me = { id: String(rows[0].id), hash: m.shopperKey(email) };
    await m.setShopperPromo(me, false);
    const id = await cart(s, email);
    expect(await sweep(email)).toHaveLength(0);
    /* nothing is counted: the cart's first reminder is still to come if he turns them on in time */
    expect(await reminders(id)).toBe(0);
    await m.setShopperPromo(me, true);
    expect(await sweep(email)).toHaveLength(1);
  });
});
