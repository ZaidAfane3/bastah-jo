import { SITE_HOST } from "./siteAddress";

/* «اربط نطاقك الخاص» / "Connect your own domain" (owner, 15-16 Dec 2026; components/CustomDomainCard.tsx,
   app/api/shop/domain, server/customDomains.ts). A merchant who already owns a domain connects it to Bastah, as on Salla,
   Zid or Shopify. He buys it himself, wherever he likes: Bastah sells none (owner, 29 Dec 2026).

   Every connection has its own CNAME target, <token>.<CUSTOM_DOMAIN_TARGET> (owner, 30 Dec 2026): the DNS itself says
   which store the domain is for. His root domain, example.com, has a CNAME for www naming his own target, and he forwards
   example.com to www at his domain's company; the store opens at www.example.com. (Only where Bastah has a public
   address, CUSTOM_DOMAIN_IP, does the root have an A record too: then the root is served, and www is sent to it.)
   A sub-name (shop.example.com) has one CNAME, naming his own target. Only when no CNAME can be seen
   (Cloudflare's proxy hides it), a TXT record with a one-time code shows it is his instead. example.com and
   www.example.com are one domain, kept as the root.

   What a typed domain must look like is the same on the page and on the server; where its root is comes from the Public
   Suffix List, on the server only (server/customDomains.ts). Nothing here reads the network. */

/** update: connected before each connection had its own target, so its DNS has to change (nothing serves it until then);
    pending: a record isn't there yet; found: it is this store's, its certificate is being made; active: the domain opens
    the store (set once the certificate is ready, server/domainCertificates.ts, never by a check); error: see DomainError */
export type DomainState = "update" | "pending" | "found" | "active" | "error";

/** What is wrong in the "error" state. elsewhere: the CNAME (www's, or the sub-name's) names another address
    (`pointsTo`); other-server: the root's A or AAAA records are not Bastah's, or a sub-name has address records where its
    CNAME should be; www: the root is right and www has address records where its CNAME should be; moved: another store
    showed the domain is its */
export type DomainError = "elsewhere" | "other-server" | "www" | "moved";

/** What the last check saw at the name whose CNAME says which store it is (www of a root domain, or the sub-name):
    his own target (found), nothing (none), another name (elsewhere), or addresses with no CNAME (other-server) */
export type CnameState = "found" | "none" | "elsewhere" | "other-server";

/** Why a typed domain can't be used: nothing typed, not a domain's shape (a path, a port, spaces, symbols, or only an
    ending like com.jo), too long, one of Bastah's own addresses, or a name kept for tests and private networks (.local,
    .test, example.com) */
export type DomainProblem = "empty" | "shape" | "long" | "ours" | "reserved";

/* endings that never reach Bastah from the internet, or are kept for examples (RFC 2606, 6761, 6762) */
const RESERVED_ENDINGS = ["localhost", "local", "internal", "test", "invalid", "example", "onion", "arpa", "lan", "home", "corp"];
const RESERVED_ROOTS = ["example.com", "example.net", "example.org"];
/* Bastah's own addresses: the site's (components/siteAddress.ts), its final domain and the demo's */
const OURS = ["bastah.co", "bastah.store", "afaneh.dev", "dukkan.store"];
const under = (host: string, names: string[]) => names.some((d) => d !== "" && (host === d || host.endsWith(`.${d}`)));
const ourNames = () => [...OURS, SITE_HOST.replace(/:\d+$/, "").toLowerCase()];

/** A Host header that is not a merchant's domain: Bastah's own address, or this computer's or a container's (a name with
    no dot, an IP address). `base`: CUSTOM_DOMAIN_TARGET, a name under Bastah's that serves none of its pages. */
