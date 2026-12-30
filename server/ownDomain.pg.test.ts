/* A store's own domain (server/customDomains.ts): only DNS that names THIS connection makes it the store's. On a real
   Postgres; DNS is a stand-in, no question leaves this computer.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_domain_test npx vitest run server/ownDomain.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { DomainInfo } from "@/components/customDomain";
import { PLANS_DEFAULT } from "@/components/plans";
import { DIWAN_SCHEMA } from "./schema";

/* the stand-in DNS: a name's records; `*.example.com` answers for every name under it with no record of its own; `fail`:
   the kinds of question that get this error instead of an answer */
const dns = vi.hoisted(() => ({
  cname: new Map<string, string>(),
  a: new Map<string, string[]>(),
  txt: new Map<string, string[][]>(),
  fail: {} as Partial<Record<"cname" | "a" | "txt", string>>,
  asked: null as null | (() => Promise<void>),
}));
vi.mock("node:dns/promises", async (real) => {
  const no = (code: string) => Object.assign(new Error(code), { code });
  const from = async <T>(kind: "cname" | "a" | "txt", m: Map<string, T>, h: string): Promise<T> => {
    if (dns.fail[kind]) throw no(dns.fail[kind]);
    const wild = `*.${h.split(".").slice(1).join(".")}`;
    const v = m.get(h) ?? (dns.cname.has(h) || dns.a.has(h) ? undefined : m.get(wild));
    if (v !== undefined) return v;
    throw no(dns.cname.has(h) || dns.a.has(h) || dns.cname.has(wild) ? "ENODATA" : "ENOTFOUND");
  };
  class Resolver {
    resolveCname = async (h: string) => {
      await dns.asked?.();
      return [await from("cname", dns.cname, h)];
    };
    resolve4 = (h: string) => from("a", dns.a, h);
    resolve6 = (h: string) => from("a", new Map<string, string[]>(), h);
    resolveTxt = (h: string) => from("txt", dns.txt, h);
    cancel() {}
  }
  const all = await real<typeof import("node:dns/promises")>();
  return { ...all, default: { ...all, Resolver }, Resolver };
});
const told = vi.hoisted(() => ({ list: [] as { to: string; kind: string; params: unknown; row: unknown }[], pool: null as null | import("pg").Pool }));
vi.mock("./notify", async (real) => ({
  ...(await real<typeof import("./notify")>()),
  /* what another connection reads as the message goes: the move is already kept */
  notify: async (to: string, kind: string, params: unknown) => {
    const row = (await told.pool?.query(`SELECT problem, verified_at FROM store_domains WHERE account_id = $1`, [to]))?.rows[0];
    told.list.push({ to, kind, params, row });
  },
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
const IP = "203.0.113.9";
const BASE = "connect.example-host.co";
const OLD_SHARED = "stores.bastah.co";

describe.skipIf(!ok)("a store's own domain", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 10_000_000;
  type Store = { id: string; slug: string; cookie: string };
  const store = async (): Promise<Store> => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('D', $1, $2, 'none') RETURNING id`, [`own${k}@example.test`, `+9627${k}`])).rows[0].id);
    const slug = `own-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan, plan_paid_until) VALUES ($1, $2, $2, 9, true, 'pro', current_date + 20)
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro', plan_paid_until = current_date + 20`,
      [id, slug],
    );
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), id);
    return { id, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  };
  type Answer = { status: number; result: string; why?: string; checked?: boolean; ready: boolean; domain: DomainInfo | null };
  const call = async (method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE", s: Store, body?: unknown): Promise<Answer> => {
    const route = await import("@/app/api/shop/domain/route");
    const r = await route[method](
      new NextRequest(`http://${HOST}/api/shop/domain`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }),
    );
    return { status: r.status, ...((await r.json()) as Omit<Answer, "status">) };
  };
  const connect = async (s: Store, domain: string): Promise<DomainInfo> => {
    const r = await call("PUT", s, { domain });
    expect(r.status).toBe(200);
    return r.domain as DomainInfo;
  };
  const check = async (s: Store) => (await call("POST", s)).domain as DomainInfo;
  /* the merchant adds the records his page shows (and takes away what was there) */
  const addRecords = (d: DomainInfo) => {
    dns.cname.set(d.cname.host, `${String(d.cname.target).toUpperCase()}.`);
    if (d.root) dns.a.set(d.domain, [IP]);
  };
  const setCode = (d: DomainInfo) => dns.txt.set(String(d.txt?.host), [["v=spf1 -all"], [String(d.txt?.value)]]);
  const code = async (s: Store) => (await call("PATCH", s)).domain as DomainInfo;
  const short = (d: DomainInfo | null) => d && [d.status, d.problem, d.proof];
  const YES = ["found", null, "cname"];
  /* a store that has the domain already, by its records */
  const owner = async (domain: string) => {
    const s = await store();
    addRecords(await connect(s, domain));
    expect(short(await check(s))).toEqual(YES);
    return s;
  };
  const verified = async (domain: string) => (await pool.query(`SELECT account_id::text AS id FROM store_domains WHERE domain = $1 AND verified_at IS NOT NULL`, [domain])).rows.map((r) => r.id);

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    told.pool = pool;
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify(PLANS_DEFAULT)]);
  }, 60_000);
  beforeEach(() => {
    vi.stubEnv("CUSTOM_DOMAIN_IP", IP);
    vi.stubEnv("CUSTOM_DOMAIN_TARGET", BASE);
    dns.fail = {};
    dns.asked = null;
    told.list.length = 0;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await pool?.end();
  });

  it("shows each store its own records, and passes only when they are all there", async () => {
    const s = await store();
    const domain = `first${++n}.com`;
    const d = await connect(s, `https://WWW.${domain.toUpperCase()}./`);
    expect(d).toMatchObject({ domain, root: true, status: "pending", cname: { name: "www", host: `www.${domain}` } });
    expect(d.cname.target).toMatch(new RegExp(`^[a-z0-9]{16,63}\\.${BASE.replace(/\./g, "\\.")}$`));
    /* one of the two is not enough, either way round */
    dns.cname.set(`www.${domain}`, String(d.cname.target));
    expect(short(await check(s))).toEqual(["pending", null, null]);
    dns.a.set(domain, ["198.51.100.7"]);
    expect(short(await check(s))).toEqual(["error", "other-server", null]);
    dns.a.set(domain, [IP]);
    dns.cname.delete(`www.${domain}`);
    expect(await check(s)).toMatchObject({ status: "pending", rootOk: true, proof: null });
    addRecords(d);
    expect(short(await check(s))).toEqual(YES);
    /* a sub-name: one record */
    const t = await store();
    const sub = await connect(t, `shop.second${n}.com`);
    expect(sub).toMatchObject({ root: false, cname: { name: "shop", host: `shop.second${n}.com` } });
    addRecords(sub);
    expect(short(await check(t))).toEqual(YES);
  });

  it("the root comes from the Public Suffix List; Arabic names are kept as DNS writes them", async () => {
    const { storeDomain } = await import("./customDomains");
    expect(storeDomain("www.example1.com.sa")).toEqual({ ok: true, host: "example1.com.sa" });
    expect(storeDomain("WWW.Example1.web.tr.")).toEqual({ ok: true, host: "example1.web.tr" });
    expect(storeDomain("www.shop.example1.com.jo")).toEqual({ ok: true, host: "www.shop.example1.com.jo" });
    for (const ending of ["com.sa", "web.tr", "co.uk"]) expect(storeDomain(ending)).toEqual({ ok: false, why: "shape" });
    expect(storeDomain("www.مثال.com")).toEqual({ ok: true, host: "xn--mgbh0fb.com" });
    const s = await store();
    expect(await connect(s, `shop.mine${n}.com.sa`)).toMatchObject({ root: false, cname: { name: "shop" } });
  });

  it("a domain whose CNAME names store A is refused to store B, which is shown the record to change", async () => {
    const domain = `shop.a${++n}.com`;
    const a = await owner(domain);
    const b = await store();
    const d = await connect(b, domain);
    expect(d).toMatchObject({ status: "error", problem: "elsewhere", proof: null, pointsTo: (await check(a)).cname.target });
    expect(d.cname.target).not.toBe(d.pointsTo);
    expect(await verified(domain)).toEqual([a.id]);
  });

  it("store A removes the domain and leaves its DNS: refused to B, and to A too until the DNS has A's new record", async () => {
    const domain = `left${++n}.com`;
    const a = await owner(domain);
    const before = (await check(a)).cname.target;
    expect((await call("DELETE", a)).domain).toBeNull();
    expect(short(await connect(await store(), domain))).toEqual(["error", "elsewhere", null]);
    const again = await connect(a, domain);
    expect(again.cname.target).not.toBe(before);
    expect(short(again)).toEqual(["error", "elsewhere", null]);
    addRecords(again);
    expect(short(await check(a))).toEqual(YES);
  });

  it("the DNS changes from A to B: the domain moves, both logs say so, and A is told after it is kept", async () => {
    const domain = `moves${++n}.com`;
    const [a, b] = [await owner(domain), await store()];
    addRecords(await connect(b, domain));
    expect(short(await check(b))).toEqual(YES);
    const moved = (await call("GET", a)).domain;
    expect(short(moved)).toEqual(["error", "moved", null]);
    /* its record names another store now: not shown as found */
    expect(moved?.cname.state).toBe("elsewhere");
    expect(await verified(domain)).toEqual([b.id]);
    expect(told.list).toEqual([{ to: a.id, kind: "domainMoved", params: { domain }, row: { problem: "moved", verified_at: null } }]);
    const log = (await pool.query(`SELECT account_id::text AS id, action, meta FROM merchant_log WHERE action LIKE 'domain.%' AND account_id = ANY($1) ORDER BY id`, [[a.id, b.id]])).rows;
    expect(log.map((r) => [r.id, r.action, typeof r.meta === "string" ? JSON.parse(r.meta) : r.meta])).toEqual([
      [a.id, "domain.moved-away", { domain, store: b.id }],
      [b.id, "domain.moved-here", { domain, store: a.id }],
    ]);
    /* A can't bring it back with the DNS as it is */
    expect(short(await check(a))).toEqual(["error", "elsewhere", null]);
    expect(told.list).toHaveLength(1);
  });

  it("only the shared address, the old shared host name or the targets' own name: refused", async () => {
    const [s, t] = [await store(), await store()];
    const [domain, sub] = [`shared${++n}.com`, `shop.shared${n}.com`];
    await connect(s, domain);
    await connect(t, sub);
    dns.a.set(domain, [IP]);
    dns.a.set(`www.${domain}`, [IP]);
    dns.a.set(sub, [IP]);
    expect(short(await check(s))).toEqual(["error", "www", null]);
    expect(short(await check(t))).toEqual(["error", "other-server", null]);
    for (const name of [OLD_SHARED, BASE]) {
      dns.a.set(name, [IP]);
      dns.cname.set(`www.${domain}`, name);
      dns.cname.set(sub, name);
      expect([short(await check(s)), short(await check(t))]).toEqual([["error", "elsewhere", null], ["error", "elsewhere", null]]);
    }
  });

  it("A has example.com: www.example.com is the same domain, refused to B; so is any name under A's wildcard", async () => {
    const domain = `same${++n}.com`;
    const a = await owner(domain);
    const [b, c] = [await store(), await store()];
    expect(await connect(b, `www.${domain}`)).toMatchObject({ domain, status: "error", problem: "elsewhere" });
    dns.cname.set(`*.${domain}`, String((await check(a)).cname.target));
    for (const name of ["shop", "anything"]) expect(await connect(c, `${name}.${domain}`)).toMatchObject({ status: "error", problem: "elsewhere", proof: null });
    expect(await verified(domain)).toEqual([a.id]);
  });

  it("a TXT code shows the domain is his when DNS says there is no CNAME, once", async () => {
    const domain = `shop.txt${++n}.com`;
    const [a, b] = [await store(), await store()];
    await connect(a, domain);
    dns.a.set(domain, ["198.51.100.20"]);
    const d = await code(a);
    expect(d.txt).toMatchObject({ name: "_bastah.shop", host: `_bastah.${domain}`, expired: false });
    expect(short(d)).toEqual(["error", "other-server", null]);
    setCode(d);
    const mine = await check(a);
    expect(short(mine)).toEqual(["found", null, "txt"]);
    expect(mine.txt).toBeNull();
    /* it stays his: the used code is not asked for again */
    expect(short(await check(a))).toEqual(["found", null, "txt"]);
    expect((await call("PATCH", a)).status).toBe(409);
    /* another store's code, there or not, is not B's; and A's used code opens nothing for A's next connection */
    await connect(b, domain);
    expect(short(await code(b))).toEqual(["error", "other-server", null]);
    await call("DELETE", a);
    await connect(a, domain);
    expect(short(await code(a))).toEqual(["error", "other-server", null]);
    expect(await verified(domain)).toEqual([]);
  });

  it("an expired code, or one replaced by a newer one, is refused", async () => {
    const domain = `shop.old${++n}.com`;
    const s = await store();
    await connect(s, domain);
    const first = await code(s);
    setCode(first);
    expect((await code(s)).txt?.value).not.toBe(first.txt?.value);
    expect((await check(s)).proof).toBeNull();
    setCode((await call("GET", s)).domain as DomainInfo);
    const until = (await pool.query(`SELECT txt_expires_at - now() > interval '6 days 23 hours' AND txt_expires_at - now() <= interval '7 days' AS week FROM store_domains WHERE account_id = $1`, [s.id])).rows[0];
    expect(until.week).toBe(true);
    await pool.query(`UPDATE store_domains SET txt_expires_at = now() - interval '1 second' WHERE account_id = $1`, [s.id]);
    expect(await check(s)).toMatchObject({ status: "pending", proof: null, txt: { expired: true } });
  });

  it("a visible CNAME of another store refuses a right TXT code", async () => {
    const domain = `shop.both${++n}.com`;
    const [a, b] = [await owner(domain), await store()];
    await connect(b, domain);
    setCode(await code(b));
    expect(short(await check(b))).toEqual(["error", "elsewhere", null]);
    expect(await verified(domain)).toEqual([a.id]);
  });

  it("a question DNS did not answer verifies nothing, moves nothing and changes nothing", async () => {
    const domain = `down${++n}.com`;
    const [a, b] = [await owner(domain), await store()];
    /* B's records are all right, or its TXT code is: only the failed question stands in the way */
    addRecords(await connect(b, domain));
    const kept = async () => (await pool.query(`SELECT account_id, status, proof, verified_at, checked_at, www_state FROM store_domains WHERE account_id = ANY($1) ORDER BY 1`, [[a.id, b.id]])).rows;
    const before = await kept();
    for (const error of ["ETIMEOUT", "ESERVFAIL", "EREFUSED"])
      for (const kind of ["cname", "a"] as const) {
        dns.fail = { [kind]: error };
        expect((await call("POST", b)).checked).toBe(false);
        expect((await call("POST", a)).checked).toBe(false);
      }
    expect(await kept()).toEqual(before);
    /* no CNAME there, and the code is right: TXT counts only once DNS says that there is no CNAME, and reads the code */
    dns.fail = {};
    dns.cname.delete(`www.${domain}`);
    setCode(await code(b));
    const waiting = await kept();
    for (const kind of ["cname", "txt"] as const) {
      dns.fail = { [kind]: "ETIMEOUT" };
      expect((await call("POST", b)).checked).toBe(false);
    }
    expect(await kept()).toEqual(waiting);
    dns.fail = {};
    expect(short(await check(b))).toEqual(["found", null, "txt"]);
  });

  it("another domain in the same row: a new token, and nothing left of the first one's proof or code", async () => {
    const [one, two] = [`shop.one${++n}.com`, `shop.two${n}.com`];
    const s = await store();
    const first = await connect(s, one);
    dns.a.set(one, ["198.51.100.20"]);
    const asked = await code(s);
    const second = await connect(s, two);
    expect(second.cname.target).not.toBe(first.cname.target);
    expect(second).toMatchObject({ domain: two, status: "pending", proof: null, verifiedAt: null, txt: null });
    /* the first domain's token and code show nothing for the second */
    dns.cname.set(two, String(first.cname.target));
    dns.txt.set(`_bastah.${two}`, [[String(asked.txt?.value)]]);
    expect(short(await check(s))).toEqual(["error", "elsewhere", null]);
    dns.cname.delete(two);
    expect((await check(s)).proof).toBeNull();
    /* from a domain that is his to another: that one starts from nothing too */
    addRecords(second);
    expect(short(await check(s))).toEqual(YES);
    expect(await connect(s, one)).toMatchObject({ proof: null, verifiedAt: null });
    expect(await verified(two)).toEqual([]);
    /* the same domain again keeps its record */
    const again = await connect(s, one);
    expect((await connect(s, one)).cname.target).toBe(again.cname.target);
  });

  it("the domain changed while DNS was being asked: what was found is not kept, and nothing is taken from the store that has it", async () => {
    const [one, two] = [`shop.race${++n}.com`, `shop.other${n}.com`];
    const [a, s] = [await owner(one), await store()];
    addRecords(await connect(s, one));
    const { claimDomain } = await import("./customDomains");
    /* back as it was before that check: A has it, and S's records are right */
    await pool.query(`UPDATE store_domains SET status = 'pending', verified_at = NULL, proof = NULL WHERE account_id = $1`, [s.id]);
    await pool.query(`UPDATE store_domains SET status = 'found', problem = NULL, verified_at = now(), proof = 'cname' WHERE account_id = $1`, [a.id]);
    told.list.length = 0;
    dns.asked = async () => {
      dns.asked = null;
      await claimDomain(s.id, two);
    };
    expect(await check(s)).toMatchObject({ domain: two, status: "pending", proof: null });
    expect([await verified(one), await verified(two)]).toEqual([[a.id], []]);
    expect(told.list).toEqual([]);
  });

  it("two stores at the same moment, both with a right code: one verified row", async () => {
    const domain = `shop.twins${++n}.com`;
    const pair = [await store(), await store()];
    for (const s of pair) await connect(s, domain);
    const values = await Promise.all(pair.map(async (s) => [String((await code(s)).txt?.value)]));
    dns.txt.set(`_bastah.${domain}`, values);
    await Promise.all(pair.map(check));
    expect(await verified(domain)).toHaveLength(1);
  });

  it("not set up on the server: nothing can be connected or checked, and no old shared name is shown", async () => {
    const domain = `shop.later${++n}.com`;
    const [a, b] = [await owner(domain), await store()];
    for (const [target, ip] of [["", IP], ["not a name", IP], [BASE, ""]]) {
      vi.stubEnv("CUSTOM_DOMAIN_TARGET", target);
      vi.stubEnv("CUSTOM_DOMAIN_IP", ip);
      expect(await call("GET", b)).toMatchObject({ status: 200, ready: false, domain: null });
      expect(await call("PUT", b, { domain })).toMatchObject({ status: 503, result: "not-ready", ready: false, domain: null });
      for (const method of ["POST", "PATCH"] as const) expect(await call(method, a)).toMatchObject({ status: 503, result: "not-ready" });
      expect(JSON.stringify(await call("GET", a))).not.toContain(OLD_SHARED);
      if (!target) expect((await call("GET", a)).domain?.cname.target).toBeNull();
    }
    expect(await verified(domain)).toEqual([a.id]);
    expect((await call("DELETE", a)).status).toBe(200);
  });

  it("only a domain that passed is served or gets a certificate", async () => {
    const { domainsToCertify, setDomainActive, storeForHost } = await import("./customDomains");
    const domain = `live${++n}.com`;
    const s = await store();
    const d = await connect(s, domain);
    const wants = async () => (await domainsToCertify()).filter((x) => x.domain === domain).map((x) => x.hosts);
    expect([await wants(), await setDomainActive(domain, true), await storeForHost(domain)]).toEqual([[], false, null]);
    addRecords(d);
    await check(s);
    expect(await wants()).toEqual([[domain, `www.${domain}`]]);
    expect(await setDomainActive(`www.${domain}`, true)).toBe(true);
    expect(await storeForHost(`www.${domain}`)).toEqual({ slug: s.slug, host: domain });
    expect((await check(s)).status).toBe("active");
    dns.cname.delete(`www.${domain}`);
    await check(s);
    expect(await storeForHost(domain)).toBeNull();
  });

  it("shown his by a TXT code, it stops being his once the CNAME names another store; one that names nobody changes nothing", async () => {
    const domain = `sold${++n}.com`;
    const [a, b] = [await store(), await store()];
    await connect(a, domain);
    dns.a.set(domain, [IP]);
    setCode(await code(a));
    expect(short(await check(a))).toEqual(["found", null, "txt"]);
    expect(short(await check(a))).toEqual(["found", null, "txt"]);
    /* sold: the new owner names his store, and leaves an old address on the root */
    dns.cname.set(`www.${domain}`, String((await connect(b, domain)).cname.target));
    dns.a.set(domain, ["198.51.100.7"]);
    expect(short(await check(b))?.[0]).toBe("error");
    expect(short(await check(a))).toEqual(["error", "other-server", null]);
    expect(await verified(domain)).toEqual([]);
  });

  it("a check that asked DNS before the domain moved doesn't take it back", async () => {
    const domain = `late${++n}.com`;
    const a = await owner(domain);
    const b = await store();
    const d = await connect(b, domain);
    let first = true;
    dns.asked = async () => {
      if (!first) return;
      first = false;
      /* A's question is answered as things were; meanwhile the DNS changes and B passes */
      const was = String(dns.cname.get(`www.${domain}`));
      addRecords(d);
      expect(short(await check(b))).toEqual(YES);
      dns.cname.set(`www.${domain}`, was);
    };
    await check(a);
    expect(await verified(domain)).toEqual([b.id]);
    expect(told.list.map((x) => x.to)).toEqual([a.id]);
  });

  it("a domain only typed needs the plan to be connected; one connected before goes on being checked without it", async () => {
    const domain = `typed${++n}.com`;
    const [a, b] = [await store(), await owner(`kept${n}.com`)];
    const d = await connect(a, domain);
    for (const s of [a, b]) await pool.query(`UPDATE shops SET plan = 'basic' WHERE account_id = $1`, [s.id]);
    addRecords(d);
    expect((await call("POST", a)).status).toBe(403);
    expect((await call("PATCH", a)).status).toBe(403);
    expect(await verified(domain)).toEqual([]);
    expect(short(await check(b))).toEqual(YES);
    expect((await call("DELETE", a)).status).toBe(200);
  });

  it("the upgrade: a domain verified the old way keeps its row and gets a token, but holds the domain from nobody", async () => {
    const domain = `before${++n}.web.tr`;
    const [a, b, c, d] = [await store(), await store(), await store(), await store()];
    const old = `INSERT INTO store_domains (account_id, domain, status, problem, verified_at, www_state) VALUES ($1, $2, $3, $4, CASE WHEN $5 THEN now() END, 'found')`;
    /* the old rules knew no web.tr: www.x.web.tr was a domain of its own, so both could be verified */
    await pool.query(old, [a.id, domain, "active", null, true]);
    await pool.query(old, [b.id, `www.${domain}`, "found", null, true]);
    await pool.query(old, [c.id, domain, "error", "taken", false]);
    /* never verified: its last check was about the old shared name */
    const e = await store();
    await pool.query(`INSERT INTO store_domains (account_id, domain, status, problem, points_to, www_state, checked_at) VALUES ($1, $2, 'error', 'elsewhere', 'parking.example.net', 'found', '2026-12-20')`, [e.id, `never${n}.com`]);
    const { domainsToCertify, storeForHost } = await import("./customDomains");
    expect([await storeForHost(domain), (await domainsToCertify()).filter((x) => x.domain.endsWith(domain))]).toEqual([null, []]);
    for (let twice = 0; twice < 2; twice++) await pool.query(DIWAN_SCHEMA);
    const rows = (await pool.query(`SELECT account_id::text AS id, domain, status, problem, verified_at, length(token) AS token FROM store_domains WHERE domain LIKE $1 ORDER BY account_id`, [`%${domain}`])).rows;
    expect(rows).toEqual([
      { id: a.id, domain, status: "update", problem: null, verified_at: null, token: 32 },
      { id: b.id, domain: `www.${domain}`, status: "update", problem: null, verified_at: null, token: 32 },
      { id: c.id, domain, status: "pending", problem: null, verified_at: null, token: 32 },
    ]);
    expect((await call("GET", e)).domain).toMatchObject({ status: "pending", problem: null, cname: { state: null } });
    expect((await call("GET", b)).domain).toMatchObject({ domain, root: true, status: "update", cname: { name: "www", host: `www.${domain}` } });
    /* a new store with the right records gets it, past all three */
    addRecords(await connect(d, domain));
    expect(short(await check(d))).toEqual(YES);
    expect(short(await check(a))).toEqual(["error", "elsewhere", null]);
    /* and the old one gets it back by the new record, its row now under the root */
    addRecords((await call("GET", b)).domain as DomainInfo);
    expect(short(await check(b))).toEqual(YES);
    expect(await verified(domain)).toEqual([b.id]);
    /* a domain that passed the new check is left alone by the next start */
    await pool.query(DIWAN_SCHEMA);
    expect(await verified(domain)).toEqual([b.id]);
  }, 60_000);
});
