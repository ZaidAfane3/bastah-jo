import { isIP } from "node:net";
import { Resolver } from "node:dns/promises";
import type { PoolClient } from "pg";
import { getDomain } from "tldts-icann";
import { cleanDomain, domainForPeople, type CnameState, type DomainError, type DomainInfo, type DomainProblem, type DomainState } from "@/components/customDomain";
import { db } from "./db";
import { logMerchantNow } from "./merchantLog";
import { notify } from "./notify";

/* «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 and 30 Dec 2026): a store's own domain, kept in store_domains
   (server/schema.ts), one per store for now. The merchant's page is components/CustomDomainCard.tsx, its route
   app/api/shop/domain, and the rules both sides share components/customDomain.ts.

   Which store a domain is for is what its DNS says. Every connection has its own CNAME target,
   <token>.<CUSTOM_DOMAIN_TARGET>, and a domain is a store's only when:
   - a sub-name (shop.example.com) has a CNAME naming exactly that store's target; or
   - a root domain (example.com) has www's CNAME naming exactly that store's target and, only when Bastah has a public
     address (CUSTOM_DOMAIN_IP), every A (and AAAA) record of its own is that address (CUSTOM_DOMAIN_IPV6 for AAAA); or
   - DNS answers that there is no CNAME (Cloudflare's proxy hides it) and the TXT record _bastah.<domain> holds the
     one-time code the store asked for in the last 7 days.
   Pointing at Bastah's shared address, or at CUSTOM_DOMAIN_TARGET itself, shows nothing. A question DNS did not answer
   (no answer in time, a server's error) changes nothing at all.

   When another store had the domain, it moves in one transaction; the DNS was asked before it, and that store is told
   after it. A domain shown by a TXT code stays this store's until its CNAME names another store, or another store
   shows it is its: the used code can't be asked for again. Only DNS is asked (never the domain itself over HTTP), so a typed domain can't make this server open
   anything.

   Cloudflare for SaaS makes each domain's certificate and brings its visitors here (server/domainCertificates.ts asks it),
   and middleware.ts opens the store at it (storeForHost). Cloudflare takes no A record for this, so with no address of
   Bastah's own a root domain connects its www only: the store is served at www.example.com, and the merchant forwards
   example.com to it at his domain's company. What to set on the server: docs/ON-LAUNCH.md "Custom domains". */

const plain = (x: string) => x.toLowerCase().replace(/\.$/, "");

/** The name every connection's own target is under (CUSTOM_DOMAIN_TARGET, e.g. connect.bastah.co), or null when it is not
    set on the server: then no domain can be connected or checked. Never one shared host's name to fall back to. */
export function domainBase(): string | null {
  const v = (process.env.CUSTOM_DOMAIN_TARGET ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/.]+$/, "");
  return /^[a-z0-9.-]{4,200}$/.test(v) && v.includes(".") ? v : null;
}

/* an address in one written form ("2001:DB8::0:1" and "2001:db8::1" are the same), or null when it is not one */
function sameIp(x: string, family: 4 | 6): string | null {
  const v = x.trim().replace(/^\[|\]$/g, "");
  if (isIP(v) !== family) return null;
  if (family === 4) return v;
  try {
    return new URL(`http://[${v}]/`).hostname.replace(/^\[|\]$/g, "");
  } catch {
    return null;
  }
}
const ipList = (raw: string | undefined, family: 4 | 6) =>
  [...new Set((raw ?? "").split(/[\s,]+/).map((x) => sameIp(x, family)).filter((x): x is string => !!x))];

/** Bastah's server addresses a root domain's A (and AAAA) records name: CUSTOM_DOMAIN_IP and CUSTOM_DOMAIN_IPV6 on the
    server (one or more, comma-separated). No IPv6: no AAAA record is asked for. */
export function domainAddresses(): { v4: string[]; v6: string[] } {
  return { v4: ipList(process.env.CUSTOM_DOMAIN_IP, 4), v6: ipList(process.env.CUSTOM_DOMAIN_IPV6, 6) };
}

/** Bastah's zone at Cloudflare and the token that makes certificates there (docs/ON-LAUNCH.md), or null when not set */
export function cloudflareZone(): { zone: string; token: string } | null {
  const zone = process.env.CLOUDFLARE_ZONE_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  return zone && token ? { zone, token } : null;
}

