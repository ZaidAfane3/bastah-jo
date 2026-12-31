/* Visitors of Bastah's own website (the landing page, solutions, pricing, blog...; never a store), for Diwan > Website
   visitors. The page tells the server (components/site/siteVisit.ts, app/api/public/site/visit); this keeps nothing that
   names a visitor: no IP address, no browser name, no full address. A visitor is a keyed fingerprint of the address and
   browser that changes every day, so the same person is two visitors on two days and can't be followed. */
import type { NextRequest } from "next/server";
import { sitePageOf } from "@/components/site/sitePages";
import {
  CLICKS_PER_VIEW, HEAT_POINTS, SITE_DAYS_KEPT, SITE_DEVICES, deviceOfWidth, isStartFree,
  type SiteDevice, type SiteSource,
} from "@/components/site/siteVisitRules";
import { storeToday } from "@/components/jordanTime";
import { visitorIp } from "./auth";
import { blind } from "./crypto";
import { db } from "./db";
import { jordanDate } from "./jordanSql";

/** A visit: no page opened by this visitor for 30 minutes before */
const VISIT_GAP_MINUTES = 30;

const visitorKey = (req: NextRequest, now = new Date()) =>
  blind(`site|${visitorIp(req)}|${(req.headers.get("user-agent") ?? "").slice(0, 400)}|${storeToday(now)}`).slice(0, 16);

/* ---------------- where a visit came from ---------------- */

