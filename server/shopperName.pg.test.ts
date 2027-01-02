/* Whose order may change the name on a shopper's account (server/shoppers.ts), through the real order route on a real
   Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from
   .env.local) of a database on this computer whose name ends in _test, made for it. */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

/* an order sent here with no mobile is one from before 29 Dec 2026, when a pickup needed none: kept as it was then */
vi.mock("@/components/safeOrder", async (real) => {
  const m = await real<typeof import("@/components/safeOrder")>();
  const checkCheckout: typeof m.checkCheckout = (f, opts) => {
    if ((f as { phone?: unknown } | null)?.phone !== "") return m.checkCheckout(f, opts);
    const r = m.checkCheckout({ ...(f as object), phone: "0791234567" }, opts);
    return r.ok ? { ...r, value: { ...r.value, phone: "" } } : r;
  };
  return { ...m, checkCheckout };
});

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

describe.skipIf(!ok)("the name on a shopper's account", () => {
  let pool: import("pg").Pool;
  let slug = "";
  let n = Date.now() % 1_000_000;
  let net = 0;
  const req = (body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}/x`, {
      method: body ? "POST" : "GET",
      headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", cookie, "x-forwarded-for": `2001:db8:${(++net).toString(16)}:5::1` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const mobile = () => `079${1_000_000 + (++n * 7919) % 8_999_999}`;
  const mail = () => `shopper${++n}@example.test`;
  /* (a mobile of its own on every order: only the email says whose account it is) */
  async function order(email: string, name: string, cookie = "", phone = mobile()) {
    const { POST } = await import("@/app/api/public/store/[slug]/orders/route");
    const r = await POST(req({ lines: [{ id: 1, qty: 1 }], customer: { name, phone, email, pay: "cash", fulfil: "pickup" }, lang: "en" }, cookie), { params: Promise.resolve({ slug }) });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  }
  const idOf = async (email: string) => String((await (await import("./shoppers")).shopperByEmail(email))?.id);
  const nameOf = async (email: string) => (await (await import("./shoppers")).shopperProfile(await idOf(email)))?.name;
  async function signIn(email: string) {
    const res = NextResponse.json({});
    await (await import("./shoppers")).startShopperSession(res, req(), await idOf(email));
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`s${k}@example.test`, `+9627${k}`])).rows[0].id);
    slug = `names-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro')`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash"] };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [{ id: 1, name: "P", price: 10, quantity: 500, kind: "standard" }]], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
  }, 120_000);
  afterAll(async () => void (await pool?.end()));

  it("before anyone signed in to it, it is the latest order's", async () => {
    const email = mail();
    await order(email, "Wrong Person");
    await order(email, "Ahmad Ali");
    expect(await nameOf(email)).toBe("Ahmad Ali");
  });

  it("once its owner signed in, a stranger's order with his email leaves it; his own order changes it", async () => {
    const email = mail();
    await order(email, "Ahmad Ali");
    const mine = await signIn(email);
    await order(email, "Some Stranger");
    expect(await nameOf(email)).toBe("Ahmad Ali");
    /* a stranger signed in to an account of his own is still a stranger here */
    const his = mail();
    await order(his, "Another Shopper");
    await order(email, "Another Stranger", await signIn(his));
    expect(await nameOf(email)).toBe("Ahmad Ali");
    expect(await nameOf(his)).toBe("Another Shopper");
    await order(email, "Ahmad Saleh", mine);
    expect(await nameOf(email)).toBe("Ahmad Saleh");
    /* and his order for someone else's email doesn't rename him */
    await order(mail(), "My Sister", mine);
    expect(await nameOf(email)).toBe("Ahmad Saleh");
  });

  it("a name has its capitals however it was typed: on the order, the account, the bell and «حسابي»; the same checkout sent twice is one order", async () => {
    const m = await import("./shoppers");
    const { POST } = await import("@/app/api/public/store/[slug]/orders/route");
    const email = mail();
    const attempt = crypto.randomUUID();
    const phone = mobile();
    const send = async (name: string) => (await (await POST(req({ attempt, lines: [{ id: 1, qty: 1 }], customer: { name, phone, email, pay: "cash", fulfil: "pickup" }, lang: "en" }), { params: Promise.resolve({ slug }) })).json()) as { result: string; order: { number: number } };
    const first = await send("ahmad AL-MASRI");
    expect(first.result).toBe("ok");
    expect((await send("ahmad AL-MASRI")).order.number).toBe(first.order.number);
    const { rows } = await pool.query(`SELECT o.customer_name AS name, n.params->>'name' AS told FROM store_orders o JOIN shops s ON s.account_id = o.account_id JOIN notifications n ON n.account_id = o.account_id AND n.kind = 'orderPlaced' AND n.params->>'number' = o.number::text WHERE s.slug = $1 AND o.number = $2`, [slug, first.order.number]);
    const { open } = await import("./crypto");
    expect(rows.map((r) => [open(r.name), open(r.told)])).toEqual([["Ahmad Al-Masri", "Ahmad Al-Masri"]]);
    expect(await nameOf(email)).toBe("Ahmad Al-Masri");
    expect(await m.saveShopperProfile(await idOf(email), { firstName: "AHMAD", lastName: "o'neil", phone: "" })).toEqual({ ok: true });
    expect(await m.shopperProfile(await idOf(email))).toMatchObject({ firstName: "Ahmad", lastName: "O'Neil", name: "Ahmad O'Neil" });
  });

  it("an account with no name takes the first that comes", async () => {
    const email = mail();
    await order(email, "Ahmad Ali");
    await signIn(email);
    await pool.query(`UPDATE shopper_accounts SET name = NULL WHERE id = $1`, [await idOf(email)]);
    await order(email, "Ahmad Ali");
    expect(await nameOf(email)).toBe("Ahmad Ali");
  });

  /* ---------- the account is the email's (owner, 27 Dec 2026) ---------- */
  const ordersOf = async (email: string) => {
    const m = await import("./shoppers");
    return (await m.shopperOrders({ hash: m.shopperKey(email) })).length;
  };

  it("an order is only its email's: the same mobile typed with another email opens nothing of his", async () => {
    const [mine, stranger] = [mail(), mail()];
    const phone = mobile();
    await order(mine, "Ahmad Ali", "", phone);
    await order(stranger, "Some Stranger", "", phone);
    await order(mine.toUpperCase(), "Ahmad Ali");
    expect([await ordersOf(mine), await ordersOf(stranger)]).toEqual([2, 1]);
  });

  it("an order without an email is refused, and makes no account", async () => {
    const before = (await pool.query(`SELECT count(*)::int AS n FROM shopper_accounts`)).rows[0].n;
    await expect(order("", "No Email")).rejects.toThrow('"fields":["email"]');
    expect((await pool.query(`SELECT count(*)::int AS n FROM shopper_accounts`)).rows[0].n).toBe(before);
  });

  it("his email never changes from «حسابي»; his mobile does, a wrong one is refused, and an order never brings it back", async () => {
    const m = await import("./shoppers");
    const email = mail();
    await order(email, "Ahmad Ali", "", "0791234567");
    await signIn(email);
    const id = await idOf(email);
    expect(await m.shopperProfile(id)).toMatchObject({ email, phone: "791234567" });
    expect(await m.saveShopperProfile(id, { firstName: "Ahmad", phone: "123" })).toEqual({ ok: false, fields: ["phone"] });
    expect(await m.saveShopperProfile(id, { firstName: "Ahmad", phone: "", email: "other@example.test" })).toEqual({ ok: true });
    /* birthday and gender are no longer asked for: an old page's are ignored */
    const kept = async () => (await pool.query(`SELECT birthday, gender FROM shopper_accounts WHERE id = $1`, [id])).rows[0];
    expect(await m.saveShopperProfile(id, { firstName: "Ahmad", phone: "", birthday: "2001-05-06", gender: "m" })).toEqual({ ok: true });
    expect(await kept()).toEqual({ birthday: null, gender: null });
    await order(email, "Ahmad Ali", "", "0797654321");
    expect(await m.shopperProfile(id)).toMatchObject({ email, phone: "" });
  });

  it("promotional messages off: his email and every mobile of his orders are left out, and on again brings them back", async () => {
    const m = await import("./shoppers");
    const email = mail();
    const [a, b] = [mobile(), mobile()].map((x) => `+962${x.slice(1)}`);
    await order(email, "Ahmad Ali", "", `0${a.slice(4)}`);
    const me = { id: await idOf(email), hash: m.shopperKey(email) };
    const off = async () => [(await m.promoOffAmong(pool, "email", [email])).size, (await m.promoOffAmong(pool, "mobile", [a, b])).size];
    await m.setShopperPromo(me, false);
    await order(email, "Ahmad Ali", "", `0${b.slice(4)}`);
    expect(await off()).toEqual([1, 2]);
    /* deleted and made again by a new order: still off, and his own to turn on */
    await m.deleteShopper(me);
    await order(email, "Ahmad Ali", "", `0${a.slice(4)}`);
    const again = { id: await idOf(email), hash: me.hash };
    expect(await m.shopperProfile(again.id)).toMatchObject({ promo: false });
    expect(await ordersOf(email)).toBe(1);
    await m.setShopperPromo(again, true);
    expect(await off()).toEqual([0, 0]);
  });

  it("the sign-in: the emailed code opens it, a wrong one doesn't, and the answer never says whether the email has an account", async () => {
    const { POST: code } = await import("@/app/api/shopper/code/route");
    const { POST: verify } = await import("@/app/api/shopper/verify/route");
    vi.stubEnv("NODE_ENV", "development");
    const said: string[] = [];
    const log = vi.spyOn(console, "info").mockImplementation((x: string) => void said.push(x));
    try {
      const email = mail();
      await order(email, "Ahmad Ali");
      const ask = req({ email, lang: "en" });
      const known = await code(ask);
      const unknown = await code(req({ email: mail(), lang: "en" }));
      expect([known.status, await known.json()]).toEqual([unknown.status, await unknown.json()]);
      await vi.waitFor(() => expect(said.some((x) => x.includes(email))).toBe(true), 5_000);
      const right = /: (\d{6})$/.exec(said.find((x) => x.includes(email))!)![1];
      const wrong = await verify(req({ email, code: right === "000000" ? "000001" : "000000" }));
      expect(wrong.status).toBe(401);
      const ok = await verify(req({ email: ` ${email.toUpperCase()} `, code: right }));
      expect(ok.status).toBe(200);
      expect(ok.cookies.get("bastah-shopper")?.value).toBeTruthy();
      expect((await verify(req({ email: mail(), code: right }))).status).toBe(401);
      expect((await code(req({ phone: "0791234567" }))).status).toBe(400);
    } finally {
      log.mockRestore();
      vi.unstubAllEnvs();
    }
  }, 20_000);

  /* ---------- an order sent again (its answer was lost) with the email corrected ---------- */
  async function corrected(from: string, to: string, name: string, phone: string) {
    const { POST } = await import("@/app/api/public/store/[slug]/orders/route");
    const key = `attempt-${++n}-0123456789`;
    const send = async (email: string, more: object) => {
      const r = await POST(req({ lines: [{ id: 1, qty: 1 }], customer: { name, phone, email, pay: "cash", fulfil: "pickup" }, lang: "en", ...more }), { params: Promise.resolve({ slug }) });
      expect(r.status).toBe(200);
      return (await r.json()).order.number as number;
    };
    const first = await send(from, { attempt: key });
    expect(await send(to, { attempt: `${key}-2`, previous: [key] })).toBe(first);
  }

  it("a corrected email leaves nothing with the mistyped one: the account it made is gone", async () => {
    const m = await import("./shoppers");
    const [typo, right] = [mail(), mail()];
    await corrected(typo, right, "Lina Fix", "0797777778");
    expect(await m.shopperByEmail(typo)).toBeNull();
    expect(await m.shopperProfile(await idOf(right))).toMatchObject({ name: "Lina Fix", phone: "797777778" });
    expect(await ordersOf(right)).toBe(1);
  });

  it("... an account with orders of its own has its own name and mobile again, and one that was signed in to is left alone", async () => {
    const m = await import("./shoppers");
    const [theirs, known, right] = [mail(), mail(), mail()];
    await order(theirs, "Omar Own", "", "0791112223");
    /* (his latest order had no mobile) */
    await order(theirs, "Omar Own", "", "");
    await corrected(theirs, right, "Lina Fix", "0797777778");
    expect(await m.shopperProfile(await idOf(theirs))).toMatchObject({ name: "Omar Own", phone: "791112223" });
    expect(await ordersOf(theirs)).toBe(2);
    await order(known, "Rami Known", "", "0791112224");
    const id = await idOf(known);
    await signIn(known);
    await pool.query(`UPDATE store_orders SET shopper_hash = '' WHERE shopper_hash = $1`, [m.shopperKey(known)]);
    await corrected(known, right, "Lina Fix", "0797777778");
    expect(await idOf(known)).toBe(id);
    expect(await m.shopperProfile(id)).toMatchObject({ name: "Rami Known", phone: "791112224" });
  });

  it("... one signed in to with no mobile of its own, its details never saved, doesn't keep the other's mobile", async () => {
    const m = await import("./shoppers");
    const [known, saved] = [mail(), mail()];
    for (const email of [known, saved]) {
      await order(email, "Rami Known", "", "");
      await signIn(email);
    }
    await corrected(known, mail(), "Lina Fix", mobile());
    expect(await m.shopperProfile(await idOf(known))).toMatchObject({ name: "Rami Known", phone: "" });
    /* the mobile he saved himself stays his */
    await pool.query(`UPDATE shopper_accounts SET phone = '791112225', profile_saved_at = now() WHERE id = $1`, [await idOf(saved)]);
    await corrected(saved, mail(), "Lina Fix", mobile());
    expect(await m.shopperProfile(await idOf(saved))).toMatchObject({ phone: "791112225" });
  });

  it("one inbox written many ways gets one inbox's codes, and one long code an hour; an address signed in to before keeps its own", async () => {
    const { POST } = await import("@/app/api/shopper/code/route");
    vi.stubEnv("NODE_ENV", "development");
    const said: string[] = [];
    const log = vi.spyOn(console, "info").mockImplementation((x: string) => void said.push(x));
    const box = `box${++n}`;
    const asked = async (email: string, net: string) => {
      const r = req({ email, lang: "en" });
      r.headers.set("x-forwarded-for", net);
      expect((await POST(r)).status).toBe(200);
    };
    const mine = () => said.filter((x) => x.includes(box));
    const long = () => mine().filter((x) => /[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(x));
    /* the sends go on after the answer: until no more come */
    const quiet = async () => {
      for (let was = -1; was !== said.length; ) {
        was = said.length;
        await new Promise((r) => setTimeout(r, 700));
      }
    };
    try {
      const aliases = Array.from({ length: 10 }, (_, i) => `${box}+${i}@gmail.com`);
      /* (a store takes 5 orders an hour for one inbox: these came from more than one) */
      const { shopperKey } = await import("./shoppers");
      for (const a of aliases) await pool.query(`INSERT INTO shopper_accounts (email_hash, email, name) VALUES ($1, $2, 'Alias')`, [shopperKey(a), a]);
      for (const a of aliases) await asked(a, "2001:db8:aaaa:1::1");
      await quiet();
      expect([mine().length - long().length, long().length]).toEqual([8, 1]);
      for (let i = 0; i < 3; i++) for (const a of aliases) await asked(a, `2001:db8:bbbb:${i + 1}::1`);
      await quiet();
      expect([mine().length - long().length, long().length]).toEqual([20, 1]);
      /* the inbox's owner, who signed in before: his long code still comes, and opens his account only */
      const own = `${box}@gmail.com`;
      await order(own, "Owner");
      await signIn(own);
      await asked(own, "2001:db8:cccc:1::1");
      await vi.waitFor(() => expect(long().length).toBe(2), 5_000);
      expect(long()[1]).toContain(own);
      const code = long()[1].slice(-11);
      const { POST: verify } = await import("@/app/api/shopper/verify/route");
      expect((await verify(req({ email: aliases[0], code }))).status).toBe(401);
      expect((await verify(req({ email: own, code }))).status).toBe(200);
    } finally {
      log.mockRestore();
      vi.unstubAllEnvs();
    }
  }, 90_000);

  it("the layout check's sample shopper is signed in, with his orders and his saved details", async () => {
    const seed = await import("../scripts/layout/seed.mjs");
    const files: Record<string, unknown> = { "server/shoppers.ts": await import("./shoppers"), "components/phone.ts": await import("@/components/phone") };
    await order(seed.SHOPPER.email, "Sample Shopper", "", seed.SHOPPER.phone);
    const token = await seed.signedInShopper((sql: string, args?: unknown[]) => pool.query(sql, args).then((r) => r.rows), (f: string) => files[f]);
    const { GET } = await import("@/app/api/shopper/me/route");
    const cookie = `bastah-shopper=${token}`;
    expect(await (await GET(req(undefined, cookie))).json()).toMatchObject({ result: "ok", signedIn: true });
    const { GET: list } = await import("@/app/api/shopper/orders/route");
    expect((await (await list(req(undefined, cookie))).json()).orders.length).toBeGreaterThan(0);
  });

  it("a database from before: orders of a mobile's account go to their email's, a deleted account's stay with none", async () => {
    const m = await import("./shoppers");
    const [email, gone, only] = [mail(), mail(), mail()];
    await order(email, "Ahmad Ali");
    await order(gone, "Deleted Person");
    /* an order with an email and no mobile belonged to no account then */
    await order(only, "Omar Pickup", "", "");
    await pool.query(`UPDATE store_orders SET shopper_hash = '' WHERE shopper_hash = $1`, [m.shopperKey(only)]);
    await pool.query(`DELETE FROM shopper_accounts WHERE email_hash = $1`, [m.shopperKey(only)]);
    await m.deleteShopper({ id: await idOf(gone), hash: m.shopperKey(gone) });
    await pool.query(`UPDATE store_orders SET shopper_hash = 'by-mobile' WHERE shopper_hash = $1`, [m.shopperKey(email)]);
    await pool.query(`DELETE FROM shopper_accounts WHERE email_hash = $1`, [m.shopperKey(email)]);
    await pool.query(`ALTER TABLE shopper_accounts DROP COLUMN email_hash`);
    const g = globalThis as { __shopperReady?: Promise<void> };
    g.__shopperReady = undefined;
    await m.shopperReady();
    expect([await ordersOf(email), await ordersOf(gone), await ordersOf(only)]).toEqual([1, 0, 1]);
    expect(await nameOf(only)).toBe("Omar Pickup");
    expect(await nameOf(email)).toBe("Ahmad Ali");
    /* a second start changes nothing */
    g.__shopperReady = undefined;
    await m.shopperReady();
    expect(await ordersOf(email)).toBe(1);
  }, 30_000);
});