/* a root domain has an address of Bastah's to point at; else its www is what connects it */
const hasAddress = () => domainAddresses().v4.length > 0;

/** The server is set up to connect domains: the targets' name is known, and so is what makes them open (Cloudflare, or
    Bastah's own address) */
export const domainsReady = () => domainBase() !== null && (hasAddress() || cloudflareZone() !== null);

/* ---------- which name is the root (the Public Suffix List) ---------- */

/** The root domain a host name is under (example.com.sa for shop.example.com.sa), or null for a mere ending (com.sa) */
const rootOf = (host: string): string | null => getDomain(host);
const isRoot = (host: string) => rootOf(host) === host;
/* the kept domain for a host name: www.example.com is kept as example.com */
const keptDomain = (host: string) => (host.startsWith("www.") && isRoot(host.slice(4)) ? host.slice(4) : host);
/* the name whose CNAME says which store it is: www of a root domain, or the sub-name itself */
const cnameHost = (domain: string) => (isRoot(domain) ? `www.${domain}` : domain);
/* the host the store is served at: the root itself where it can point at Bastah, else its www */
const servedHost = (domain: string) => (hasAddress() ? domain : cnameHost(domain));

/** A typed domain as it is kept: cleanDomain's form, without the www of a root domain; a mere ending is refused */
export function storeDomain(raw: unknown): { ok: true; host: string } | { ok: false; why: DomainProblem } {
  const c = cleanDomain(raw, domainBase() ?? "");
  if (!c.ok) return c;
  return rootOf(c.host) ? { ok: true, host: keptDomain(c.host) } : { ok: false, why: "shape" };
}

/* ---------- DNS ---------- */

/* the longest a whole check may take (all its questions together), and each DNS question */
const CHECK_MS = 6_000;
const ASK_MS = 2_500;

/* DNS's own answer that there is no such record (ENODATA) or no such name (ENOTFOUND, NXDOMAIN). Anything else (no answer
   in time, SERVFAIL, REFUSED...) is no answer: it is thrown on, and the whole check then changes nothing. */
const none = (e: unknown): [] => {
  const code = (e as { code?: string })?.code;
  if (code === "ENODATA" || code === "ENOTFOUND") return [];
  throw e;
};

type Seen = {
  cname: CnameState;
  /* what the CNAME names, when it is not this store's target */
  to: string | null;
  /* a root domain: every address of its own is Bastah's (true where it has none to add: a sub-name, or Bastah has no
     address) */
  rootOk: boolean;
  /* a root domain: it has an address that is not Bastah's */
  rootWrong: boolean;
  /* no CNAME, and the TXT record holds the code */
  txt: boolean;
};

