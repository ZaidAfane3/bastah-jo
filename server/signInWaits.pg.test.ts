/* Sign-ins that wait for a 2-step code, and sign-ins held after wrong passwords: what ends them. On a real Postgres; no
   email is sent.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_signin_test npx vitest run server/signInWaits.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] as { to: string; code?: string }[], ip: "" }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers({ "cf-connecting-ip": mail.ip }) }));
vi.mock("./email", async (real) => ({
  ...(await real<object>()),
  emailOn: () => true,
  sendEmail: async (e: { to: string; code?: string }) => void mail.sent.push(e),
  sendEmailSoon: () => undefined,
  sendEmailBatch: async () => 200,
}));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
type Route = (r: NextRequest, c?: unknown) => Promise<Response>;

describe.skipIf(!ok)("sign-ins that wait or are held", () => {
  let pool: import("pg").Pool;
  let auth: typeof import("./auth");
  let crypto: typeof import("./crypto");
  const route: Record<string, Route> = {};
  let n = Date.now() % 10_000_000;
  let net = 0;
  const place = () => `198.51.${Math.floor(++net / 250)}.${net % 250}`;
  const req = (ip: string, body?: unknown, cookie = "") => {
    mail.ip = ip;
    return new NextRequest(`http://${HOST}/x`, {
      method: body === undefined ? "GET" : "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "cf-connecting-ip": ip },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  const cookieOf = (r: Response) => (r as NextResponse).cookies.getAll().filter((c) => c.value).map((c) => `${c.name}=${c.value}`).join("; ");
  const PASS = "the right password";
  /* the newest code emailed to this address */
  const codeTo = (to: string) => mail.sent.filter((x) => x.to === to).at(-1)?.code ?? "";
  async function merchant(twoStep = false) {
    const email = `a${++n}@example.test`;
    const { rows } = await pool.query(
      `INSERT INTO accounts (name, email, email_hash, phone, phone_hash, password_hash, totp_on) VALUES ('T', $1, $2, $3, $4, $5, $6) RETURNING id`,
      [email, crypto.emailKey(email), `+9627${n}`, `q${n}`, await auth.hashPassword(PASS), twoStep],
    );
    await pool.query(`INSERT INTO shops (account_id) VALUES ($1) ON CONFLICT DO NOTHING`, [rows[0].id]);
    return { id: String(rows[0].id), email };
  }
  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [auth, crypto] = await Promise.all([import("./auth"), import("./crypto")]);
    route.login = (await import("@/app/api/auth/login/route")).POST as Route;
    route.totp = (await import("@/app/api/auth/totp/route")).POST as Route;
    route.account = (await import("@/app/api/account/route")).PUT as Route;
    route.accountEmail = (await import("@/app/api/account/email/route")).POST as Route;
    route.resetRequest = (await import("@/app/api/auth/reset/request/route")).POST as Route;
    route.resetVerify = (await import("@/app/api/auth/reset/verify/route")).POST as Route;
    route.resetSet = (await import("@/app/api/auth/reset/set/route")).POST as Route;
  }, 90_000);
  afterAll(async () => void (await pool?.end()));

  it("a sign-in waiting for a code sent to the old email ends when the account moves to a new one", async () => {
    const m = await merchant(true);
    const own = NextResponse.json({});
    await auth.startSession(own, req(place()), m.id);
    const owner = cookieOf(own);
    /* someone with the password and the old mailbox starts signing in */
    const thief = place();
    const wait = await route.login(req(thief, { id: m.email, password: PASS, lang: "en" }));
    const waiting = cookieOf(wait);
    const oldCode = codeTo(m.email);
    /* the owner sees that email and moves to a new one (approved with the code to the old one, then the new one's) */
    const home = place();
    const to = `new${++n}@example.test`;
    const r1 = await route.account(new NextRequest(`http://${HOST}/x`, { method: "PUT", headers: req(home, {}, owner).headers, body: JSON.stringify({ email: to, password: PASS, lang: "en" }) }));
    expect((await r1.json()).emailChange?.step).toBeTruthy();
    const approve = codeTo(m.email);
    expect((await (await route.accountEmail(req(home, { oldCode: approve, email: to, lang: "en" }, owner))).json()).step).toBe("new");
    const j3 = await (await route.accountEmail(req(home, { code: codeTo(to), lang: "en" }, owner))).json();
    expect(j3).toEqual({ result: "ok", email: to });
    const now = await route.totp(req(thief, { code: oldCode }, waiting));
    expect(now.status).not.toBe(200);
  }, 60_000);

  it("and when 2-step is turned off and on again", async () => {
    const m = await merchant(true);
    /* the owner is signed in already: a full sign-in after the thief's would end his waiting one */
    const own = NextResponse.json({});
    await auth.startSession(own, req(place()), m.id);
    const thief = place();
    const waiting = cookieOf(await route.login(req(thief, { id: m.email, password: PASS, lang: "en" })));
    const old = codeTo(m.email);
    const { recoveryHash } = await import("./recovery");
    await pool.query(`UPDATE accounts SET totp_recovery = ARRAY[$2] WHERE id = $1`, [m.id, recoveryHash(m.id, "ABCDEFGH")]);
    expect(await (((await import("@/app/api/auth/totp/disable/route")).POST as Route)(req(place(), { password: PASS, code: "ABCD-EFGH" }, cookieOf(own)))).then((r) => r.json())).toEqual({ result: "ok", on: false });
    expect(await (((await import("@/app/api/auth/totp/setup/route")).POST as Route)(req(place(), { password: PASS, method: "email" }, cookieOf(own)))).then((r) => r.json())).toMatchObject({ result: "ok", on: true });
    const now = await route.totp(req(thief, { code: old }, waiting));
    expect(now.status).not.toBe(200);
  }, 60_000);

  it("a password reset lifts the hold wrong passwords from many addresses put on the sign-in", async () => {
    const m = await merchant();
    /* five /64s of one home connection: a provider usually gives a home a /56, which is 256 of them */
    const five = [0, 1, 2, 3, 4].map((i) => `2001:db8:77:1${n % 10}0${i}::5`);
    const real = globalThis.setTimeout;
    /* only the slowing waits are shortened: they hold the guesser's own requests, not the owner's */
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: unknown[]) => real(f, (ms ?? 0) >= 500 && (ms ?? 0) <= 8000 ? 1 : ms, ...(a as []))) as never);
    for (const ip of five) for (let i = 0; i < 10; i++) await route.login(req(ip, { id: m.email, password: `guess ${i}` }));
    const me = place();
    expect(await (await route.login(req(me, { id: m.email, password: PASS }))).json()).toMatchObject({ result: "slow-down" });
    await route.resetRequest(req(me, { contact: m.email, lang: "en" }));
    await new Promise((r) => real(r, 300));
    const code = codeTo(m.email);
    const { token } = await (await route.resetVerify(req(me, { contact: m.email, code }))).json();
    expect(await (await route.resetSet(req(me, { token, password: "a brand new password" }))).json()).toMatchObject({ result: "ok" });
    const after = await route.login(req(me, { id: m.email, password: "a brand new password" }));
    vi.restoreAllMocks();
    const said = await after.json();
    expect(said.result).toBe("ok");
  }, 60_000);

  it("a staff member given a new temporary password by an owner can use it at once", async () => {
    const mk = async (pass: string) => {
      const email = `st${++n}@example.test`;
      return { email, id: String((await pool.query(`INSERT INTO staff (email, email_hash, name, role, password_hash) VALUES ($1, $2, 'S', 'owner', $3) RETURNING id`, [email, crypto.emailKey(email), await auth.hashPassword(pass)])).rows[0].id) };
    };
    const boss = await mk("the boss password 9");
    const member = await mk("his forgotten one 9");
    const login = (await import("@/app/api/diwan/auth/login/route")).POST as Route;
    const patch = (await import("@/app/api/diwan/staff/[id]/route")).PATCH as unknown as Route;
    const desk = place();
    for (let i = 0; i < 5; i++) await login(req(desk, { email: member.email, password: `not it ${i}` }));
    const res = NextResponse.json({});
    const hash = (await pool.query(`SELECT password_hash FROM staff WHERE id = $1`, [boss.id])).rows[0].password_hash;
    await (await import("./staff")).startStaffSession(res, req(place()), boss.id, hash, true);
    const r = await patch(new NextRequest(`http://${HOST}/x`, { method: "PATCH", headers: req(place(), {}, cookieOf(res)).headers, body: JSON.stringify({ action: "password", password: "Temporary-pass-4471", myPassword: "the boss password 9" }) }), { params: Promise.resolve({ id: member.id }) });
    expect(await r.json()).toMatchObject({ result: "ok" });
    const now = await login(req(desk, { email: member.email, password: "Temporary-pass-4471" }));
    const said = await now.json();
    expect(said.result).toBe("ok");
  }, 60_000);
});
