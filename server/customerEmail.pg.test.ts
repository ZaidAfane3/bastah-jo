/* A customer's whole email for a press on the hidden one (app/api/customer-email; owner, 29 Dec 2026): of the signed-in
   merchant's own order, cart or contact message only, one at a time and not without end. On a real Postgres.
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_customeremail_test npx vitest run server/customerEmail.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "0" }));
vi.mock("./tickets", () => ({ merchantRoute: (run: (req: Request, me: { id: string }) => unknown) => (req: Request) => run(req, who) }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("a customer's whole email", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const account = async () => {
    const k = ++n;
    return String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`c${k}@shop.test`, `+9627${k}`])).rows[0].id);
  };
  const ask = async (from: unknown, id: unknown) => {
    const { POST } = await import("@/app/api/customer-email/route");
    const res = (await (POST as unknown as (r: Request) => Promise<Response>)(new Request("http://localhost/api/customer-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from, id }) }))) as Response;
    return { status: res.status, ...((await res.json()) as { result: string; email?: string }) };
  };
  let mine = "";
  let other = "";
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const { seal, emailKey } = await import("./crypto");
    [mine, other] = [await account(), await account()];
    const one = async (sql: string, v: unknown[]) => String((await pool.query(`${sql} RETURNING id`, v)).rows[0].id);
    ids.order = await one(`INSERT INTO store_orders (account_id, number, status, subtotal, total, customer_name, customer_email, payment_method) VALUES ($1, 1, 'pending', 5, 5, 'Sara', $2, 'cash')`, [mine, seal("sara.k@mail.test")]);
    ids.cart = await one(`INSERT INTO store_carts (account_id, key_hash, email, email_hash, lang, items, subtotal, updated_at) VALUES ($1, $2, $3, $4, 'en', '[]', 5, now())`, [mine, `k${n}`, seal("cart@mail.test"), emailKey("cart@mail.test")]);
    const { notify } = await import("./notify");
    await notify(mine, "contactMessage", { name: "Omar", subject: "oma***@mail.test", note: "Hi", email: "omar@mail.test", lang: "en" }, undefined, { email: false });
    ids.message = String((await pool.query(`SELECT id FROM notifications WHERE account_id = $1`, [mine])).rows[0].id);
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM accounts WHERE id = ANY($1)`, [[mine, other]]);
  });

  it("gives it for his own order, cart and message", async () => {
    who.id = mine;
    expect(await ask("order", ids.order)).toEqual({ status: 200, result: "ok", email: "sara.k@mail.test" });
    expect(await ask("cart", ids.cart)).toEqual({ status: 200, result: "ok", email: "cart@mail.test" });
    expect(await ask("message", ids.message)).toEqual({ status: 200, result: "ok", email: "omar@mail.test" });
  });
  it("never another merchant's", async () => {
    who.id = other;
    for (const from of ["order", "cart", "message"]) expect(await ask(from, ids[from]), from).toEqual({ status: 404, result: "none" });
  });
  it("refuses anything else", async () => {
    who.id = mine;
    for (const [from, id] of [["account", ids.order], ["toString", ids.order], ["order", "1 OR 1=1"], ["order", ""], [null, ids.order]]) expect((await ask(from, id)).status).toBe(400);
  });
  it("stops at 60 in an hour", async () => {
    who.id = other;
    let last = 0;
    for (let i = 0; i < 61; i++) last = (await ask("order", "1")).status;
    expect(last).toBe(429);
  });
});