/** What the domain's DNS says now, or null when any question got no answer */
async function readDns(domain: string, target: string, code: string | null): Promise<Seen | null> {
  const r = new Resolver({ timeout: ASK_MS, tries: 2 });
  const { v4, v6 } = domainAddresses();
  const addresses = async (host: string) => {
    const [a, aaaa] = await Promise.all([r.resolve4(host).catch(none), r.resolve6(host).catch(none)]);
    return { a, aaaa: aaaa.map((x) => sameIp(x, 6) ?? x) };
  };
  const name = cnameHost(domain);
  const ask = async (): Promise<Seen> => {
    const [names, own] = await Promise.all([r.resolveCname(name).catch(none), isRoot(domain) && v4.length ? addresses(domain) : null]);
    /* every address must be Bastah's: a leftover one (a registrar's parking page) would send some visitors elsewhere */
    const rootWrong = !!own && !(own.a.every((x) => v4.includes(x)) && own.aaaa.every((x) => v6.includes(x)));
    const root = { rootOk: !own || (own.a.length > 0 && !rootWrong), rootWrong };
    const to = names.map(plain);
    if (to.length === 1 && to[0] === target) return { ...root, cname: "found", to: null, txt: false };
    if (to.length) return { ...root, cname: "elsewhere", to: to[0].replace(/[^a-z0-9._-]/g, "").slice(0, 253), txt: false };
    const [at, txt] = await Promise.all([addresses(name), code ? r.resolveTxt(txtRecord(domain, code).host).catch(none) : []]);
    return {
      ...root,
      cname: at.a.length || at.aaaa.length ? "other-server" : "none",
      to: null,
      /* a value may come in pieces, and some registrars keep the quotes typed around it */
      txt: !!code && txt.some((parts) => parts.join("").trim().replace(/^"|"$/g, "") === txtRecord(domain, code).value),
    };
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => {
    timer = setTimeout(() => {
      r.cancel();
      done(null);
    }, CHECK_MS);
  });
  try {
    return await Promise.race([ask().catch(() => null), late]);
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- a store's domain ---------- */

/** The TXT record that shows a domain is this store's when its CNAME can't be seen */
const txtRecord = (domain: string, code: string) => ({ host: `_bastah.${domain}`, value: `bastah-verify=${code}` });
/* a record's "Name" as registrars ask for it: the part before the root domain ("shop" for shop.example.com) */
const recordName = (host: string, domain: string) => host.slice(0, -(rootOf(domain) ?? domain).length - 1);

type Row = {
  domain: string;
  token: string;
  status: DomainState;
  problem: DomainError | "taken" | null;
  points_to: string | null;
  checked_at: Date | null;
  verified_at: Date | null;
  proof: "cname" | "txt" | null;
  www_state: CnameState | null;
  root_ok: boolean;
  txt_code: string | null;
  txt_expires_at: Date | null;
  /* the code can still be used (the database's clock) */
  txt_live: boolean | null;
};
type Q = Pick<PoolClient, "query">;

async function rowOf(q: Q, accountId: string, lock = false): Promise<Row | null> {
  const { rows } = await q.query<Row>(
    `SELECT domain, token, status, problem, points_to, checked_at, verified_at, proof, www_state, root_ok, txt_code, txt_expires_at,
            txt_expires_at > now() AS txt_live
       FROM store_domains WHERE account_id = $1${lock ? " FOR UPDATE" : ""}`,
    [accountId],
  );
  return rows[0] ?? null;
}

/** The store's domain and where it stands, or null when it has none */
export async function domainInfo(accountId: string): Promise<DomainInfo | null> {
  const row = await rowOf(await db(), accountId);
  if (!row) return null;
  const domain = keptDomain(row.domain);
  const base = domainBase();
  const host = cnameHost(domain);
  const txt = row.txt_code && row.txt_expires_at ? txtRecord(domain, row.txt_code) : null;
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  return {
    domain,
    root: isRoot(domain),
    cname: { name: recordName(host, domain), host, target: base ? `${row.token}.${base}` : null, state: row.www_state },
    rootOk: row.root_ok,
    opens: servedHost(domain),
    status: row.status,
    problem: row.problem === "taken" ? null : row.problem,
    pointsTo: row.points_to,
    checkedAt: iso(row.checked_at),
    verifiedAt: iso(row.verified_at),
    proof: row.proof,
    txt: txt && { ...txt, name: recordName(txt.host, domain), expiresAt: iso(row.txt_expires_at) ?? "", expired: !row.txt_live },
  };
}

/* what a row starts with, for another domain in it: a new token, and nothing of the domain before (its proof, its code) */
const FRESH = `token = EXCLUDED.token, status = 'pending', problem = NULL, points_to = NULL, checked_at = NULL, verified_at = NULL, proof = NULL,
  www_state = NULL, www_points_to = NULL, root_ok = false, txt_code = NULL, txt_expires_at = NULL, created_at = now()`;

/** Keeps `domain` (as storeDomain gives it) as the one the store wants to connect, in place of any it had, with a new
    token; the same one again changes nothing. Typing it holds nothing: it is the store's once checkDomain finds it so. */
export async function claimDomain(accountId: string, domain: string): Promise<void> {
  await (await db()).query(
    `INSERT INTO store_domains (account_id, domain) VALUES ($1, $2)
     ON CONFLICT (account_id) DO UPDATE SET domain = EXCLUDED.domain, ${FRESH} WHERE store_domains.domain <> EXCLUDED.domain`,
    [accountId, domain],
  );
}

/** Whether the store's domain was only typed: never shown to be its, now or before (it moved to another store, or passed
    the check there was before tokens). Such a one is connected only while his plan has it (app/api/shop/domain). */
export async function onlyTyped(accountId: string): Promise<boolean> {
  const { rowCount } = await (await db()).query(
    `SELECT 1 FROM store_domains WHERE account_id = $1 AND verified_at IS NULL AND status <> 'update' AND problem IS DISTINCT FROM 'moved'`,
    [accountId],
  );
  return (rowCount ?? 0) > 0;
}

/** Forgets the store's domain. Its token goes with it: connecting the domain again needs a new record. */
export async function removeDomain(accountId: string): Promise<void> {
  await (await db()).query(`DELETE FROM store_domains WHERE account_id = $1`, [accountId]);
}

/** A new TXT code for the store's domain, for 7 days, in place of any before. False: no domain, or one already shown to
    be its. */
export async function newTxtCode(accountId: string): Promise<boolean> {
  const { rowCount } = await (await db()).query(
    `UPDATE store_domains SET txt_code = replace(gen_random_uuid()::text, '-', ''), txt_expires_at = now() + interval '7 days'
      WHERE account_id = $1 AND verified_at IS NULL`,
    [accountId],
  );
  return (rowCount ?? 0) > 0;
}

/** Checks the store's domain with DNS now and keeps what was found. False: nothing was checked or changed (DNS gave no
    full answer, or the server is not set up). null: the store has no domain. */
export async function checkDomain(accountId: string): Promise<boolean | null> {
  const pool = await db();
  const row = await rowOf(pool, accountId);
  if (!row) return null;
  const base = domainBase();
  if (!base || !domainsReady()) return false;
  const domain = keptDomain(row.domain);
  /* all of DNS is asked before anything is locked. When it was asked, by the database's clock: a store that passed since
     then knows better (keepProof). */
  const asked = (await pool.query(`SELECT clock_timestamp()::text AS at`)).rows[0].at as string;
  const seen = await readDns(domain, `${row.token}.${base}`, row.txt_live ? row.txt_code : null);
  if (!seen) return false;
  const proof = seen.cname === "found" && seen.rootOk ? "cname" : seen.txt ? "txt" : null;
  if (proof) {
    await keepProof(accountId, row, domain, proof, seen, asked);
    return true;
  }
  const problem: DomainError | null =
    seen.rootWrong ? "other-server" : seen.cname === "elsewhere" ? "elsewhere" : seen.cname === "other-server" ? (isRoot(domain) ? "www" : "other-server") : null;
  /* only the connection that was checked: one changed or removed meanwhile is left alone. What a TXT code showed stays, unless the
     CNAME can be seen now and names another store. */
  const stays = `proof = 'txt' AND NOT $8`;
  await pool.query(
    `UPDATE store_domains SET www_state = $3, points_to = $4, root_ok = $5, checked_at = now(),
            status = CASE WHEN ${stays} THEN status ELSE $6 END, problem = CASE WHEN ${stays} THEN NULL ELSE $7 END,
            verified_at = CASE WHEN ${stays} THEN verified_at END, proof = CASE WHEN ${stays} THEN proof END
      WHERE account_id = $1 AND token = $2`,
    [accountId, row.token, seen.cname, seen.to, seen.rootOk, problem ? "error" : "pending", problem, !!seen.to?.endsWith(`.${base}`)],
  );
  return true;
}

/** The domain is this store's: kept so in one transaction, together with taking it from the store that had it. `row`: the
    row as it was when DNS was asked, at `asked`. */
async function keepProof(accountId: string, row: Row, domain: string, proof: "cname" | "txt", seen: Seen, asked: string): Promise<void> {
  const c = await (await db()).connect();
  let lost: string[] = [];
  try {
    await c.query("BEGIN");
    /* one store at a time for this domain */
    await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('own-domain:' || $1::text, 0))`, [domain]);
    const now = await rowOf(c, accountId, true);
    /* another store passed after this one asked: the DNS changed in between, and this answer is the older one */
    const { rowCount: later } = await c.query(`SELECT 1 FROM store_domains WHERE domain = $1 AND account_id <> $2 AND verified_at IS NOT NULL AND checked_at >= $3::timestamptz`, [domain, accountId, asked]);
    /* the same connection as when DNS was asked, and a code that is still the one asked for, unused and in time */
    if (!later && now?.token === row.token && (proof === "cname" || (now.txt_live && now.txt_code === row.txt_code))) {
      const others = await c.query(
        `UPDATE store_domains SET status = 'error', problem = 'moved', verified_at = NULL, proof = NULL, txt_code = NULL, txt_expires_at = NULL, www_state = $3
          WHERE domain = $1 AND account_id <> $2 AND verified_at IS NOT NULL RETURNING account_id`,
        /* its record names this store now, or none is visible */
        [domain, accountId, proof === "cname" ? "elsewhere" : "none"],
      );
      lost = others.rows.map((r) => String(r.account_id));
      /* a working domain stays working while it is this store's; a code works once */
      await c.query(
        `UPDATE store_domains SET domain = $3, status = CASE WHEN status = 'active' THEN 'active' ELSE 'found' END, problem = NULL, points_to = NULL,
                www_state = $4, root_ok = $5, checked_at = now(), verified_at = COALESCE(verified_at, now()), proof = $6, txt_code = NULL, txt_expires_at = NULL
          WHERE account_id = $1 AND token = $2`,
        [accountId, row.token, domain, seen.cname, seen.rootOk, proof],
      );
      for (const other of lost) {
        await logMerchantNow(other, "domain.moved-away", { domain, store: accountId }, c);
        await logMerchantNow(accountId, "domain.moved-here", { domain, store: other }, c);
      }
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  /* it has moved whatever happens to the message */
  for (const other of lost) await notify(other, "domainMoved", { domain: domainForPeople(domain) }).catch((e) => console.error("[own-domain] the store that had it was not told:", (e as Error)?.message ?? e));
}

/* ---------- the store at its domain. Each one counts only a domain shown to be the store's (verified_at and proof) ---------- */

/** The hosts that need a certificate for this domain: the one the store is served at, and a root domain's www */
export const certifiedHosts = (domain: string): string[] => [...new Set([servedHost(domain), cnameHost(domain)])];

/** The domain works (its certificate is ready for all its hosts and it is served): «يعمل» / "Working" on his page.
    `false` puts it back to "found". Only a verified domain can be made active. True when a row changed. */
export async function setDomainActive(domain: string, active: boolean): Promise<boolean> {
  const d = keptDomain(plain(domain));
  const { rowCount } = await (await db()).query(
    active
      ? `UPDATE store_domains SET status = 'active', problem = NULL WHERE domain = $1 AND verified_at IS NOT NULL AND proof IS NOT NULL AND status = 'found'`
      : `UPDATE store_domains SET status = 'found' WHERE domain = $1 AND status = 'active'`,
    [d],
  );
  return (rowCount ?? 0) > 0;
}

/** The store a visitor's Host header opens (port and a final dot let go), or null when it is no store's working domain
    (not active, not verified, or its store suspended). `slug`: the store's link name. `host`: the host the store is
    served at; when it differs from the visitor's, he is sent there (301). For middleware.ts, through app/api/store-host
    (middleware can't reach the database itself). */
export async function storeForHost(hostHeader: string): Promise<{ slug: string; host: string } | null> {
  const host = plain(hostHeader.trim().replace(/:\d+$/, ""));
  if (!/^[a-z0-9.-]{4,253}$/.test(host)) return null;
  const kept = keptDomain(host);
  const { rows } = await (await db()).query(
    `SELECT s.slug, d.domain FROM store_domains d JOIN shops s ON s.account_id = d.account_id
      WHERE d.domain = ANY($1::text[]) AND d.status = 'active' AND d.verified_at IS NOT NULL AND d.proof IS NOT NULL AND s.status = 'active' AND s.slug IS NOT NULL AND s.slug <> ''`,
    [[...new Set([host, kept])]],
  );
  /* the exact host first (a sub-name that happens to start with www.), then the root it belongs to */
  const row = rows.find((r) => r.domain === host) ?? rows.find((r) => r.domain === kept);
  return row ? { slug: row.slug as string, host: servedHost(row.domain as string) } : null;
}

/** The host of a store's working domain, or null: its pages name it as their one address (app/[slug]/page.tsx) */
export async function hostOfStore(slug: string): Promise<string | null> {
  if (!domainsReady()) return null;
  const { rows } = await (await db()).query(
    `SELECT d.domain FROM store_domains d JOIN shops s ON s.account_id = d.account_id
      WHERE lower(s.slug) = lower($1) AND d.status = 'active' AND d.verified_at IS NOT NULL AND d.proof IS NOT NULL`,
    [slug],
  );
  return rows[0] ? servedHost(rows[0].domain as string) : null;
}
