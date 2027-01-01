import { createSign } from "node:crypto";
import { pacificDay } from "@/components/jordanTime";

/* Google search's numbers for bastah.co, from the Search Console API, for Diwan > Website visitors: what people
   searched, how often Bastah was shown and clicked, at what position, which pages, countries and devices.

   Set up (docs/ON-LAUNCH.md "Google Search Console"): a Google Cloud service account with the Search Console API
   switched on, its JSON key in GOOGLE_SEARCH_CONSOLE_KEY, and its email added as a user of the bastah.co property in
   Search Console. GOOGLE_SEARCH_CONSOLE_SITE is the property (sc-domain:bastah.co when not set). Without a usable key
   the page says how to connect it.

   Read only (the webmasters.readonly scope). Google's dates are Pacific time, and its final numbers come about two days
   late: a period ends 3 days before today there. Answers are kept 6 hours in memory; they change once a day. */

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/webmasters/v3/sites";
const WAIT = 15_000;
const KEEP_MS = 6 * 60 * 60 * 1000;
export const SEARCH_LATE_DAYS = 3;

type Key = { email: string; pem: string };

function keyOf(): Key | null {
  const raw = process.env.GOOGLE_SEARCH_CONSOLE_KEY?.trim();
  if (!raw) return null;
  try {
    const k = JSON.parse(raw) as { client_email?: unknown; private_key?: unknown };
    const email = typeof k.client_email === "string" ? k.client_email.trim() : "";
    const pem = typeof k.private_key === "string" ? k.private_key.replace(/\\n/g, "\n") : "";
    return email && pem.includes("PRIVATE KEY") ? { email, pem } : null;
  } catch {
    return null;
  }
}

export const searchConsoleSite = (): string => process.env.GOOGLE_SEARCH_CONSOLE_SITE?.trim() || "sc-domain:bastah.co";
export const searchConsoleReady = (): boolean => keyOf() !== null;

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** The signed request for a token (RS256), good for an hour. */
export function tokenAsk(key: Key, nowSec: number): string {
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: key.email, scope: SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }));
  const sign = createSign("RSA-SHA256");
  sign.update(`${head}.${claims}`);
  return `${head}.${claims}.${b64url(sign.sign(key.pem))}`;
}

class Refused extends Error {
  constructor(
    readonly status: number,
    said: string,
  ) {
    super(said);
  }
}

let token: { value: string; until: number; email: string } | null = null;
let asking: Promise<string> | null = null;

/* one token for the seven questions asked at once: a second caller waits for the sign-in already under way */
function tokenFor(key: Key): Promise<string> {
  if (token && token.email === key.email && token.until > Date.now()) return Promise.resolve(token.value);
  asking ??= signIn(key).finally(() => {
    asking = null;
  });
  return asking;
}

async function signIn(key: Key): Promise<string> {
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(WAIT),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: tokenAsk(key, Math.floor(Date.now() / 1000)) }),
  });
  const data = (await r.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown; error_description?: unknown } | null;
  if (!r.ok || typeof data?.access_token !== "string") throw new Refused(r.status === 200 ? 502 : r.status, `sign-in ${r.status} ${String(data?.error_description ?? "").slice(0, 200)}`.trim());
  const life = typeof data.expires_in === "number" && data.expires_in > 120 ? data.expires_in : 3600;
  token = { value: data.access_token, until: Date.now() + (life - 300) * 1000, email: key.email };
  return token.value;
}

type GRow = { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number };
type Ask = { startDate: string; endDate: string; dimensions?: string[]; rowLimit?: number };

