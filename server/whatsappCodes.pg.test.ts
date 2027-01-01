/* Codes by WhatsApp on a real Postgres, with a stand-in for Meta and for the mailbox: checking a number at sign-up and in
   Settings, and a forgotten password's code. An unchecked number never gets one, nobody can tell which case it was, and
   while WhatsApp is off every answer is what it was. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL
   given in the environment (never read from .env.local) of a database on this computer whose name ends in _test, with no
   other test in it at the same time:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_whatsapp_test npx vitest run server/whatsappCodes.pg.test.ts */
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] as { to: string; code: string }[], notices: [] as { to: string; subject: string; text: string }[], ip: "" }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers({ "x-forwarded-for": mail.ip }) }));
vi.mock("./email", async (real) => ({ ...(await real<object>()), emailOn: () => true, sendEmail: async (e: { to: string; code: string }) => void mail.sent.push(e), sendEmailSoon: (e: { to: string; subject: string; text: string }) => void mail.notices.push(e) }));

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
const PASSWORD = "the old password";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
type Json = Record<string, unknown>;
type Meta = { url: string; to: string; code: string; lang: string; auth: string };

describe.skipIf(!ok)("codes by WhatsApp", () => {
  let pool: import("pg").Pool;
  let crypto: typeof import("./crypto");
  let hash = "";
  let n = Date.now() % 1_000_000;
  let net = 0;
  const place = () => `2001:db8:${(++net).toString(16)}:3::1`;

  /* Meta: what it was sent, and how it answers ("down": the connection fails) */
  const meta = { got: [] as Meta[], answer: 200 as number | "down" };
  const said: string[] = [];

  const turn = (on: boolean) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ('two_step_phone', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ on })]);
  const keys = (on: boolean) => {
    for (const [k, v] of [["WHATSAPP_TOKEN", "test-token"], ["WHATSAPP_PHONE_ID", "1234567"], ["WHATSAPP_CODE_TEMPLATE", "bastah_code"]]) vi.stubEnv(k, on ? v : "");
  };
  const cap = (perDay: number) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ('sms_daily_cap', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ perDay })]);

  /* one message a day is the least Diwan can set, so one is sent first */
  const reachCap = async () => {
    await cap(1);
    await (await import("./whatsapp")).sendWhatsAppCode("+962790000002", "000111", "en").catch(() => {});
    meta.got = [];
  };
  const req = (path: string, o: { ip?: string; body?: unknown; cookie?: string; method?: string } = {}) => {
    mail.ip = o.ip ?? place();
    return new NextRequest(`http://${HOST}${path}`, {
      method: o.method ?? (o.body === undefined ? "GET" : "POST"),
      headers: { host: HOST, origin: `http://${HOST}`, cookie: o.cookie ?? "", "content-type": "application/json", "x-forwarded-for": mail.ip },
      ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }),
    });
  };
  type Handler = (r: NextRequest) => Promise<Response>;
  const routes = {} as Record<"signup" | "code" | "phone" | "account" | "save" | "request" | "verify" | "set" | "login" | "setup" | "off", Handler>;
  const call = async (h: Handler, o: Parameters<typeof req>[1]) => {
    const r = await h(req("/x", o));
    return { status: r.status, body: (await r.json()) as Json, cookie: r.headers.getSetCookie().filter((c) => !/=;/.test(c)).map((c) => c.split(";")[0]).join("; ") };
  };
  const settle = () => new Promise((r) => setTimeout(r, 60));

  type Shop = { id: string; email: string; phone: string; cookie: string };
  /* `old`: made before the last hour, so the sign-up's own step is over */
  async function merchant(o: { checked?: boolean; twoStep?: string; old?: boolean } = {}): Promise<Shop> {
    const k = ++n;
    const email = `w${k}@example.test`;
    const phone = `+96279${String(k).padStart(7, "0")}`;
    const { rows } = await pool.query(
      `INSERT INTO accounts (name, email, email_hash, phone, phone_hash, password_hash, phone_checked_hash, totp_on, two_step_method, two_step_phone) VALUES ('T', $1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [crypto.seal(email), crypto.emailKey(email), crypto.seal(phone), crypto.phoneKey(phone), hash, o.checked ? crypto.phoneKey(phone) : null, o.twoStep !== undefined, o.twoStep !== undefined ? "phone" : null, o.twoStep !== undefined ? crypto.seal(o.twoStep || phone) : null],
    );
    const id = String(rows[0].id);
    const t = `open-${id}-${k}`;
    await pool.query(`INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '30 minutes')`, [sha(t), id]);
    if (o.old) await pool.query(`UPDATE accounts SET created_at = now() - interval '61 minutes' WHERE id = $1`, [id]);
    return { id, email, phone, cookie: `bastah-session=${t}` };
  }
  const isChecked = async (id: string) => (await import("./phoneCheck")).phoneChecked((await pool.query(`SELECT * FROM accounts WHERE id = $1`, [id])).rows[0]);
  const emails = (to: string) => mail.sent.filter((m) => m.to === to).map((m) => m.code);
  const messages = (to: string) => meta.got.filter((m) => m.to === to.slice(1)).map((m) => m.code);
  /* what the owner was told of the number: the bell's rows, and the emails */
  const bell = async (id: string) => (await pool.query(`SELECT kind, params FROM notifications WHERE account_id = $1 AND kind LIKE 'phone%' ORDER BY id`, [id])).rows.map((r) => [r.kind, r.params]);
  const notices = (to: string) => mail.notices.filter((m) => m.to === to);
  const hidden = (phone: string) => `+962 7• ••• •${phone.slice(-3)}`;
  const ask = (contact: string, more: Json = {}, ip?: string) => call(routes.request, { ip, body: { contact, lang: "en", ...more } });

  async function signUp() {
    const k = ++n;
    const email = `s${k}@example.test`;
    const phone = `+96278${String(k).padStart(7, "0")}`;
    const ip = place();
    const a = await call(routes.signup, { ip, body: { email, name: "Sara Test", phone, password: PASSWORD, lang: "en" } });
    const b = await call(routes.code, { ip, cookie: a.cookie, body: { code: emails(email).at(-1) } });
    const { rows } = await pool.query(`SELECT id FROM accounts WHERE email_hash = $1`, [crypto.emailKey(email)]);
    return { ip, email, phone, id: String(rows[0]?.id), made: b, cookie: b.cookie };
  }

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    crypto = await import("./crypto");
    hash = await (await import("./auth")).hashPassword(PASSWORD);
    const a = await import("@/app/api/account/route");
    Object.assign(routes, {
      signup: (await import("@/app/api/auth/signup/route")).POST,
      code: (await import("@/app/api/auth/signup/code/route")).POST,
      phone: (await import("@/app/api/account/phone/route")).POST,
      account: a.GET,
      save: a.PUT,
      request: (await import("@/app/api/auth/reset/request/route")).POST,
      verify: (await import("@/app/api/auth/reset/verify/route")).POST,
      set: (await import("@/app/api/auth/reset/set/route")).POST,
      login: (await import("@/app/api/auth/login/route")).POST,
      setup: (await import("@/app/api/auth/totp/setup/route")).POST,
      off: (await import("@/app/api/auth/totp/disable/route")).POST,
    });
    vi.stubGlobal("fetch", async (to: string | URL, init?: RequestInit) => {
      if (!String(to).startsWith("https://graph.facebook.com/")) throw new Error(`a real request in a test: ${new URL(String(to)).host}`);
      const b = JSON.parse(String(init?.body)) as { to: string; template: { language: { code: string }; components: { parameters: { text: string }[] }[] } };
      const codes = b.template.components.map((c) => c.parameters[0].text);
      expect(new Set(codes).size).toBe(1);
      if (meta.answer === "down") throw new TypeError("fetch failed");
      if (meta.answer !== 200) return Response.json({ error: { code: 131_000, message: `not sent to ${b.to}` } }, { status: meta.answer });
      meta.got.push({ url: String(to), to: b.to, code: codes[0], lang: b.template.language.code, auth: new Headers(init?.headers).get("authorization") ?? "" });
      return Response.json({ messages: [{ id: "x" }] });
    });
    for (const k of ["log", "info", "warn", "error"] as const) vi.spyOn(console, k).mockImplementation((...x: unknown[]) => void said.push(x.map(String).join(" ")));
  }, 60_000);
  beforeEach(async () => {
    meta.got = [];
    mail.sent = [];
    mail.notices = [];
    said.length = 0;
    meta.answer = 200;
    keys(true);
    await turn(true);
    await cap(100_000);
  });
  /* whatever happened: never a code, a whole number or the key in the log */
  afterEach(() => {
    const log = said.join("\n");
    for (const c of [...meta.got.map((m) => m.code), ...mail.sent.map((m) => m.code)]) if (c) expect(log).not.toContain(c);
    expect(log).not.toMatch(/\+?9627\d{8}|07\d{8}|test-token/);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await pool?.end();
  });

  describe.each([["no keys on the server", false, true], ["Diwan's switch off", true, false]])("off: %s", (_why, k, s) => {
    beforeEach(async () => {
      keys(k);
      await turn(s);
    });
    it("every answer is what it was, and nothing goes to Meta", async () => {
      const u = await signUp();
      expect(u.made.body).toEqual({ result: "ok", account: { email: u.email, name: "Sara Test", phone: u.phone }, totpOn: false });
      expect((await call(routes.phone, { cookie: u.cookie, body: { send: true } })).body).toEqual({ result: "unavailable" });
      expect(Object.keys((await call(routes.account, { cookie: u.cookie })).body)).toEqual(["result", "profile"]);
      expect(Object.keys((await call(routes.save, { method: "PUT", cookie: u.cookie, body: { name: "Sara Omar" } })).body)).toEqual(["result", "profile"]);
      const m = await merchant({ checked: true });
      expect((await ask(m.email)).body).toEqual({ result: "sent", long: false });
      expect((await ask(m.phone)).body).toEqual({ result: "sent", long: false, via: "email" });
      /* asked for by an old page, or by hand */
      expect((await ask(m.email, { by: "whatsapp" })).body).toEqual({ result: "sent", long: false });
      await settle();
      expect(emails(m.email)).toHaveLength(3);
      expect(meta.got).toEqual([]);
      /* a confirmed number changed: nothing is told, as before */
      const save = await call(routes.save, { method: "PUT", cookie: m.cookie, body: { phone: `+96277${String(++n).padStart(7, "0")}`, password: PASSWORD } });
      expect([save.body.result, await bell(m.id), notices(m.email)]).toEqual(["ok", [], []]);
    });
  });

  describe("checking a number", () => {
    it("at sign-up: the account is made first, then the code goes to its own number, and the right one marks it", async () => {
      const u = await signUp();
      expect(u.made.body).toMatchObject({ result: "ok", phoneCheck: true });
      expect(await isChecked(u.id)).toBe(false);
      /* a number named by the page is not read */
      const sent = await call(routes.phone, { ip: u.ip, cookie: u.cookie, body: { send: true, lang: "ar", phone: "+962790000001" } });
      expect(sent.body).toEqual({ result: "ok", to: `+962 7• ••• •${u.phone.slice(-3)}` });
      expect(meta.got).toEqual([{ url: "https://graph.facebook.com/v27.0/1234567/messages", to: u.phone.slice(1), code: expect.stringMatching(/^\d{6}$/), lang: "ar", auth: "Bearer test-token" }]);
      const right = messages(u.phone)[0];
      const wrong = right === "123456" ? "654321" : "123456";
      expect((await call(routes.phone, { ip: u.ip, cookie: u.cookie, body: { code: wrong } })).body).toEqual({ result: "wrong" });
      expect(await isChecked(u.id)).toBe(false);
      expect((await call(routes.phone, { ip: u.ip, cookie: u.cookie, body: { code: right } })).body).toEqual({ result: "ok", checked: true });
      expect(await isChecked(u.id)).toBe(true);
      expect((await call(routes.account, { cookie: u.cookie })).body.phoneChecked).toBe(true);
      /* asked again: nothing more is sent */
      expect((await call(routes.phone, { cookie: u.cookie, body: { send: true } })).body).toMatchObject({ result: "ok", checked: true });
      expect(meta.got).toHaveLength(1);
      expect((await pool.query(`SELECT 1 FROM merchant_log WHERE account_id = $1 AND action = 'phone.checked'`, [u.id])).rowCount).toBe(1);
    });
    it.each([["down", "down"], ["refusing", 400], ["past the day's cap", 200]] as const)("WhatsApp %s: said so, the account works and its number stays unchecked", async (why, answer) => {
      meta.answer = answer;
      if (why === "past the day's cap") await reachCap();
      const u = await signUp();
      expect((await call(routes.phone, { cookie: u.cookie, body: { send: true } })).body).toMatchObject({ result: "send-failed", to: expect.stringContaining("•") });
      expect(meta.got).toEqual([]);
      expect(await isChecked(u.id)).toBe(false);
      expect((await call(routes.account, { cookie: u.cookie })).body).toMatchObject({ result: "ok", phoneChecked: false });
    });
    it("an old code, and too many wrong ones", async () => {
      const m = await merchant();
      const ip = place();
      const type = async (code: string) => (await call(routes.phone, { ip, cookie: m.cookie, body: { code } })).body.result;
      expect(await type("123456")).toBe("expired");
      await call(routes.phone, { ip, cookie: m.cookie, body: { send: true } });
      await pool.query(`UPDATE email_codes SET expires_at = now() - interval '1 second', created_at = now() - interval '11 minutes' WHERE ref = $1`, [`pn:${m.id}`]);
      expect(await type(messages(m.phone)[0])).toBe("expired");
      await call(routes.phone, { ip, cookie: m.cookie, body: { send: true } });
      const right = messages(m.phone)[1];
      for (let i = 0; i < 4; i++) expect(await type(right === "123456" ? "654321" : "123456")).toBe("wrong");
      expect(await type(right === "123456" ? "654321" : "123456")).toBe("too-many");
      expect(await type(right)).toBe("too-many");
      expect(await isChecked(m.id)).toBe(false);
    });
    it("two at once: one message, and the same right code twice is right twice", async () => {
      const m = await merchant();
      const ip = place();
      const both = await Promise.all([1, 2].map(() => call(routes.phone, { ip, cookie: m.cookie, body: { send: true } })));
      expect(both.map((b) => b.body.result)).toEqual(["ok", "ok"]);
      expect(messages(m.phone)).toHaveLength(1);
      const typed = await Promise.all([1, 2].map(() => call(routes.phone, { ip, cookie: m.cookie, body: { code: messages(m.phone)[0] } })));
      expect(typed.map((b) => b.body.result)).toEqual(["ok", "ok"]);
      expect(await isChecked(m.id)).toBe(true);
    });
    it("needs a sign-in, and a code works only for the account it was sent for", async () => {
      expect((await call(routes.phone, { body: { send: true } })).status).toBe(401);
      const [a, b] = [await merchant(), await merchant()];
      await call(routes.phone, { cookie: a.cookie, body: { send: true } });
      expect((await call(routes.phone, { cookie: b.cookie, body: { code: messages(a.phone)[0] } })).body.result).toBe("expired");
      expect(await isChecked(b.id)).toBe(false);
    });
    it("a new number is unchecked, a code for the one before no longer counts, and the old number back is unchecked too", async () => {
      const m = await merchant();
      const other = `+96277${String(++n).padStart(7, "0")}`;
      const save = (phone: string) => call(routes.save, { method: "PUT", cookie: m.cookie, body: { phone, password: PASSWORD } });
      await call(routes.phone, { cookie: m.cookie, body: { send: true } });
      const old = messages(m.phone)[0];
      expect((await save(other)).body).toMatchObject({ result: "ok", phoneChecked: false });
      expect((await call(routes.phone, { cookie: m.cookie, body: { code: old } })).body.result).toBe("expired");
      expect(await isChecked(m.id)).toBe(false);
      await call(routes.phone, { cookie: m.cookie, body: { send: true } });
      expect((await call(routes.phone, { cookie: m.cookie, body: { code: messages(other)[0] } })).body.result).toBe("ok");
      /* the same number saved again keeps it */
      expect((await call(routes.save, { method: "PUT", cookie: m.cookie, body: { name: "Sara", phone: other } })).body.phoneChecked).toBe(true);
      expect((await save(m.phone)).body.phoneChecked).toBe(false);
      expect((await save(other)).body.phoneChecked).toBe(false);
    });
    it("in Settings the password comes first: without it, or with a wrong one, no code is sent; a new account's own step needs none", async () => {
      const m = await merchant({ old: true });
      const ip = place();
      const send = (body: Json = {}) => call(routes.phone, { ip, cookie: m.cookie, body: { send: true, lang: "en", ...body } });
      for (const [body, result] of [[{}, "password-needed"], [{ password: "" }, "password-needed"], [{ password: 5 }, "password-needed"], [{ signup: true, created: "now" }, "password-needed"], [{ password: "not the password" }, "wrong-password"]] as [Json, string][])
        expect(await send(body)).toMatchObject({ status: 403, body: { result } });
      expect(meta.got).toEqual([]);
      /* ...so no code could be right either */
      expect((await call(routes.phone, { ip, cookie: m.cookie, body: { code: "123456" } })).body.result).toBe("expired");
      expect((await send({ password: PASSWORD })).body).toEqual({ result: "ok", to: hidden(m.phone) });
      expect((await call(routes.phone, { ip, cookie: m.cookie, body: { code: messages(m.phone)[0] } })).body.result).toBe("ok");
      /* just made: not asked, yet one that is typed must be right */
      const u = await signUp();
      expect((await call(routes.phone, { cookie: u.cookie, body: { send: true, password: "not the password" } })).body.result).toBe("wrong-password");
      expect((await call(routes.phone, { cookie: u.cookie, body: { send: true } })).body.result).toBe("ok");
    });
    it("wrong passwords here count with the account's other password checks, from any address", async () => {
      const m = await merchant({ old: true });
      const send = (password: string) => call(routes.phone, { cookie: m.cookie, body: { send: true, password } });
      const { POST: change } = await import("@/app/api/account/password/route");
      for (let i = 0; i < 5; i++) expect((await send("not the password")).body.result).toBe("wrong-password");
      for (let i = 0; i < 5; i++) expect((await call(change, { cookie: m.cookie, body: { current: "not the password", next: "a brand new one" } })).body.result).toBe("wrong");
      expect(await send(PASSWORD)).toEqual({ status: 429, body: { result: "slow-down" }, cookie: "" });
      expect(meta.got).toEqual([]);
    });
    it("the owner is told once that a number was confirmed, and that a confirmed one was changed, never with the whole number", async () => {
      const m = await merchant();
      const ip = place();
      await call(routes.phone, { ip, cookie: m.cookie, body: { send: true } });
      await Promise.all([1, 2].map(() => call(routes.phone, { ip, cookie: m.cookie, body: { code: messages(m.phone)[0] } })));
      expect(await bell(m.id)).toEqual([["phoneConfirmed", { to: hidden(m.phone) }]]);
      await settle();
      expect(notices(m.email)).toEqual([expect.objectContaining({ text: expect.stringContaining(hidden(m.phone)) })]);
      const other = `+96277${String(++n).padStart(7, "0")}`;
      const save = (body: Json) => call(routes.save, { method: "PUT", cookie: m.cookie, body: { password: PASSWORD, ...body } });
      /* the same number saved again is no change */
      await save({ name: "Sara", phone: m.phone });
      await save({ phone: other });
      expect((await bell(m.id)).slice(1)).toEqual([["phoneChanged", { from: hidden(m.phone), to: hidden(other) }]]);
      /* one that was never confirmed: nothing more to tell */
      await save({ phone: m.phone });
      await settle();
      expect([(await bell(m.id)).length, notices(m.email).length]).toEqual([2, 2]);
      for (const x of notices(m.email)) for (const p of [m.phone, other]) expect(`${x.subject} ${x.text}`).not.toContain(p.slice(4));
    });
    it("a new number already confirmed for the account's 2-step codes: told too", async () => {
      const two = `+96277${String(++n).padStart(7, "0")}`;
      const m = await merchant({ twoStep: two });
      await call(routes.save, { method: "PUT", cookie: m.cookie, body: { phone: two, password: PASSWORD } });
      expect(await bell(m.id)).toEqual([["phoneConfirmed", { to: hidden(two) }]]);
    });
    it("a notice that can't be written never turns a confirmed or saved number into an error", async () => {
      const m = await merchant({ checked: true });
      await pool.query(`ALTER TABLE notifications ADD CONSTRAINT no_phone CHECK (kind NOT LIKE 'phone%') NOT VALID`);
      try {
        expect((await call(routes.save, { method: "PUT", cookie: m.cookie, body: { phone: `+96277${String(++n).padStart(7, "0")}`, password: PASSWORD } })).body).toMatchObject({ result: "ok", phoneChecked: false });
      } finally {
        await pool.query(`ALTER TABLE notifications DROP CONSTRAINT no_phone`);
      }
    });
    it("Diwan's setting that can't be read: a saved profile is still answered as saved", async () => {
      const m = await merchant();
      const settings = await import("./settings");
      const broken = vi.spyOn(settings, "readSetting").mockRejectedValue(new Error("the connection was lost"));
      try {
        expect((await call(routes.save, { method: "PUT", cookie: m.cookie, body: { name: "Sara Omar" } })).body).toMatchObject({ result: "ok", profile: { name: "Sara Omar" } });
        const other = `+96277${String(++n).padStart(7, "0")}`;
        expect((await call(routes.save, { method: "PUT", cookie: m.cookie, body: { phone: other, password: PASSWORD } })).body).toMatchObject({ result: "ok", profile: { phone: other } });
        expect((await call(routes.account, { cookie: m.cookie })).body).toMatchObject({ result: "ok", profile: { name: "Sara Omar" } });
      } finally {
        broken.mockRestore();
      }
    });
    it("2-step sign-in turned off, by the merchant or by Diwan: a number confirmed for it stays confirmed, another one doesn't become so", async () => {
      const staff = String((await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`st${++n}@example.test`, hash])).rows[0].id);
      const res = NextResponse.json({});
      await (await import("./staff")).startStaffSession(res, req("/", {}), staff, hash, true);
      const cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
      const { POST } = await import("@/app/api/diwan/shops/[id]/totp/route");
      const byDiwan = (m: Shop) => call((r) => (POST as (r: NextRequest, c: object) => Promise<Response>)(r, { params: Promise.resolve({ id: m.id }) }), { cookie, body: { reason: "lost the phone", myPassword: PASSWORD } });
      const byHim = async (m: Shop, two: string) => {
        const ip = place();
        await call(routes.off, { ip, cookie: m.cookie, body: { send: true } });
        return call(routes.off, { ip, cookie: m.cookie, body: { code: messages(two).at(-1), password: PASSWORD } });
      };
      for (const own of [true, false])
        for (const diwan of [false, true]) {
          const two = own ? "" : `+96277${String(++n).padStart(7, "0")}`;
          const m = await merchant({ twoStep: two });
          await pool.query(`INSERT INTO shops (account_id, name, slug) VALUES ($1, 'T', $2)`, [m.id, `wa-${m.id}`]);
          expect((await (diwan ? byDiwan(m) : byHim(m, two || m.phone))).body.result).toBe("ok");
          expect((await pool.query(`SELECT totp_on FROM accounts WHERE id = $1`, [m.id])).rows[0].totp_on).toBe(false);
          expect(await isChecked(m.id)).toBe(own);
        }
    });
    it("confirmed for 2-step sign-in: counts only when it is the account's own number", async () => {
      expect(await isChecked((await merchant({ twoStep: "" })).id)).toBe(true);
      expect(await isChecked((await merchant({ twoStep: "+962770000009" })).id)).toBe(false);
      /* turned on now, with the account's own number, then with another */
      for (const own of [true, false]) {
        const m = await merchant();
        const phone = own ? m.phone : `+96277${String(++n).padStart(7, "0")}`;
        const ip = place();
        await call(routes.setup, { ip, cookie: m.cookie, body: { method: "phone", phone, send: true } });
        expect((await call(routes.setup, { ip, cookie: m.cookie, body: { method: "phone", phone, code: messages(phone)[0], password: PASSWORD } })).body.result).toBe("ok");
        expect(await isChecked(m.id)).toBe(own);
      }
    });
  });

  describe("a forgotten password", () => {
    it("the code goes to a checked number only; an unchecked one gets nothing, and its email does", async () => {
      const [yes, no] = [await merchant({ checked: true }), await merchant()];
      for (const m of [yes, no]) for (const c of [m.email, m.phone]) await ask(c, { by: "whatsapp" });
      await settle();
      expect([messages(yes.phone).length, emails(yes.email).length]).toEqual([2, 0]);
      expect([messages(no.phone).length, emails(no.email).length]).toEqual([0, 2]);
      expect(meta.got.every((m) => m.to === yes.phone.slice(1))).toBe(true);
      /* asked for by email: by email, checked or not */
      await ask(yes.phone, { by: "email" });
      await settle();
      expect([messages(yes.phone).length, emails(yes.email).length]).toEqual([2, 1]);
    });
    it("nobody can tell which: the same answers, after the same wait, whatever WhatsApp does", async () => {
      const [yes, no, k] = [await merchant({ checked: true }), await merchant(), ++n];
      for (const answer of [200, "down"] as const) {
        meta.answer = answer;
        const all: { body: Json; status: number; ms: number; tried: unknown }[] = [];
        for (const c of [yes.email, no.email, `nobody${k}@example.test`, yes.phone, no.phone, `+96277${String(k).padStart(7, "0")}`]) {
          const ip = place();
          const from = performance.now();
          const r = await ask(c, { by: "whatsapp" }, ip);
          const ms = performance.now() - from;
          all.push({ body: r.body, status: r.status, ms, tried: (await call(routes.verify, { ip, body: { contact: c, code: "000000" } })).body });
        }
        for (const r of all) {
          expect([r.status, r.body, r.tried]).toEqual([200, { result: "sent", long: false, via: "whatsapp" }, { result: "wrong" }]);
          expect(r.ms).toBeGreaterThanOrEqual(445);
          expect(r.ms).toBeLessThan(900);
        }
      }
    }, 20_000);
    it.each([["down", "down"], ["refusing", 500], ["past the day's cap", 200]] as const)("WhatsApp %s: the same code goes by email", async (why, answer) => {
      meta.answer = answer;
      if (why === "past the day's cap") await reachCap();
      const m = await merchant({ checked: true });
      const ip = place();
      expect((await ask(m.phone, { by: "whatsapp" }, ip)).body.via).toBe("whatsapp");
      await settle();
      expect([meta.got.length, emails(m.email).length]).toEqual([0, 1]);
      expect((await call(routes.verify, { ip, body: { contact: m.phone, code: emails(m.email)[0] } })).body.result).toBe("ok");
    });
    it("past the 6-digit codes, the long one goes by email only, for everyone alike", async () => {
      const [yes, no] = [await merchant({ checked: true }), await merchant()];
      for (const m of [yes, no]) {
        const ip = place();
        for (let i = 0; i < 3; i++) await ask(m.email, { by: "whatsapp" }, ip);
        expect((await ask(m.email, { by: "whatsapp" }, ip)).body).toEqual({ result: "sent", long: true, via: "email" });
      }
      await settle();
      expect(messages(yes.phone)).toHaveLength(3);
      expect(emails(yes.email)).toEqual([expect.stringMatching(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)]);
      expect(emails(no.email)).toHaveLength(4);
    }, 20_000);
    it("the code works, an old one doesn't, and 2-step sign-in is still asked for", async () => {
      const m = await merchant({ twoStep: "" });
      const ip = place();
      await ask(m.email, { by: "whatsapp" }, ip);
      await settle();
      await pool.query(`UPDATE password_resets SET expires_at = now() - interval '1 second', created_at = now() - interval '11 minutes' WHERE account_id = $1`, [m.id]);
      expect((await call(routes.verify, { ip, body: { contact: m.email, code: messages(m.phone)[0] } })).body.result).toBe("expired");
      await ask(m.email, { by: "whatsapp" }, ip);
      await settle();
      const v = await call(routes.verify, { ip, body: { contact: m.email, code: messages(m.phone)[1] } });
      expect(v.body.result).toBe("ok");
      const set = await call(routes.set, { ip, body: { token: v.body.token, password: "a brand new one" } });
      expect([set.body.result, set.cookie]).toEqual(["ok", ""]);
      const inn = await call(routes.login, { ip, body: { id: m.email, password: "a brand new one", lang: "en" } });
      expect(inn.body).toMatchObject({ result: "code" });
      expect(inn.body.account).toBeUndefined();
    });
    it("a number changed after the code was asked for: the code is over", async () => {
      const m = await merchant({ checked: true });
      const ip = place();
      await ask(m.email, { by: "whatsapp" }, ip);
      await settle();
      await call(routes.save, { method: "PUT", cookie: m.cookie, body: { phone: `+96277${String(++n).padStart(7, "0")}`, password: PASSWORD } });
      expect((await call(routes.verify, { ip, body: { contact: m.email, code: messages(m.phone)[0] } })).body.result).toBe("expired");
      await ask(m.email, { by: "whatsapp" }, ip);
      await settle();
      expect([messages(m.phone).length, emails(m.email).length]).toEqual([1, 1]);
    });
    it("two at once: two codes, either works, once", async () => {
      const m = await merchant({ checked: true });
      const ip = place();
      await Promise.all([1, 2].map(() => ask(m.email, { by: "whatsapp" }, ip)));
      await settle();
      const [a, b] = messages(m.phone);
      const r = await Promise.all([a, b].map((code) => call(routes.verify, { ip, body: { contact: m.email, code } })));
      expect(r.map((x) => x.body.result).sort()).toEqual(["expired", "ok"]);
    });
  });
});
