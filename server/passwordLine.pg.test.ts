/* A rush of sign-ins through the real routes, with a few passwords checked at once (server/passwordLine.ts): everyone is
   answered as without the line, and nobody is locked out by it. On a real Postgres; no email is sent.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_line_test npx vitest run server/passwordLine.pg.test.ts */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ now: 0, most: 0, total: 0 }));
vi.mock("node:crypto", async (real) => {
  const c = await real<typeof import("node:crypto")>();
  const scrypt = (...a: unknown[]) => {
    const done = a.pop() as (...r: unknown[]) => void;
    seen.total++;
    seen.most = Math.max(seen.most, ++seen.now);
    (c.scrypt as (...x: unknown[]) => void)(...a, (...r: unknown[]) => (seen.now--, done(...r)));
  };
  return { ...c, default: { ...c, scrypt }, scrypt };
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
const PASS = "the right password";

describe.skipIf(!ok)("a rush of sign-ins", () => {
  let pool: import("pg").Pool;
  let auth: typeof import("./auth");
  let crypto: typeof import("./crypto");
  let atOnce = 0;
  let route: { login: (r: NextRequest) => Promise<Response>; diwan: (r: NextRequest) => Promise<Response> };
  let n = Date.now() % 10_000_000;
  let net = 0;
  const place = () => `203.0.${Math.floor(++net / 250)}.${net % 250}`;
  const req = (ip: string, body: unknown) =>
    new NextRequest(`http://${HOST}/x`, {
      method: "POST",
      headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", "cf-connecting-ip": ip },
      body: JSON.stringify(body),
    });
  const signIn = async (ip: string, id: string, password: string) => (await route.login(req(ip, { id, password }))).status;
  async function merchant() {
    const email = `l${++n}@example.test`;
    const { rows } = await pool.query(
      `INSERT INTO accounts (name, email, email_hash, phone, phone_hash, password_hash) VALUES ('T', $1, $2, $3, $4, $5) RETURNING id`,
      [email, crypto.emailKey(email), `+9627${n}`, `l${n}`, await auth.hashPassword(PASS)],
    );
    await pool.query(`INSERT INTO shops (account_id) VALUES ($1) ON CONFLICT DO NOTHING`, [rows[0].id]);
    return email;
  }
  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [auth, crypto] = await Promise.all([import("./auth"), import("./crypto")]);
    atOnce = (await import("./passwordLine")).passwordsAtOnce((await import("node:os")).availableParallelism(), Number(process.env.UV_THREADPOOL_SIZE) || 4);
    route = {
      login: (await import("@/app/api/auth/login/route")).POST as never,
      diwan: (await import("@/app/api/diwan/auth/login/route")).POST as never,
    };
    /* the made-up passwords for accounts nobody has are hashed once, at the first such sign-in */
    await signIn(place(), "nobody@example.test", "x");
    await route.diwan(req(place(), { email: "nobody@example.test", password: "x" }));
  }, 90_000);
  beforeEach(() => void Object.assign(seen, { now: 0, most: 0, total: 0 }));
  afterAll(async () => void (await pool?.end()));

  it("merchants, strangers and Diwan at once: all answered, few checked at a time", async () => {
    const real = await Promise.all(Array.from({ length: 12 }, merchant));
    Object.assign(seen, { most: 0, total: 0 });
    const [right, wrong, unknown, staff] = await Promise.all([
      Promise.all(real.map((id) => signIn(place(), id, PASS))),
      Promise.all(real.map((id) => signIn(place(), id, "not the password"))),
      Promise.all(real.map((_, i) => signIn(place(), `nobody${i}@example.test`, PASS))),
      Promise.all(real.map(async (_, i) => (await route.diwan(req(place(), { email: `nobody${i}@example.test`, password: PASS }))).status)),
    ]);
    expect(right).toEqual(real.map(() => 200));
    expect([...wrong, ...unknown, ...staff].every((s) => s === 401)).toBe(true);
    expect(seen.most).toBe(atOnce);
    /* one check each, for an account that exists or not: the same work in the same line, so the wait tells nothing */
    expect(seen.total).toBe(4 * real.length);
  }, 60_000);

  it("one address that floods puts at most its twenty wrong tries in the line; someone else signs in behind them", async () => {
    const me = await merchant();
    const flooder = place();
    seen.total = 0;
    const flood = Promise.all(Array.from({ length: 80 }, (_, i) => signIn(flooder, `flood${i}@example.test`, "x")));
    const mine = await signIn(place(), me, PASS);
    const got = await flood;
    expect(mine).toBe(200);
    expect(got.filter((s) => s === 401)).toHaveLength(auth.SIGN_IN.login.address);
    expect(got.filter((s) => s === 429)).toHaveLength(80 - auth.SIGN_IN.login.address);
    expect(seen.total).toBe(auth.SIGN_IN.login.address + 1);
  }, 60_000);

  it("right passwords still in the line are not left counted as wrong", async () => {
    const me = await merchant();
    const here = place();
    /* fifteen in all: left counted, ten would have closed the account at this address */
    for (let round = 0; round < 3; round++) expect(await Promise.all(Array.from({ length: 5 }, () => signIn(here, me, PASS)))).toEqual(Array(5).fill(200));
    expect(await signIn(here, me, PASS)).toBe(200);
  }, 60_000);
});
