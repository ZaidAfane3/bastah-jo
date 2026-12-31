/* Several order emails in one request to Resend (server/orderMail.ts): each reaches its customer once, whatever Resend
   answers, whenever this server stops, and with another one (or an older version) beside it. On a real Postgres, with a
   stand-in for Resend that keeps its keys as Resend does; nothing is sent:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_several_test npx vitest run server/orderMailSeveral.pg.test.ts */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type Mail = { to: string[]; subject: string; text: string };
type Answer = number | "lost" | "none" | "dies-before" | "dies-after";
const resend = {
  /* what it does with the next requests, one each; then it takes everything it can */
  next: [] as (Answer | undefined)[],
  /* an address it won't take, and whether it looks at the addresses before the key */
  bad: "", badFirst: false,
  keys: new Map<string, string>(),
  went: [] as { to: string; subject: string; key: string }[],
  asked: [] as { key: string; to: string[] }[],
  turns: 0,
  turn: async () => {},
};
vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => (resend.turns++, resend.turn()) }));
vi.stubEnv("RESEND_API_KEY", "x");
vi.stubEnv("EMAIL_FROM", "Bastah <no-reply@example.test>");
vi.stubGlobal("fetch", async (url: string, o: { headers: Record<string, string>; body: string }) => {
  if (!url.startsWith("https://api.resend.com/emails")) throw new Error(`not to be called: ${url}`);
  const key = o.headers["Idempotency-Key"];
  const body = JSON.parse(o.body) as Mail | Mail[];
  const list = Array.isArray(body) ? body : [body];
  resend.asked.push({ key, to: list.map((m) => m.to[0]) });
  const how = resend.next.shift();
  if (typeof how === "number") return new Response("{}", { status: how });
  if (how === "none") throw new Error("no connection");
  if (how === "dies-before") return new Promise(() => {});
  const refused = list.some((m) => m.to[0] === resend.bad);
  if (refused && resend.badFirst) return new Response("{}", { status: 422 });
  const was = resend.keys.get(key);
  if (was !== undefined && was !== o.body) return new Response(JSON.stringify({ name: "invalid_idempotent_request" }), { status: 409 });
  if (was === undefined) {
    if (refused) return new Response("{}", { status: 422 });
    resend.keys.set(key, o.body);
    for (const m of list) resend.went.push({ to: m.to[0], subject: m.subject, key });
  }
  if (how === "lost") throw new Error("the connection dropped");
  if (how === "dies-after") return new Promise(() => {});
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

describe.skipIf(!ok)("several order emails in one request", () => {
  const T = "store_order_notices_sent";
  /* how the version before this one took an email, and put back one with no answer */
  const PAST = {
    take: `UPDATE ${T} t SET email_at = now() + interval '5 minutes' FROM store_orders o
            WHERE o.id = t.order_id AND (t.order_id, t.step) = (SELECT order_id, step FROM ${T} WHERE email_at <= now() ORDER BY email_at, order_id LIMIT 1 FOR UPDATE SKIP LOCKED)
           RETURNING t.order_id, extract(epoch from t.sent_at)::text AS at`,
    later: `UPDATE ${T} t SET email_at = now() + GREATEST(interval '1 minute', now() - t.sent_at) WHERE t.order_id = $1 AND t.step = $2 AND extract(epoch from t.sent_at)::text = $3`,
  };
  let pool: import("pg").Pool;
  let account = "";
  let n = 0;
  /* the words change with every try, as an invoice's link does (its time is in it) */
  let made = 0;
  const address = new Map<string, string>();
  let gone = new Set<string>();
  let breaks = "";
  let whileMade: (order: string) => Promise<void> = async () => {};
  const server = async () => {
    vi.resetModules();
    const { orderMailLine } = await import("./orderMail");
    return orderMailLine({
      table: T, what: "step", log: "t", stage: (s) => ({ received: "pending", confirmed: "processing", delivered: "delivered" })[s] ?? "",
      email: async (_a, order, step) => {
        await whileMade(order);
        if (order === breaks) throw new Error("the database hiccuped");
        return gone.has(order) ? null : { to: address.get(order) ?? "", lang: "en", subject: `${step} ${order}`, heading: "h", text: `try ${++made}` };
      },
    });
  };
  type Server = Awaited<ReturnType<typeof server>>;
  let line: Server;
  const orders = async (count: number, status = "processing") => {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const k = ++n;
      const id = String((await pool.query(`INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method, payment_status, lang) VALUES ($1, $2, $3, '[]', 5, 5, 'pickup', 'x', 'x', 'cash', 'test', 'en') RETURNING id`, [account, k, status])).rows[0].id);
      address.set(id, `c${k}@example.test`);
      out.push(id);
    }
    return out;
  };
  const claimed = async (count: number, step = "confirmed", status = "processing") => {
    const list = await orders(count, status);
    for (const o of list) await line.claim(account, o, step);
    return list;
  };
  /* the wait of what was refused or not answered is over, as after some minutes; what surely never went stays known as so */
  const later = () => pool.query(`UPDATE ${T} SET batch_at = CASE WHEN email_batch IS NOT NULL OR (batch_at = email_at AND email_at > now()) THEN now() ELSE batch_at END, email_at = CASE WHEN email_batch IS NULL AND email_at > now() THEN now() ELSE email_at END`);
  const rows = async () => (await pool.query(`SELECT order_id::text AS id, step, email_at, email_batch, batch_at FROM ${T} ORDER BY order_id, step`)).rows;
  const left = async () => (await rows()).filter((r) => r.email_at !== null).length;
  const failures = async () => (await pool.query(`SELECT ref, status FROM email_failures WHERE account_id = $1 ORDER BY ref`, [account])).rows;
  const times = () => { const m = new Map<string, number>(); for (const w of resend.went) m.set(w.subject, (m.get(w.subject) ?? 0) + 1); return m; };
  const eachOnce = (list: string[], step = "confirmed") => expect([...times()].sort()).toEqual(list.map((o) => [`${step} ${o}`, 1]).sort());

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    const slug = `sev-${Date.now() % 1_000_000_000}`;
    account = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $1, 'none') RETURNING id`, [`${slug}@example.test`])).rows[0].id);
  }, 90_000);
  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await pool.query(`DELETE FROM ${T}`);
    await pool.query(`DELETE FROM email_failures WHERE account_id = $1`, [account]);
    Object.assign(resend, { next: [], bad: "", badFirst: false, keys: new Map(), went: [], asked: [], turns: 0, turn: async () => {} });
    gone = new Set();
    breaks = "";
    whileMade = async () => {};
    line = await server();
  });
  afterAll(async () => void (await pool?.end()));

  it("120 go in three requests, each on its turn; one alone goes as it always did", async () => {
    const list = await claimed(120);
    await line.sweep();
    eachOnce(list);
    expect(resend.asked.map((a) => a.to.length)).toEqual([50, 50, 20]);
    expect([resend.turns, await left(), await failures()]).toEqual([3, 0, []]);
    const [one] = await claimed(1);
    await line.sweep();
    expect(resend.asked.at(-1)?.key).toMatch(new RegExp(`^order-mail:step:${one}:confirmed:`));
  });

  it.each([429, 401, 403])("refused for now (%i): all go back, the line rests, and they go together later", async (status) => {
    const list = await claimed(70);
    resend.next = [status];
    await line.sweep();
    expect([resend.asked.length, resend.went.length, await left()]).toEqual([1, 0, 70]);
    await line.go();
    expect(resend.asked).toHaveLength(1);
    await later();
    await line.sweep();
    eachOnce(list);
    expect(resend.asked.map((a) => a.to.length)).toEqual([50, 50, 20]);
    expect(resend.asked[1].key).not.toBe(resend.asked[0].key);
  });

  it.each<[string, Answer]>([["the answer was lost after it went", "lost"], ["no answer, it never went", "none"], ["500", 500], ["503", 503], ["408", 408], ["the server died before it left", "dies-before"], ["the server died after it went", "dies-after"]])("%s: the same emails again under the same key, each once", async (_name, how) => {
    const list = await claimed(50);
    resend.next = [how];
    void line.sweep();
    await vi.waitFor(() => expect(resend.asked).toHaveLength(1));
    if (typeof how === "number" || how === "lost" || how === "none") await vi.waitFor(async () => expect((await rows()).every((r) => r.batch_at.getTime() < Date.now() + 120_000)).toBe(true));
    expect(new Set((await rows()).map((r) => r.email_batch.split(".")[0])).size).toBe(1);
    /* another server, more emails waiting: nothing until its time comes, then the same ones, without the new ones */
    line = await server();
    const more = await claimed(3);
    await line.sweep();
    expect(resend.asked[1].to).toHaveLength(3);
    await later();
    await line.sweep();
    expect(resend.asked[2]).toEqual(resend.asked[0]);
    eachOnce([...list, ...more]);
    expect(await left()).toBe(0);
  });

  it("refused for now after a try that may have gone: still only under its key", async () => {
    const list = await claimed(5);
    resend.next = ["lost", 429, 401, 503];
    for (let i = 0; i < 5; i++) {
      await line.sweep();
      await later();
    }
    eachOnce(list);
    expect(new Set(resend.asked.map((a) => a.key)).size).toBe(1);
    expect(await left()).toBe(0);
  });

  it("one address Resend won't take: only that email fails, also after a try with no answer", async () => {
    for (const first of [[], ["none"]] as Answer[][]) {
      await pool.query(`DELETE FROM ${T}`);
      Object.assign(resend, { went: [], next: first });
      const list = await claimed(6);
      resend.bad = address.get(list[2]) ?? "";
      await line.sweep();
      await later();
      await line.sweep();
      eachOnce(list.filter((o) => o !== list[2]));
      expect(await rows()).toHaveLength(5);
      expect([await left(), (await failures()).filter((f) => f.ref === `${list[2]}:confirmed`)]).toEqual([0, [{ ref: `${list[2]}:confirmed`, status: 422 }]]);
    }
  });

  it.each([true, false])("they went, the answer was lost, and an address became one Resend won't take (looked at before the key: %s): none twice", async (badFirst) => {
    const list = await claimed(6);
    resend.next = ["lost"];
    await line.sweep();
    address.set(list[1], "not-an-address");
    Object.assign(resend, { bad: "not-an-address", badFirst });
    await later();
    await line.sweep();
    eachOnce(list);
    expect(await left()).toBe(0);
  });

  it.each([true, false])("no answer, one changed its address and another is refused: only the refused one fails (addresses first: %s)", async (badFirst) => {
    const list = await claimed(6);
    resend.next = ["none"];
    await line.sweep();
    address.set(list[1], "new@example.test");
    Object.assign(resend, { bad: address.get(list[2]), badFirst });
    await later();
    await line.sweep();
    eachOnce(list.filter((o) => o !== list[2]));
    expect(resend.went.find((w) => w.subject.endsWith(` ${list[1]}`))?.to).toBe("new@example.test");
    expect([await left(), await failures()]).toEqual([0, [{ ref: `${list[2]}:confirmed`, status: 422 }]]);
  });

  it.each([true, false])("no answer, and the changed one is what is refused, or all changed: only the refused one fails (addresses first: %s)", async (badFirst) => {
    for (const changed of [1, 6]) {
      await pool.query(`DELETE FROM ${T}`);
      Object.assign(resend, { went: [], next: ["none"], bad: "", badFirst });
      const list = await claimed(6);
      await line.sweep();
      for (const o of list.slice(0, changed)) address.set(o, `new-${o}@example.test`);
      resend.bad = `new-${list[0]}@example.test`;
      await later();
      await line.sweep();
      eachOnce(list.slice(1));
      expect([await left(), (await failures()).filter((f) => list.includes(f.ref.split(":")[0]))]).toEqual([0, [{ ref: `${list[0]}:confirmed`, status: 422 }]]);
    }
  });

  it("they went, the answer was lost, all changed and one is refused before the key is looked at: none twice, only that one listed", async () => {
    const list = await claimed(4);
    resend.next = ["lost"];
    await line.sweep();
    for (const o of list) address.set(o, `new-${o}@example.test`);
    Object.assign(resend, { bad: `new-${list[0]}@example.test`, badFirst: true });
    await later();
    await line.sweep();
    eachOnce(list);
    expect([await left(), await failures()]).toEqual([0, [{ ref: `${list[0]}:confirmed`, status: 422 }]]);
  });

  it.each<[string, Answer, Answer, boolean]>([
    ["it had gone; no answer", "lost", "none", true], ["it had gone; the server died", "lost", "dies-before", true], ["it had gone; refused for now", "lost", 429, false],
    ["it never went; refused for now", "none", 429, false], ["it never went; no answer, nor did the others", "none", "none", false], ["it never went; the others did, no answer", "none", "lost", true],
  ])("the others are asked while a changed one is held back. %s: never twice, and listed only if it can't be known", async (_name, first, then, unsure) => {
    const list = await claimed(6);
    resend.next = [first];
    await line.sweep();
    address.set(list[1], "new@example.test");
    Object.assign(resend, { bad: "new@example.test", badFirst: true, next: [undefined, then] });
    await later();
    void line.sweep();
    await vi.waitFor(() => expect(resend.asked).toHaveLength(3));
    expect(resend.asked[2]).toEqual({ key: resend.asked[0].key, to: resend.asked[0].to.filter((_, i) => i !== 1) });
    await new Promise((r) => setTimeout(r, 200));
    resend.bad = "";
    line = await server();
    await later();
    await line.sweep();
    expect([...times().values()].every((k) => k === 1)).toBe(true);
    const went = times().has(`confirmed ${list[1]}`);
    expect([times().size, went, await left()]).toEqual([first === "lost" || !unsure ? 6 : 5, first === "lost" || !unsure, 0]);
    expect(await failures()).toEqual(unsure ? [{ ref: `${list[1]}:confirmed`, status: 0 }] : []);
  });

  it("one refused, then put back one by one: a stop in the middle loses none and sends none twice", async () => {
    const list = await claimed(6);
    resend.bad = address.get(list[5]) ?? "";
    resend.next = [422, "lost", 429];
    await line.sweep();
    expect(resend.asked.map((a) => a.to.length)).toEqual([6, 1, 1]);
    await later();
    line = await server();
    await line.sweep();
    eachOnce(list.slice(0, 5));
    expect(resend.asked.slice(1).every((a) => a.key.startsWith("order-mail:step:"))).toBe(true);
  });

  it("two servers at once: each email once, no request under two keys", async () => {
    const list = await claimed(130);
    const two = await server();
    await Promise.all([line.sweep(), two.sweep()]);
    eachOnce(list);
    /* and a request whose answer never came: only one of them sends it again */
    const again = await claimed(20);
    resend.next = ["lost"];
    await line.sweep();
    await later();
    const before = resend.asked.length;
    await Promise.all([line.sweep(), two.sweep()]);
    expect(resend.asked).toHaveLength(before + 1);
    eachOnce([...list, ...again]);
  });

  it("this server was away so long that another one took its emails: it doesn't send them", async () => {
    const list = await claimed(4);
    const two = await server();
    let away = true;
    resend.turn = async () => {
      if (!away) return;
      away = false;
      await later();
      await two.sweep();
    };
    await line.sweep();
    eachOnce(list);
    expect(await left()).toBe(0);
  });

  it("this server stood still after the key was saved, and another one sent them: its own refusal puts none back", async () => {
    const list = await claimed(4);
    const two = await server();
    /* the first request leaves only once the other server is done, and is refused for now */
    const { fetch } = globalThis;
    let first = true;
    vi.stubGlobal("fetch", async (...a: Parameters<typeof fetch>) => {
      if (!first) return fetch(...a);
      first = false;
      await later();
      await two.sweep();
      return new Response("{}", { status: 429 });
    });
    await line.sweep();
    vi.stubGlobal("fetch", fetch);
    await later();
    await (await server()).sweep();
    eachOnce(list);
    expect(await left()).toBe(0);
  });

  it("refused for now while sent alone, at once: they go together later; with no answer, each alone under its own key", async () => {
    const list = await orders(6);
    const now = async (o: string) => {
      const c = await line.claim(account, o, "confirmed", true);
      expect(c && (await line.sendNow(c))).toBe(true);
    };
    resend.next = [429, 401, 429, "lost", 500, "none"];
    for (const o of list) await now(o);
    await later();
    await line.sweep();
    eachOnce(list);
    expect(resend.asked.slice(6).map((a) => a.to.length)).toEqual([3, 1, 1, 1]);
    expect(await left()).toBe(0);
  });

  it("an email tried before, alone, never joins a request of several", async () => {
    const list = await claimed(1);
    resend.next = ["lost"];
    await line.sweep();
    list.push(...(await claimed(3)));
    await later();
    await line.sweep();
    eachOnce(list);
    expect(resend.asked.map((a) => a.to.length).sort()).toEqual([1, 1, 3]);
  });

  it("an older version beside it, or put back: what it tried goes alone, and it never takes a request of several", async () => {
    const list = await claimed(4);
    /* its take and its answer that says nothing, as they were before 30 Dec 2026 */
    const [old] = (await pool.query(PAST.take)).rows;
    resend.went.push({ to: "", subject: `confirmed ${old.order_id}`, key: "old" });
    resend.keys.set(`order-mail:step:${old.order_id}:confirmed:${old.at}`, "sent by the old one");
    await pool.query(PAST.later, [old.order_id, "confirmed", old.at]);
    resend.next = ["lost"];
    await line.sweep();
    /* ten minutes later: longer than any try takes */
    await pool.query(`UPDATE ${T} SET email_at = email_at - interval '10 minutes'`);
    expect((await pool.query(PAST.take)).rows.map((r) => r.order_id)).toEqual([old.order_id]);
    expect((await pool.query(PAST.take)).rows).toEqual([]);
    await later();
    await line.sweep();
    eachOnce(list);
    expect(await left()).toBe(0);
  });

  it("of one order, \"received\" leaves in an earlier request than \"delivered\"", async () => {
    const list = await orders(3, "delivered");
    for (const s of ["received", "delivered"]) for (const o of list) await line.claim(account, o, s);
    await line.sweep();
    expect(resend.went.map((w) => w.subject.split(" ")[0])).toEqual([...Array(3).fill("received"), ...Array(3).fill("delivered")]);
    expect(resend.asked).toHaveLength(2);
  });

  it("cancelled or deleted while the emails were made or waited for their turn: not sent, the others are", async () => {
    const list = await claimed(5);
    resend.turn = async () => {
      await pool.query(`UPDATE store_orders SET status = 'cancelled' WHERE id = $1`, [list[0]]);
      await pool.query(`DELETE FROM store_orders WHERE id = $1`, [list[1]]);
    };
    gone.add(list[2]);
    await line.sweep();
    eachOnce(list.slice(3));
    expect((await rows()).map((r) => r.id)).toEqual(list.slice(3));
  });

  it("cancelled after a try with no answer: the rest go under the same key", async () => {
    const list = await claimed(5);
    resend.next = ["none"];
    await line.sweep();
    await pool.query(`UPDATE store_orders SET status = 'cancelled' WHERE id = $1`, [list[0]]);
    await later();
    await line.sweep();
    eachOnce(list.slice(1));
    expect([new Set(resend.asked.map((a) => a.key)).size, await left()]).toEqual([1, 0]);
  });

  it("one that can't be made for a moment: the others go; in a request sent again, all wait for it", async () => {
    const list = await claimed(5);
    breaks = list[0];
    resend.next = ["none"];
    await line.sweep();
    expect(resend.asked[0].to).toHaveLength(4);
    breaks = list[3];
    await later();
    await line.sweep();
    expect(resend.asked.map((a) => a.to.length)).toEqual([4, 1]);
    breaks = "";
    await later();
    await line.sweep();
    eachOnce(list);
    expect(resend.asked[2]).toEqual(resend.asked[0]);
  });

  it("after 12 hours it is left and Diwan told; one that failed before and went has its line taken away", async () => {
    const list = await claimed(4);
    const { noteEmailFailure } = await import("./emailFailures");
    for (const o of [list[1], list[2]]) await noteEmailFailure({ accountId: account, kind: "notice", ref: `${o}:confirmed`, status: 422 });
    await pool.query(`UPDATE ${T} SET sent_at = sent_at - interval '13 hours', email_at = sent_at - interval '13 hours' WHERE order_id = $1`, [list[0]]);
    await line.sweep();
    eachOnce(list.slice(1));
    expect(await failures()).toEqual([{ ref: `${list[0]}:confirmed`, status: (await import("@/components/diwan/emailKinds")).WAITED_TOO_LONG }]);
    expect(await left()).toBe(0);
  });

  it("the wait between tries of a request doubles with its age", async () => {
    await claimed(3);
    resend.next = ["none", "none"];
    await line.sweep();
    const wait = async () => Math.round(((await rows())[0].batch_at.getTime() - Date.now()) / 60_000);
    expect(await wait()).toBe(1);
    await pool.query(`UPDATE ${T} SET sent_at = sent_at - interval '40 minutes', batch_at = now()`);
    await line.sweep();
    expect(await wait()).toBe(40);
    expect(new Set((await rows()).map((r) => Number(r.batch_at))).size).toBe(1);
  });
});
