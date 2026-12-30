/* Wrong passwords at the sign-ins, who they hold back, and Diwan > Blocked sign-ins (server/signinBlocks.ts). On a real
   Postgres; no email is sent.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_blocks_test npx vitest run server/signinBlocks.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

describe.skipIf(!ok)("blocked sign-ins", () => {
  let pool: import("pg").Pool;
  let auth: typeof import("./auth");
  let crypto: typeof import("./crypto");
  let login: Route, totp: Route, staffLogin: Route, list: Route, lift: Route;
  let n = Date.now() % 10_000_000;
  let net = 0;
  let boss = "";
  let bossId = "";
  const place = () => `203.0.${Math.floor(++net / 250)}.${(net % 250) + 1}`;
  const req = (ip: string, body?: unknown, cookie = "") => {
    mail.ip = ip;
    return new NextRequest(`http://${HOST}/x`, {
      method: body === undefined ? "GET" : "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "cf-connecting-ip": ip },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  const cookiesOf = (r: Response) => (r as NextResponse).cookies.getAll().filter((c) => c.value);
  const browser = (r: Response) => cookiesOf(r).filter((c) => c.name === "bastah-browser" || c.name === "bastah-diwan-device").map((c) => `${c.name}=${c.value}`).join("; ");
  const PASS = "the right password";
  async function merchant(twoStep = false) {
    const email = `b${++n}@example.test`;
    const { rows } = await pool.query(
      `INSERT INTO accounts (name, email, email_hash, phone, phone_hash, password_hash, totp_on) VALUES ('Owner', $1, $2, $3, $4, $5, $6) RETURNING id`,
      [email, crypto.emailKey(email), `+9627${n}`, `b${n}`, await auth.hashPassword(PASS), twoStep],
    );
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, $2) ON CONFLICT (account_id) DO UPDATE SET name = EXCLUDED.name`, [rows[0].id, `Shop ${n}`]);
    return { id: String(rows[0].id), email, shop: `Shop ${n}` };
  }
  async function member() {
    const email = `s${++n}@example.test`;
    const { rows } = await pool.query(`INSERT INTO staff (email, email_hash, name, role, password_hash) VALUES ($1, $2, $3, 'owner', $4) RETURNING id, password_hash`, [email, crypto.emailKey(email), `Member ${n}`, await auth.hashPassword(PASS)]);
    return { id: String(rows[0].id), email, hash: rows[0].password_hash as string };
  }
  const try_ = async (ip: string, id: string, password: string, cookie = "") => {
    const r = await login(req(ip, { id, password }, cookie));
    return { result: (await r.json()).result as string, r };
  };
  const wrong = async (ip: string, id: string, times: number, cookie = "") => {
    let last = "";
    for (let i = 0; i < times; i++) last = (await try_(ip, id, `guess ${i}`, cookie)).result;
    return last;
  };
  const shown = async () => (await list(req("192.0.2.1", undefined, boss))).json();
  const liftIt = async (body: unknown) => (await lift(req("192.0.2.1", body, boss))).json();
  const lines = async () => (await pool.query(`SELECT target_type, target_id, staff_id FROM audit_log WHERE action = 'signin.lift' ORDER BY id`)).rows;

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [auth, crypto] = await Promise.all([import("./auth"), import("./crypto")]);
    login = (await import("@/app/api/auth/login/route")).POST as Route;
    totp = (await import("@/app/api/auth/totp/route")).POST as Route;
    staffLogin = (await import("@/app/api/diwan/auth/login/route")).POST as Route;
    const signins = await import("@/app/api/diwan/signins/route");
    list = signins.GET as Route;
    lift = signins.POST as Route;
    const b = await member();
    bossId = b.id;
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("192.0.2.1"), b.id, b.hash, true);
    boss = cookiesOf(res).map((c) => `${c.name}=${c.value}`).join("; ");
  }, 90_000);
  afterAll(async () => void (await pool?.end()));
  /* only the slowing waits are shortened: they hold the guesser's own requests */
  beforeEach(() => {
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: unknown[]) => real(f, (ms ?? 0) >= 500 && (ms ?? 0) <= 8000 ? 1 : ms, ...(a as []))) as never);
    return () => vi.restoreAllMocks();
  });

  it("many right sign-ins from one address use up none of its tries; wrong ones do", async () => {
    const ip = place();
    const m = await merchant();
    for (let i = 0; i < 25; i++) expect((await try_(ip, m.email, PASS)).result).toBe("ok");
    const others = [await merchant(), await merchant()];
    for (const o of others) await wrong(ip, o.email, 10);
    expect((await try_(ip, m.email, PASS)).result).toBe("slow-down");
    expect((await try_(place(), m.email, PASS)).result).toBe("ok");
  }, 60_000);

  it("tries sent at the same moment can't pass the address's limit", async () => {
    const ip = place();
    const many = await Promise.all(Array.from({ length: 24 }, () => merchant()));
    const said = await Promise.all(many.map((m) => try_(ip, m.email, "not it").then((x) => x.result)));
    expect(said.filter((x) => x === "slow-down").length).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it("on a browser he signed in on before, wrong passwords typed by others behind his address don't hold him", async () => {
    const ip = place();
    const m = await merchant();
    const first = await try_(ip, m.email, PASS);
    const his = browser(first.r);
    expect(his).toMatch(/^bastah-browser=/);
    const c = cookiesOf(first.r).find((x) => x.name === "bastah-browser")!;
    expect(c).toMatchObject({ httpOnly: true, path: "/api/auth" });
    /* his account's own limit at this address, then the address's own */
    expect(await wrong(ip, m.email, 11)).toBe("slow-down");
    await wrong(ip, (await merchant()).email, 10);
    expect((await try_(ip, m.email, PASS)).result).toBe("slow-down");
    expect((await try_(ip, m.email, PASS, his)).result).toBe("ok");
    /* and while the account is held from every new place, from an address he never used */
    for (let i = 0; i < 5; i++) await wrong(place(), m.email, 10);
    const away = place();
    expect((await try_(away, m.email, PASS)).result).toBe("slow-down");
    expect((await try_(away, m.email, PASS, his)).result).toBe("ok");
  }, 60_000);

  it("a known browser has a limit of its own, and opens nothing for another account", async () => {
    const m = await merchant();
    const other = await merchant();
    const his = browser((await try_(place(), m.email, PASS)).r);
    const ip = place();
    expect(await wrong(ip, m.email, 11, his)).toBe("slow-down");
    expect((await try_(place(), m.email, PASS, his)).result).toBe("slow-down");
    /* the address out of tries: his token is nothing for the other account, nor for one that doesn't exist */
    const busy = place();
    await wrong(busy, (await merchant()).email, 10);
    await wrong(busy, (await merchant()).email, 10);
    expect((await try_(busy, other.email, PASS, his)).result).toBe("slow-down");
    expect((await try_(busy, "nobody@example.test", PASS, his)).result).toBe("slow-down");
    expect((await try_(busy, other.email, PASS, "bastah-browser=" + "A".repeat(43))).result).toBe("slow-down");
  }, 60_000);

  it("with 2-step on, the browser is remembered only after the code", async () => {
    const m = await merchant(true);
    const ip = place();
    const r = await login(req(ip, { id: m.email, password: PASS, lang: "en" }));
    expect(browser(r)).toBe("");
    const code = mail.sent.filter((x) => x.to === m.email).at(-1)?.code;
    const done = await totp(req(ip, { code }, cookiesOf(r).map((c) => `${c.name}=${c.value}`).join("; ")));
    expect(done.status).toBe(200);
    expect(browser(done)).toMatch(/^bastah-browser=/);
  }, 60_000);

  it("Diwan lists a blocked merchant and lifts it, with a line in the log", async () => {
    const m = await merchant();
    const ip = place();
    await wrong(ip, m.email, 10);
    expect((await try_(ip, m.email, PASS)).result).toBe("slow-down");
    const d = await shown();
    const row = d.accounts.find((x: { type: string; id: string }) => x.type === "shop" && x.id === m.id);
    expect(row).toMatchObject({ name: m.shop, owner: "Owner", places: 1, held: false });
    /* never the address or the email */
    expect(JSON.stringify(d)).not.toContain(ip);
    expect(JSON.stringify(d)).not.toContain(m.email);
    const before = (await lines()).length;
    expect(await liftIt({ type: "shop", id: m.id })).toEqual({ result: "ok" });
    expect((await lines()).slice(before)).toEqual([{ target_type: "shop", target_id: m.id, staff_id: bossId }]);
    expect((await try_(ip, m.email, "still wrong")).result).toBe("wrong");
    expect((await try_(ip, m.email, PASS)).result).toBe("ok");
    expect(await liftIt({ type: "shop", id: m.id })).toEqual({ result: "gone" });
    expect((await lines()).length).toBe(before + 1);
  }, 60_000);

  it("lifts a hold from everywhere, and an address on its own", async () => {
    const m = await merchant();
    for (let i = 0; i < 5; i++) await wrong(place(), m.email, 10);
    expect((await shown()).accounts.find((x: { id: string }) => x.id === m.id)).toMatchObject({ held: true, places: 5 });
    expect(await liftIt({ type: "shop", id: m.id })).toEqual({ result: "ok" });
    expect((await try_(place(), m.email, PASS)).result).toBe("ok");

    const ip = place();
    await wrong(ip, (await merchant()).email, 10);
    await wrong(ip, (await merchant()).email, 10);
    const { addresses } = await shown();
    const part = `${ip.split(".").slice(0, 2).join(".")}.…`;
    const mine = addresses.filter((a: { shown: string; diwan: boolean }) => a.shown === part && !a.diwan);
    expect(mine.length).toBeGreaterThan(0);
    for (const a of mine) expect(await liftIt({ type: "address", id: a.id })).toEqual({ result: "ok" });
    expect((await try_(ip, m.email, PASS)).result).toBe("ok");
  }, 60_000);

  it("lists staff by name, and an email nobody has only as a number", async () => {
    const s = await member();
    const ip = place();
    const bad = async (email: string) => (await (await staffLogin(req(ip, { email, password: "no" }))).json()).result;
    for (let i = 0; i < 5; i++) await bad(s.email);
    expect(await bad(s.email)).toBe("slow-down");
    const before = (await shown()).unknown;
    await wrong(place(), `nobody${n}@example.test`, 10);
    const d = await shown();
    expect(d.unknown).toBe(before + 1);
    expect(d.accounts).toContainEqual(expect.objectContaining({ type: "staff", id: s.id, places: 1 }));
    expect(await liftIt({ type: "staff", id: s.id })).toEqual({ result: "ok" });
    expect(await bad(s.email)).toBe("wrong");
  }, 60_000);

  it("only staff can see it or lift, and nothing odd is taken", async () => {
    expect((await list(req(place()))).status).toBe(401);
    expect((await lift(req(place(), { type: "shop", id: "1" }))).status).toBe(401);
    for (const body of [{}, { type: "all", id: "1" }, { type: "shop" }, { type: "shop", id: 5 }, { type: "address", id: "x y" }]) expect(await liftIt(body)).toEqual({ result: "invalid" });
    expect(await liftIt({ type: "shop", id: "999999999" })).toEqual({ result: "gone" });
  });

  it("a lift whose line can't be saved lifts nothing", async () => {
    const m = await merchant();
    const ip = place();
    await wrong(ip, m.email, 10);
    const { liftBlock } = await import("./signinBlocks");
    await expect(liftBlock("shop", m.id, async () => Promise.reject(new Error("no log")))).rejects.toThrow("no log");
    expect((await try_(ip, m.email, PASS)).result).toBe("slow-down");
  }, 60_000);
});
