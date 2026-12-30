import { certifiedHosts, checkDomain, cloudflareZone, domainAddresses, domainBase, setDomainActive } from "./customDomains";
import { db } from "./db";

/* The certificates of merchants' own domains, and what brings their visitors here (owner, 30 Dec 2026): Cloudflare for
   SaaS "custom hostnames" on Bastah's own zone. Once a domain is shown to be a store's (server/customDomains.ts), its host
   is added there; Cloudflare makes the certificate by itself as the domain's CNAME already names Bastah, and the domain
   is "Working" once Cloudflare says both the host and its certificate are active. What was added is kept in
   domain_certificates, so it is taken away again when no store has the domain any more.

   A sweep every minute does all of it, on one server at a time, only when the domains' settings are there
   (docs/ON-LAUNCH.md "Custom domains"). With an address of Bastah's own (CUSTOM_DOMAIN_IP) the certificates are that
   server's, not Cloudflare's, and nothing here runs. */

const LOCK = 71012;

type Answer = { status: number; result: unknown };
/** One call to Cloudflare. null: no answer. Its errors are logged by the caller's words, never the token. */
async function cloudflare(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<Answer | null> {
  const at = cloudflareZone();
  if (!at) return null;
  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(at.zone)}/custom_hostnames${path}`, {
      method,
      headers: { Authorization: `Bearer ${at.token}`, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await r.json().catch(() => null)) as { success?: boolean; result?: unknown; errors?: unknown } | null;
    if ((!r.ok || !j?.success) && r.status !== 404) console.error(`[own-domain] Cloudflare refused (${r.status}):`, JSON.stringify(j?.errors ?? null).slice(0, 300));
    return { status: r.ok && !j?.success ? 500 : r.status, result: j?.result };
  } catch (e) {
    console.error("[own-domain] Cloudflare did not answer:", e instanceof Error ? e.message : e);
    return null;
  }
}

type Hostname = { id: string; hostname: string; status?: string; ssl?: { status?: string; validation_errors?: unknown } | null };
const hostname = (x: unknown): Hostname | null => {
  const h = x as Partial<Hostname> | null;
  return h && typeof h.id === "string" && typeof h.hostname === "string" ? (h as Hostname) : null;
};
const works = (h: Hostname) => h.status === "active" && h.ssl?.status === "active";

/** The host at Cloudflare, made when it is not there. null: it could not be had now */
async function added(host: string): Promise<Hostname | null> {
  const seen = await cloudflare("GET", `?hostname=${encodeURIComponent(host)}`);
  if (seen?.status !== 200 || !Array.isArray(seen.result)) return null;
  const there = seen.result.map(hostname).find((h) => h?.hostname === host);
  if (there) return there;
  const made = await cloudflare("POST", "", { hostname: host, ssl: { method: "http", type: "dv", settings: { min_tls_version: "1.2" } } });
  return made && made.status < 300 ? hostname(made.result) : null;
}

type Kept = { host: string; cloudflare_id: string | null; working: boolean; due: boolean; over: boolean };

/** Where a wanted host stands at Cloudflare. "gone": it was removed there by hand; null: no answer to go by */
async function stands(k: Kept): Promise<Hostname | "gone" | null> {
  if (!k.cloudflare_id) return added(k.host);
  const a = await cloudflare("GET", `/${encodeURIComponent(k.cloudflare_id)}`);
  return a?.status === 404 ? "gone" : a?.status === 200 ? hostname(a.result) : null;
}

/** One pass: the domains that moved away or came back, the hosts to add, those that became ready, and those to remove */
export async function sweepDomains(): Promise<void> {
  if (!domainBase() || !cloudflareZone() || domainAddresses().v4.length) return;
  const pool = await db();
  const c = await pool.connect();
  let mine = false;
  try {
    mine = (await c.query(`SELECT pg_try_advisory_lock($1) AS mine`, [LOCK])).rows[0].mine;
    if (!mine) return;
    /* once a day a store's domain is asked whether its DNS still names it; one that stopped is asked every 10 minutes for
       3 days (a DNS company's bad hour ends by itself), and its certificate waits as long */
    const again = await c.query(
      `SELECT d.account_id FROM store_domains d
        WHERE (d.verified_at IS NOT NULL AND d.checked_at < now() - interval '1 day')
           OR (d.verified_at IS NULL AND d.problem IS DISTINCT FROM 'moved' AND d.checked_at < now() - interval '10 minutes'
               AND EXISTS (SELECT 1 FROM domain_certificates k WHERE k.host IN (d.domain, 'www.' || d.domain)))
        ORDER BY d.checked_at LIMIT 20`,
    );
    for (const r of again.rows) await checkDomain(String(r.account_id));

    const { rows: domains } = await c.query<{ domain: string; shown: boolean; status: string }>(
      `SELECT domain, bool_or(verified_at IS NOT NULL AND proof IS NOT NULL) AS shown, max(status) FILTER (WHERE verified_at IS NOT NULL) AS status FROM store_domains GROUP BY domain`,
    );
    const typed = new Set(domains.flatMap((d) => certifiedHosts(d.domain)));
    const shown = domains.filter((d) => d.shown);
    const wanted = shown.flatMap((d) => certifiedHosts(d.domain));
    await c.query(`INSERT INTO domain_certificates (host) SELECT unnest($1::text[]) ON CONFLICT (host) DO NOTHING`, [wanted]);
    await c.query(`UPDATE domain_certificates SET unwanted_since = CASE WHEN host = ANY($1::text[]) THEN NULL ELSE COALESCE(unwanted_since, now()) END`, [wanted]);
    /* a new one is asked about every minute for its first hour, then every 10 minutes; a working one once a day */
    const { rows: kept } = await c.query<Kept>(
      `SELECT host, cloudflare_id, working, COALESCE(unwanted_since < now() - interval '3 days', false) AS over,
              (asked_at IS NULL OR asked_at < now() - CASE WHEN working THEN interval '1 day' WHEN created_at > now() - interval '1 hour' THEN interval '50 seconds' ELSE interval '10 minutes' END) AS due
         FROM domain_certificates ORDER BY asked_at NULLS FIRST`,
    );
    const working = new Map(kept.map((k) => [k.host, k.working]));
    for (const k of kept) {
      if (!wanted.includes(k.host)) {
        /* its store still has the domain typed: kept for its 3 days */
        if (typed.has(k.host) && !k.over) continue;
        const gone = k.cloudflare_id ? (await cloudflare("DELETE", `/${encodeURIComponent(k.cloudflare_id)}`))?.status : 404;
        if (gone && (gone < 300 || gone === 404)) await c.query(`DELETE FROM domain_certificates WHERE host = $1`, [k.host]);
        continue;
      }
      if (!k.due) continue;
      const at = await stands(k);
      if (!at) await c.query(`UPDATE domain_certificates SET asked_at = now() WHERE host = $1`, [k.host]);
      else {
        const ok = at !== "gone" && works(at);
        if (at !== "gone" && !ok && at.ssl?.validation_errors) console.error(`[own-domain] ${k.host} has no certificate yet:`, JSON.stringify(at.ssl.validation_errors).slice(0, 300));
        /* one that is gone is made again at the next pass */
        await c.query(`UPDATE domain_certificates SET cloudflare_id = $2, working = $3, asked_at = CASE WHEN $2::text IS NULL THEN NULL ELSE now() END WHERE host = $1`, [k.host, at === "gone" ? null : at.id, ok]);
        working.set(k.host, ok);
      }
    }
    for (const d of shown) {
      const ready = certifiedHosts(d.domain).every((h) => working.get(h));
      if (ready !== (d.status === "active")) await setDomainActive(d.domain, ready);
    }
  } finally {
    if (mine) await c.query(`SELECT pg_advisory_unlock($1)`, [LOCK]).catch(() => {});
    c.release();
  }
}

const EVERY = 60_000;
const ga = globalThis as typeof globalThis & { bastahDomains?: { running: boolean; timer: ReturnType<typeof setInterval> | null } };

/** Makes sure this process sweeps (now, then every minute). Never waits and never throws. */
export function kickDomains(): void {
  const loop = (ga.bastahDomains ??= { running: false, timer: null });
  if (loop.timer) return;
  const run = async () => {
    if (loop.running) return;
    loop.running = true;
    await sweepDomains()
      .catch((e) => console.error("[own-domain] sweep stopped, trying again in a minute:", (e as Error)?.message ?? e))
      .finally(() => (loop.running = false));
  };
  loop.timer = setInterval(() => void run(), EVERY);
  void run();
}