async function query(key: Key, ask: Ask): Promise<GRow[]> {
  const r = await fetch(`${API}/${encodeURIComponent(searchConsoleSite())}/searchAnalytics/query`, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(WAIT),
    headers: { Authorization: `Bearer ${await tokenFor(key)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "web", dataState: "final", ...ask }),
  });
  const data = (await r.json().catch(() => null)) as { rows?: GRow[]; error?: { message?: unknown } } | null;
  if (!r.ok) throw new Refused(r.status, `${r.status} ${String(data?.error?.message ?? "").slice(0, 200)}`.trim());
  return Array.isArray(data?.rows) ? data.rows : [];
}

export type SearchTotals = { clicks: number; impressions: number; ctr: number; position: number };
export type SearchRow = SearchTotals & { key: string };
export type SearchReport =
  | { ready: false }
  | { ready: true; problem: "access" | "busy"; said: string }
  | {
      ready: true;
      problem: null;
      from: string;
      to: string;
      totals: SearchTotals;
      before: SearchTotals;
      daily: { day: string; clicks: number; impressions: number }[];
      queries: SearchRow[];
      pages: SearchRow[];
      countries: SearchRow[];
      devices: SearchRow[];
    };

const NONE: SearchTotals = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function totalsOf(r: GRow | undefined): SearchTotals {
  if (!r) return NONE;
  return { clicks: num(r.clicks), impressions: num(r.impressions), ctr: round(num(r.ctr) * 100, 1), position: round(num(r.position), 1) };
}
const rowOf = (r: GRow): SearchRow => ({ key: String(r.keys?.[0] ?? ""), ...totalsOf(r) });

/** A page's address as Diwan shows it: its path on bastah.co, or the whole address for another host. */
export function searchPath(url: string): string {
  try {
    const u = new URL(url);
    return /(^|\.)bastah\.co$/.test(u.hostname) ? u.pathname + u.search || "/" : url;
  } catch {
    return url;
  }
}

const kept = new Map<number, { at: number; report: SearchReport }>();

/** Google search's numbers for the last `days` days it has final numbers for, against the days before. Never throws. */
export async function searchReport(days: number, now = new Date()): Promise<SearchReport> {
  const key = keyOf();
  if (!key) return { ready: false };
  const hit = kept.get(days);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.report;
  const to = pacificDay(now, SEARCH_LATE_DAYS);
  const from = pacificDay(now, SEARCH_LATE_DAYS + days - 1);
  const beforeTo = pacificDay(now, SEARCH_LATE_DAYS + days);
  const beforeFrom = pacificDay(now, SEARCH_LATE_DAYS + 2 * days - 1);
  const span = { startDate: from, endDate: to };
  try {
    const [totals, before, daily, queries, pages, countries, devices] = await Promise.all([
      query(key, span),
      query(key, { startDate: beforeFrom, endDate: beforeTo }),
      query(key, { ...span, dimensions: ["date"], rowLimit: 500 }),
      query(key, { ...span, dimensions: ["query"], rowLimit: 50 }),
      query(key, { ...span, dimensions: ["page"], rowLimit: 50 }),
      query(key, { ...span, dimensions: ["country"], rowLimit: 15 }),
      query(key, { ...span, dimensions: ["device"], rowLimit: 5 }),
    ]);
    const report: SearchReport = {
      ready: true,
      problem: null,
      from,
      to,
      totals: totalsOf(totals[0]),
      before: totalsOf(before[0]),
      daily: daily.map((r) => ({ day: String(r.keys?.[0] ?? ""), clicks: num(r.clicks), impressions: num(r.impressions) })),
      queries: queries.map(rowOf),
      pages: pages.map((r) => ({ ...rowOf(r), key: searchPath(String(r.keys?.[0] ?? "")) })),
      countries: countries.map(rowOf),
      devices: devices.map((r) => ({ ...rowOf(r), key: String(r.keys?.[0] ?? "").toLowerCase() })),
    };
    kept.set(days, { at: Date.now(), report });
    return report;
  } catch (e) {
    const refused = e instanceof Refused ? e : null;
    if (refused && [400, 401, 403, 404].includes(refused.status)) token = null;
    const access = !!refused && [400, 401, 403, 404].includes(refused.status);
    return { ready: true, problem: access ? "access" : "busy", said: refused ? refused.message : (e as Error)?.name === "TimeoutError" ? "no answer in 15 s" : "Google could not be reached" };
  }
}

/** For tests: forget the kept answers and token. */
export function forgetSearchConsole(): void {
  kept.clear();
  token = null;
}