export function isBastahHost(hostHeader: string | null, base = ""): boolean {
  const host = (hostHeader ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (!host.includes(".") || /^[\d.]+$/.test(host) || host.startsWith("[")) return true;
  return under(host, ourNames()) && !under(host, [base]);
}

/** The request header middleware.ts puts on a visit at a merchant's own domain: that host. A visitor who writes it
    himself changes only the page he is given. */
export const STORE_HOST = "x-bastah-store-host";
/** The merchant's domain a page or an API is asked at, or null at Bastah's own address */
export const storeHostOf = (headers: Pick<Headers, "get">): string | null => {
  const v = headers.get(STORE_HOST) ?? "";
  return /^[a-z0-9.-]{4,253}$/.test(v) ? v : null;
};

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** A typed domain made into the form it is kept in (lower case, Arabic and other letters as punycode, "xn--..."), or why
    it can't be used. "https://" in front and a "/" or "." at the end are let go (pasted from a browser); anything else
    that is not a host name is refused, never guessed. The server also takes the www off a root domain and refuses a mere
    ending like com.jo (server/customDomains.ts storeDomain). `base`: CUSTOM_DOMAIN_TARGET, which is Bastah's own too. */
export function cleanDomain(raw: unknown, base = ""): { ok: true; host: string } | { ok: false; why: DomainProblem } {
  if (typeof raw !== "string") return { ok: false, why: "empty" };
  let s = raw.trim().toLowerCase();
  if (s.length > 300) return { ok: false, why: "long" };
  s = s.replace(/^https?:\/\//, "").replace(/\/$/, "").replace(/\.$/, "");
  if (!s) return { ok: false, why: "empty" };
  /* a path, a port, a sign-in part, a query, spaces or a backslash: not a host name */
  if (/[\/\\?#@:\s%*_]/.test(s)) return { ok: false, why: "shape" };
  let host: string;
  try {
    /* the browser's and Node's own rules turn Arabic (or any) letters into punycode, the form DNS uses */
    host = new URL(`http://${s}`).hostname;
  } catch {
    return { ok: false, why: "shape" };
  }
  host = host.replace(/\.$/, "");
  if (host.length > 253) return { ok: false, why: "long" };
  const labels = host.split(".");
  if (labels.length < 2 || labels.some((l) => !LABEL.test(l))) return { ok: false, why: labels.some((l) => l.length > 63) ? "long" : "shape" };
  const tld = labels[labels.length - 1];
  /* the ending is letters (or punycode), never a number: an IP address is not a domain */
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(tld)) return { ok: false, why: "shape" };
  if (RESERVED_ENDINGS.includes(tld) || RESERVED_ROOTS.some((r) => host === r || host.endsWith(`.${r}`))) return { ok: false, why: "reserved" };
  if (under(host, [...ourNames(), base.toLowerCase().replace(/\.$/, "")])) return { ok: false, why: "ours" };
  return { ok: true, host };
}

/** A punycode domain as people read it (xn--mgbh0fb.com as مثال.com), for showing only: what is kept and sent is the
    punycode one */
export function domainForPeople(host: string): string {
  if (!host.includes("xn--")) return host;
  try {
    /* the URL API only goes one way; the labels are shown as they are when the browser can't turn them back */
    return host
      .split(".")
      .map((l) => (l.startsWith("xn--") ? decodePunycode(l.slice(4)) ?? l : l))
      .join(".");
  } catch {
    return host;
  }
}

/* RFC 3492 decoding, for showing a punycode label in its own letters (there is no built-in for this side in browsers) */
function decodePunycode(input: string): string | null {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const out: number[] = [];
  let n = 128, i = 0, bias = 72;
  const d = input.lastIndexOf("-");
  for (let j = 0; j < Math.max(d, 0); j++) out.push(input.charCodeAt(j));
  const adapt = (delta: number, points: number, first: boolean) => {
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / points);
    let k = 0;
    while (delta > ((base - tMin) * tMax) >> 1) {
      delta = Math.floor(delta / (base - tMin));
      k += base;
    }
    return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let p = d > 0 ? d + 1 : 0; p < input.length; ) {
    const old = i;
    for (let w = 1, k = base; ; k += base) {
      if (p >= input.length) return null;
      const c = input.charCodeAt(p++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) return null;
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
      if (w > 1e9) return null;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/** What a page holds about his domain (GET /api/shop/domain): none connected, or the domain and where it stands */
export type DomainInfo = {
  domain: string;
  /* a root domain (example.com): www's CNAME (and an A record where Bastah has an address); false: a sub-name with one CNAME */
  root: boolean;
  /* the CNAME record he adds: its Name as registrars ask for it ("www", "shop") and its whole name, and the value that is
     his alone (null while CUSTOM_DOMAIN_TARGET is not set on the server) */
  cname: { name: string; host: string; target: string | null; state: CnameState | null };
  /* the last check found the root's A record right */
  rootOk: boolean;
  /* the host his store opens at (www.example.com for a root domain, unless the root points at Bastah itself) */
  opens: string;
  status: DomainState;
  problem: DomainError | null;
  /* what the CNAME names instead, with "elsewhere" (a host name, shown to him so he can fix it) */
  pointsTo: string | null;
  checkedAt: string | null;
  /* when a check found it is this store's, and by what: the CNAME (and A) records, or the TXT code */
  verifiedAt: string | null;
  proof: "cname" | "txt" | null;
  /* the TXT record he asked for, until it is used */
  txt: { name: string; host: string; value: string; expiresAt: string; expired: boolean } | null;
};
