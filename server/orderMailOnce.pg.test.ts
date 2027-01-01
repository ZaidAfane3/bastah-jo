/* Each order email reaches its customer once at the quick pace (server/orderPace.ts) too: whatever Resend answers, wherever
   this server stops, and with two at once. On a real Postgres, with a stand-in that follows Resend's published rules (keys,
   ten requests a second, its ratelimit headers); nothing is sent:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_once_test npx vitest run server/orderMailOnce.pg.test.ts */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type Answer = "ok" | 429 | 401 | 408 | 422 | 500 | 503 | "none" | "lost" | "dies-before" | "dies-after";
const LIMIT = 10;
const resend = { how: (_n: number): Answer => "ok", keys: new Map<string, string>(), went: [] as string[], asked: 0, at: [] as number[], over: 0, shared: 0 };
/* (the shared pace without its wait, so a doubt costs the test no time) */
vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => void resend.shared++ }));
vi.stubEnv("RESEND_API_KEY", "x");
vi.stubEnv("EMAIL_FROM", "Bastah <no-reply@example.test>");
vi.stubGlobal("fetch", async (url: string, o: { headers: Record<string, string>; body: string }) => {
  if (url !== "https://api.resend.com/emails") throw new Error(`not to be called: ${url}`);
  const now = Date.now();
  resend.at = [...resend.at.filter((t) => t > now - 1_000), now];
  const left = LIMIT - resend.at.length;
  const headers = { "ratelimit-limit": String(LIMIT), "ratelimit-remaining": String(Math.max(0, left)), "ratelimit-reset": "1" };
  const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers });
  if (left < 0) return (resend.over++, answer(429));
  const how = resend.how(resend.asked++);
  if (typeof how === "number") return answer(how);
  if (how === "none") throw new Error("no connection");
  if (how === "dies-before") return new Promise(() => {});
  const key = o.headers["Idempotency-Key"];
  const was = resend.keys.get(key);
  if (was !== undefined && was !== o.body) return answer(409, { name: "invalid_idempotent_request" });
  if (was === undefined) {
    resend.keys.set(key, o.body);
    resend.went.push(JSON.parse(o.body).subject);
  }
  if (how === "lost") throw new Error("the connection dropped");
  if (how === "dies-after") return new Promise(() => {});
  return answer(200);
});

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("each order email once", () => {
  const T = "store_order_notices_sent";
  let pool: import("pg").Pool;
  let account = "";
  let n = 0;
  let made = 0;
  const server = async () => {
    vi.resetModules();
    delete (globalThis as { dukkanOrderPace?: unknown }).dukkanOrderPace;
    const { orderMailLine } = await import("./orderMail");
    /* the words change with every try, as an invoice's link does (its time is in it) */
    return orderMailLine({ table: T, what: "step", log: "t", stage: () => null, email: async (_a, order, step) => ({ to: `c${order}@example.test`, lang: "en", subject: `${step} ${order}`, heading: "h", text: `try ${++made}` }) });
  };
  let line: Awaited<ReturnType<typeof server>>;
  const claimed = async (count: number, steps = ["confirmed"], store = account) => {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const id = String((await pool.query(`INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method, payment_status, lang) VALUES ($1, $2, 'processing', '[]', 5, 5, 'pickup', 'x', 'x', 'cash', 'test', 'en') RETURNING id`, [store, ++n])).rows[0].id);
      for (const s of steps) {
        await line.claim(store, id, s);
        out.push(`${s} ${id}`);
      }
    }
    return out;
  };
  const later = () => pool.query(`UPDATE ${T} SET email_at = now() WHERE email_at IS NOT NULL`);
  const left = async () => Number((await pool.query(`SELECT 1 FROM ${T} WHERE email_at IS NOT NULL`)).rowCount);
  const eachOnce = (list: string[]) => expect([...resend.went].sort()).toEqual([...list].sort());

  const newStore = async () => String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $1, 'none') RETURNING id`, [`once-${Date.now()}-${++n}@example.test`])).rows[0].id);

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    account = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $1, 'none') RETURNING id`, [`once-${Date.now()}@example.test`])).rows[0].id);
  }, 90_000);
  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await pool.query(`DELETE FROM ${T}`);
    Object.assign(resend, { how: () => "ok", keys: new Map(), went: [], asked: 0, at: [], over: 0, shared: 0 });
    line = await server();
  });
  afterAll(async () => void (await pool?.end()));

  it("while there is room, two a second and in their order, each under its own key", async () => {
    const list = await claimed(15);
    const start = Date.now();
    await line.sweep();
    const took = Date.now() - start;
    expect(resend.went).toEqual(list);
    /* (the first asks on the shared clock: nothing was heard yet) */
    expect([resend.keys.size, resend.over, resend.shared, await left()]).toEqual([15, 0, 1, 0]);
    expect(took).toBeGreaterThan(6_500);
  }, 30_000);

  it.each<Answer>(["none", "lost", 408, 429, 401, 500, 503, "dies-before", "dies-after"])("%s, at each place in the line: each still once", async (how) => {
    for (const place of [0, 2, 5]) {
      Object.assign(resend, { went: [], asked: 0, at: [], keys: new Map(), how: (k: number) => (k === place ? how : "ok") });
      const list = await claimed(6);
      const run = line.sweep();
      if (String(how).startsWith("dies")) {
        await vi.waitFor(() => expect(resend.asked).toBe(place + 1), { timeout: 10_000 });
        line = await server();
      } else await run;
      expect(await left()).toBeGreaterThan(0);
      for (let i = 0; i < 2; i++) {
        await later();
        await line.sweep();
      }
      eachOnce(list);
      expect(await left()).toBe(0);
    }
  }, 60_000);

  it.each<Answer>([500, 422, "none"])("after %s the next one is on the shared clock again", async (how) => {
    resend.how = (k) => (k === 2 ? how : "ok");
    await claimed(6);
    await line.sweep();
    expect([resend.asked, resend.shared]).toEqual([6, 2]);
  }, 30_000);

  it("it went, and the server stopped before noting it: not a second time", async () => {
    const list = await claimed(4);
    const { query } = pool;
    let k = 0;
    const spy = vi.spyOn(pool, "query").mockImplementation(((...a: Parameters<typeof query>) => (String(a[0]).includes("SET email_at = NULL") && ++k === 2 ? Promise.reject(new Error("gone")) : query.apply(pool, a))) as never);
    await line.sweep();
    spy.mockRestore();
    expect(await left()).toBe(1);
    await later();
    await line.sweep();
    eachOnce(list);
    expect(await left()).toBe(0);
  }, 30_000);

  it("two servers at once, any answer by chance: each once, and Resend's limit is kept", async () => {
    let seed = 7;
    const chance = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
    const bad: Answer[] = ["none", "lost", 408, 500, 503, 429];
    const list = await claimed(20, ["confirmed", "delivered"]);
    const two = await server();
    resend.how = () => (chance() < 0.3 ? bad[Math.floor(chance() * bad.length)] : "ok");
    for (let i = 0; i < 40 && (await left()); i++) {
      await Promise.all([line.sweep(), two.sweep()]);
      await later();
    }
    eachOnce(list);
    expect([await left(), resend.keys.size]).toEqual([0, 40]);
  }, 120_000);

  it("a sign-in code goes meanwhile: the orders' emails are on the shared clock until it is quiet again", async () => {
    await claimed(8);
    const run = line.sweep();
    await vi.waitFor(() => expect(resend.asked).toBe(3), { timeout: 10_000 });
    expect(resend.shared).toBe(1);
    await (await import("./email")).sendEmail({ to: "code@example.test", lang: "en", subject: "code", heading: "h", text: "t" });
    await run;
    /* (the shared pace has no wait here, so all the rest go in those two seconds) */
    expect([resend.asked, resend.shared]).toEqual([9, expect.any(Number)]);
    expect(resend.shared).toBeGreaterThan(4);
  }, 30_000);

  describe("stores take turns", () => {
    it("one store's many don't hold up the two another store adds", async () => {
      const a = await claimed(8);
      const run = line.sweep();
      await vi.waitFor(() => expect(resend.went).toHaveLength(2), { timeout: 10_000 });
      const b = await claimed(2, ["confirmed"], await newStore());
      await run;
      /* (one of A's was already taken, waiting for its turn) */
      expect(resend.went).toEqual([a[0], a[1], a[2], b[0], a[3], b[1], ...a.slice(4)]);
    }, 30_000);

    it("many stores: one of each, in rounds, each store's oldest first; after a restart too", async () => {
      const stores: string[][] = [];
      for (let i = 0; i < 4; i++) stores.push(await claimed(3, ["confirmed"], await newStore()));
      resend.how = (k) => (k === 6 ? "dies-before" : "ok");
      void line.sweep();
      await vi.waitFor(() => expect(resend.asked).toBe(7), { timeout: 10_000 });
      const round = (k: number) => stores.map((s) => s[k]);
      expect(resend.went).toEqual([...round(0), stores[0][1], stores[1][1]]);
      line = await server();
      await later();
      await line.sweep();
      eachOnce(stores.flat());
      for (const s of stores) expect(resend.went.filter((x) => s.includes(x))).toEqual(s);
      expect(await left()).toBe(0);
    }, 30_000);

    it("two servers and five stores, any answer by chance: each once", async () => {
      let seed = 11;
      const chance = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
      const bad: Answer[] = ["none", "lost", 408, 500, 503, 429];
      const list: string[] = [];
      for (let i = 0; i < 5; i++) list.push(...(await claimed(4, ["confirmed"], await newStore())));
      const two = await server();
      resend.how = () => (chance() < 0.3 ? bad[Math.floor(chance() * bad.length)] : "ok");
      for (let i = 0; i < 40 && (await left()); i++) {
        await Promise.all([line.sweep(), two.sweep()]);
        await later();
      }
      eachOnce(list);
      expect(await left()).toBe(0);
    }, 120_000);
  });
});