const SOURCE_WORDS: [SiteSource, RegExp][] = [
  ["chatgpt", /chatgpt|openai/],
  ["perplexity", /perplexity/],
  ["claude", /claude|anthropic/],
  ["gemini", /gemini|bard/],
  ["copilot", /copilot/],
  ["whatsapp", /whatsapp|^wa$|^wa[._-]/],
  ["instagram", /instagram|^ig$|^ig[._-]/],
  ["facebook", /facebook|^fb$|^fb[._-]|messenger/],
  ["tiktok", /tiktok/],
  ["linkedin", /linkedin/],
  ["youtube", /youtube/],
  ["x", /twitter|^x$|^x\.com$/],
  ["bing", /bing/],
  ["google", /google/],
  ["email", /^e-?mail|newsletter/],
];
const SOURCE_SITES: [SiteSource, RegExp][] = [
  ["chatgpt", /(^|\.)(chatgpt\.com|openai\.com)$/],
  ["perplexity", /(^|\.)perplexity\.ai$/],
  ["claude", /(^|\.)claude\.ai$/],
  ["gemini", /(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$/],
  ["copilot", /(^|\.)copilot\.microsoft\.com$/],
  ["whatsapp", /(^|\.)(whatsapp\.com|whatsapp\.net|wa\.me)$/],
  ["instagram", /(^|\.)instagram\.com$/],
  ["facebook", /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/],
  ["tiktok", /(^|\.)tiktok\.com$/],
  ["linkedin", /(^|\.)(linkedin\.com|lnkd\.in)$/],
  ["youtube", /(^|\.)(youtube\.com|youtu\.be)$/],
  ["x", /(^|\.)(x\.com|twitter\.com|t\.co)$/],
  ["bing", /(^|\.)bing\.com$/],
  ["google", /(^|\.)google\.[a-z.]+$/],
];

/** One word for where a visit came from: the link's labels first (utm_medium email, then utm_source), else the name of
    the site the visitor came from (only its name is sent, never its page), else "direct" */
export function siteSource(ref: unknown, utm: unknown, medium?: unknown): SiteSource {
  if (typeof medium === "string" && /^e-?mail$/i.test(medium.trim())) return "email";
  const u = typeof utm === "string" ? utm.trim().toLowerCase().slice(0, 40) : "";
  if (u) return SOURCE_WORDS.find(([, re]) => re.test(u))?.[0] ?? "other";
  const host = typeof ref === "string" ? ref.trim().toLowerCase().slice(0, 100) : "";
  if (!host) return "direct";
  if (!/^[a-z0-9.-]+$/.test(host)) return "other";
  return SOURCE_SITES.find(([, re]) => re.test(host))?.[0] ?? "other";
}

const KEY = /^[A-Za-z0-9_-]{16,40}$/;
const num = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : null;

/** The page as it is counted: its Arabic address (an English page counts with its Arabic twin, its language apart) */
function pageOf(path: unknown): { page: string; lang: "ar" | "en" } | null {
  if (typeof path !== "string" || path.length > 120) return null;
  const clean = path.split(/[?#]/)[0] || "/";
  const page = sitePageOf(clean);
  if (!page) return null;
  return { page, lang: clean === "/en" || clean.startsWith("/en/") ? "en" : "ar" };
}

/* ---------------- recording ---------------- */

/** A page of the website opened: body { view, path, w, ref?, utm?, medium? }. False when nothing was kept. */
export async function recordSiteView(req: NextRequest, body: Record<string, unknown>): Promise<boolean> {
  const where = pageOf(body.path);
  const w = num(body.w, 200, 10000);
  if (!where || !w || typeof body.view !== "string" || !KEY.test(body.view)) return false;
  const pool = await db();
  const visitor = visitorKey(req);
  /* a new visit unless this visitor opened a page in the last half hour; ON CONFLICT: the same page view sent twice */
  await pool.query(
    `INSERT INTO site_views (view_key, visitor, page, lang, source, device, new_visit)
     SELECT $1, $2, $3, $4, $5, $6,
            NOT EXISTS (SELECT 1 FROM site_views WHERE visitor = $2 AND at > now() - make_interval(mins => $7::int))
     ON CONFLICT (view_key) DO NOTHING`,
    [body.view, visitor, where.page, where.lang, siteSource(body.ref, body.utm, body.medium), deviceOfWidth(w), VISIT_GAP_MINUTES],
  );
  forgetOldSoon();
  return true;
}

/** The page is closing: body { view, depth, w, clicks: [{ x, y, t }] }. Adds how far down it was read to its view, and
    its clicks for the heat map. Only for a view opened in the last 12 hours. */
export async function recordSiteLeave(body: Record<string, unknown>): Promise<boolean> {
  if (typeof body.view !== "string" || !KEY.test(body.view)) return false;
  const pool = await db();
  const depth = num(body.depth, 0, 100);
  const w = num(body.w, 200, 4000);
  const { rows } = await pool.query(
    `UPDATE site_views SET depth = GREATEST(depth, $2::smallint)
      WHERE view_key = $1 AND at > now() - interval '12 hours'
      RETURNING page, lang, device`,
    [body.view, depth ?? 0],
  );
  const v = rows[0] as { page: string; lang: string; device: SiteDevice } | undefined;
  if (!v || !w || !Array.isArray(body.clicks) || !body.clicks.length) return !!v;
  const clicks = body.clicks.slice(0, CLICKS_PER_VIEW).flatMap((c) => {
    if (!c || typeof c !== "object") return [];
    const o = c as Record<string, unknown>;
    const x = num(o.x, 0, 1000);
    const y = num(o.y, 0, 200000);
    if (x === null || y === null) return [];
    return [{ x, y, t: typeof o.t === "string" ? o.t.slice(0, 60) : "" }];
  });
  if (!clicks.length) return true;
  /* the page sends each click once: a page hidden and shown again sends only the clicks made since */
  await pool.query(
    `INSERT INTO site_clicks (page, lang, device, x, y, width, target)
     SELECT $1, $2, $3, c.x, c.y, $4, c.t FROM jsonb_to_recordset($5::jsonb) AS c(x int, y int, t text)`,
    [v.page, v.lang, v.device, w, JSON.stringify(clicks)],
  );
  return true;
}

/* rows older than SITE_DAYS_KEPT go, at most once an hour */
const g = globalThis as unknown as { bastahSiteForget?: number };
function forgetOldSoon() {
  const now = Date.now();
  if (g.bastahSiteForget && now - g.bastahSiteForget < 60 * 60_000) return;
  g.bastahSiteForget = now;
  void (async () => {
    const pool = await db();
    await pool.query(`DELETE FROM site_views WHERE at < now() - make_interval(days => $1::int)`, [SITE_DAYS_KEPT]);
    await pool.query(`DELETE FROM site_clicks WHERE at < now() - make_interval(days => $1::int)`, [SITE_DAYS_KEPT]);
  })().catch((e) => console.error("[site visits] forget", e));
}

/* ---------------- reading, for Diwan ---------------- */

export type SiteTotals = { visitors: number; visits: number; views: number; depth: number; startFree: number; signups: number };
export type SiteStats = {
  days: number;
  totals: SiteTotals;
  before: SiteTotals;
  daily: { day: string; visitors: number; views: number }[];
  pages: { page: string; views: number; visitors: number; depth: number; startFree: number; clicks: number }[];
  sources: { key: string; n: number }[];
  devices: { key: string; n: number }[];
  langs: { key: string; n: number }[];
  targets: { target: string; n: number }[];
};

/* visitors: each day's different visitors added up (a visitor key lasts one day) */
async function totalsOf(from: number, to: number): Promise<SiteTotals> {
  const pool = await db();
  const range = `at > now() - make_interval(days => $1::int) AND at <= now() - make_interval(days => $2::int)`;
  const [v, c, s] = await Promise.all([
    pool.query(
      `SELECT count(*)::int AS views, count(*) FILTER (WHERE new_visit)::int AS visits,
              COALESCE(round(avg(depth)), 0)::int AS depth,
              (SELECT COALESCE(sum(n), 0)::int FROM (SELECT count(DISTINCT visitor) AS n FROM site_views WHERE ${range} GROUP BY ${jordanDate("at")}) d) AS visitors
         FROM site_views WHERE ${range}`,
      [from, to],
    ),
    pool.query(`SELECT target, count(*)::int AS n FROM site_clicks WHERE ${range} AND target LIKE '/%signup%' GROUP BY 1`, [from, to]),
    pool.query(`SELECT count(*)::int AS n FROM shops WHERE created_at > now() - make_interval(days => $1::int) AND created_at <= now() - make_interval(days => $2::int)`, [from, to]),
  ]);
  const r = v.rows[0] ?? {};
  return {
    visitors: Number(r.visitors ?? 0),
    visits: Number(r.visits ?? 0),
    views: Number(r.views ?? 0),
    depth: Number(r.depth ?? 0),
    startFree: c.rows.filter((x) => isStartFree(x.target)).reduce((a, x) => a + Number(x.n), 0),
    signups: Number(s.rows[0]?.n ?? 0),
  };
}

/** The website's numbers for the last `days` days, and the same for the days before them (to compare) */
export async function siteStats(days: number): Promise<SiteStats> {
  const pool = await db();
  const range = `at > now() - make_interval(days => $1::int)`;
  const [totals, before, daily, pages, clicks, sources, devices, langs, targets] = await Promise.all([
    totalsOf(days, 0),
    totalsOf(days * 2, days),
    pool.query(
      `SELECT ${jordanDate("at")}::text AS day, count(DISTINCT visitor)::int AS visitors, count(*)::int AS views
         FROM site_views WHERE ${range} GROUP BY 1 ORDER BY 1`,
      [days],
    ),
    pool.query(
      `SELECT page, count(*)::int AS views, COALESCE(round(avg(depth)), 0)::int AS depth,
              count(DISTINCT (visitor, ${jordanDate("at")}))::int AS visitors
         FROM site_views WHERE ${range} GROUP BY page ORDER BY views DESC, page LIMIT 60`,
      [days],
    ),
    pool.query(`SELECT page, target, count(*)::int AS n FROM site_clicks WHERE ${range} GROUP BY 1, 2`, [days]),
    pool.query(`SELECT source AS key, count(*)::int AS n FROM site_views WHERE ${range} AND new_visit GROUP BY 1 ORDER BY 2 DESC`, [days]),
    pool.query(`SELECT device AS key, count(*)::int AS n FROM site_views WHERE ${range} AND new_visit GROUP BY 1 ORDER BY 2 DESC`, [days]),
    pool.query(`SELECT lang AS key, count(*)::int AS n FROM site_views WHERE ${range} GROUP BY 1 ORDER BY 2 DESC`, [days]),
    pool.query(`SELECT target, count(*)::int AS n FROM site_clicks WHERE ${range} AND target <> '' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 20`, [days]),
  ]);
  const clickRows = clicks.rows as { page: string; target: string; n: number }[];
  return {
    days,
    totals,
    before,
    daily: daily.rows,
    pages: pages.rows.map((p) => {
      const mine = clickRows.filter((c) => c.page === p.page);
      return {
        ...p,
        clicks: mine.reduce((a, c) => a + Number(c.n), 0),
        startFree: mine.filter((c) => isStartFree(c.target)).reduce((a, c) => a + Number(c.n), 0),
      };
    }),
    sources: sources.rows,
    devices: devices.rows,
    langs: langs.rows,
    targets: targets.rows,
  };
}

/** The clicks on one page from one kind of device, for its heat map: the newest HEAT_POINTS */
export async function siteClicks(page: string, device: SiteDevice, days: number, lang: "ar" | "en"): Promise<{ points: { x: number; y: number; w: number }[]; total: number }> {
  if (!SITE_DEVICES.includes(device) || !sitePageOf(page)) return { points: [], total: 0 };
  const pool = await db();
  const args = [page, device, days, lang];
  const where = `page = $1 AND device = $2 AND at > now() - make_interval(days => $3::int) AND lang = $4`;
  const [p, n] = await Promise.all([
    pool.query(`SELECT x, y, width AS w FROM site_clicks WHERE ${where} ORDER BY at DESC LIMIT ${HEAT_POINTS}`, args),
    pool.query(`SELECT count(*)::int AS n FROM site_clicks WHERE ${where}`, args),
  ]);
  return { points: p.rows, total: Number(n.rows[0]?.n ?? 0) };
}
