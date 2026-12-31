import { drawnWith, type StoreVariant } from "@/components/storeVariant";
import { STORE_HOST } from "@/components/customDomain";
import { storeClock } from "@/components/publicStore";
import { freeStart } from "@/components/plans";
import { RATINGS_SHOWN } from "@/components/storefront/ratingRules";
import { db, queriesFailed } from "./db";
import { savedVersionsSql } from "./store/read";
import { shutSql } from "./planEnd";
import { planOf } from "./plans";
import { READ_KEYS } from "./publicStore";
import { settledHtml } from "./settledHtml";

/* A store's page, drawn once for the visitors who ask for the same one within half a minute. Drawing it took the whole
   server's one thread for 50 ms (a small store) to half a second (2,000 products), for every visitor, and it is the same
   page for all of them (components/storeVariant.ts: what a visit changes in it).

   What a store shows is still asked of the database at every visit: not the values, but the version of every row they come
   from (stateOf). The kept page is given only when each one is the row it was drawn from, so a new price, a sold product, a
   store closed or suspended shows on the next visit. The time in the page (publicStore.ts storeClock) is written in it as
   it is sent. A page is never kept past the minute it was drawn in, since prices change by the clock (timed discounts).

   Kept only when it was drawn with nothing wrong: the same versions before and after, no question to the database failed
   meanwhile, and the whole store in it (settledHtml.ts). Anything else, and any doubt, is a visit drawn for itself as
   before: the caller then goes on (app/api/store-page). The first visit to a page is too, so a store hardly anybody visits
   is never kept. */

const LIFE = 30_000;
const MINUTE = 60_000;
/* all the kept pages together (a small store's is about 120 KB, one with 2,000 products 1.2 MB) */
const MAX_BYTES = 32 * 1024 * 1024;
const MAX_ASKED = 5_000;

/* `before` and `after`: the page around its time */
type Kept = { state: string; until: number; before: Buffer; after: Buffer; headers: string; bytes: number };
/* by store and variant, the one used longest ago first */
const kept = new Map<string, Kept>();
let bytes = 0;
/* when each page was last asked for: the second time within LIFE it is worth keeping */
const asked = new Map<string, number>();
const drawing = new Map<string, Promise<Kept | null>>();
/* pages that turned out not to be keepable, and the versions they were drawn from: until then each visit is drawn once, for
   itself, not a second time in the hope of keeping it. A change in the store is tried again at once. */
const unkept = new Map<string, { state: string; until: number }>();
/* how long, when it may have been a bad moment only (a question to the database failed, the drawing took too long) */
const BAD_MOMENT = 2_000;

/* the version of a row: every change of it writes a new one (another transaction, or another place in the table) */
const version = (row: string) => `${row}.xmin::text || ${row}.ctid::text`;
const versions = (row: string, from: string, order: string) => `(SELECT string_agg(${version(row)}, ' ' ORDER BY ${order}) FROM ${from})`;

/** The versions of every row an open store's page is drawn from, and its account; null when it is not an open store.
    A new table or saved key read for the page (server/publicStore.ts, app/[slug]/page.tsx) goes here too: the tests
    (keptStorePages.pg.test.ts) fail on one that doesn't. */
export async function stateOf(slug: string): Promise<{ account: string; state: string } | null> {
  const { rows } = await (await db()).query(
    `SELECT s.account_id AS account, concat_ws('|', ${version("s")},
            ${savedVersionsSql("s.account_id", "$2", version("d"))}, 'settings',
            ${versions("p", "platform_settings p", "p.key")}, 'themes',
            ${versions("t", "catalog_themes t", "t.id")}, 'bought',
            ${versions("b", "theme_purchases b WHERE b.account_id = s.account_id", "b.id")}, 'recorded',
            (SELECT count(*) FROM start_seeds), 'courier',
            ${versions("c", "documents c WHERE c.account_id = s.account_id AND c.kind = 'courier_proof'", "c.id")}, 'returns',
            ${versions("r", "store_returns r WHERE r.account_id = s.account_id", "r.account_id")}, 'domain',
            ${versions("h", "store_domains h WHERE h.account_id = s.account_id", "h.account_id")}, 'ratings',
            (SELECT string_agg(v, ' ') FROM (SELECT ${version("g")} AS v FROM store_ratings g JOIN store_orders o ON o.id = g.order_id AND o.account_id = g.account_id AND o.status = 'delivered'
               WHERE g.account_id = s.account_id AND g.show_on_store AND g.text <> '' ORDER BY g.updated_at DESC LIMIT ${RATINGS_SHOWN}) shown)) AS state
       FROM shops s WHERE lower(s.slug) = $1 AND s.status <> 'suspended' AND s.published AND NOT ${shutSql("s")} LIMIT 1`,
    [slug, READ_KEYS],
  );
  return rows[0] ? { account: String(rows[0].account), state: String(rows[0].state) } : null;
}

const CLOCK = /(?<!\\)\\"clock\\":(\d{13})(?!\d)/g;
/* a part that failed as it was drawn, with the error's number (a part only the browser draws has none), or a loading screen */
const UNDONE = /<!--\$!--><template data-dgst="[^"B]|data-sf-skeleton=/;

async function draw(slug: string, v: StoreVariant, was: { account: string; state: string }): Promise<Kept | null> {
  const failed = queriesFailed();
  const from = Date.now();
  const r = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/${slug}${v.search}`, {
    /* (the mark that middleware.ts lets through to the page: PASSED) */
    headers: { ...drawnWith(v), "x-dukkan-store-checked": "1", ...(v.host ? { [STORE_HOST]: v.host } : {}) },
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(9_000),
  });
  const sent = await r.text();
  if (r.status !== 200 || !(r.headers.get("content-type") ?? "").startsWith("text/html") || r.headers.has("set-cookie")) return null;
  const html = UNDONE.test(sent) ? null : settledHtml(sent);
  if (html === null) return null;
  const clocks = [...html.matchAll(CLOCK)];
  if (clocks.length !== 1) return null;
  /* its free days to choose a plan may end within the minute: new orders pause at that moment (server/plans.ts) */
  const plan = await planOf(was.account);
  const ends = Date.parse(freeStart(plan.setting, plan.row, 0, from)?.endsAt ?? "");
  const until = Math.min(from + LIFE, (Math.floor(from / MINUTE) + 1) * MINUTE, ends > from ? ends : Infinity);
  const at = clocks[0].index + clocks[0][0].length - 13;
  const [before, after] = [Buffer.from(html.slice(0, at)), Buffer.from(html.slice(at + 13))];
  const headers: [string, string][] = [];
  r.headers.forEach((value, name) => {
    if (!/^(?:content-encoding|content-length|transfer-encoding|connection|keep-alive|date|etag|x-middleware-.*)$/i.test(name)) headers.push([name, value]);
  });
  const now = await stateOf(slug);
  if (now?.state !== was.state || queriesFailed() !== failed) return null;
  return { state: was.state, until, before, after, headers: JSON.stringify(headers), bytes: before.length + after.length + was.state.length * 2 + 1000 };
}

function keep(name: string, page: Kept): void {
  forget(name);
  kept.set(name, page);
  bytes += page.bytes;
  for (const [other] of kept) {
    if (bytes <= MAX_BYTES) break;
    forget(other);
  }
}
function giveUp(name: string, state: string, until: number): void {
  unkept.delete(name);
  unkept.set(name, { state, until });
  if (unkept.size > MAX_ASKED) for (const [oldest] of unkept) {
    unkept.delete(oldest);
    break;
  }
}
function forget(name: string): void {
  bytes -= kept.get(name)?.bytes ?? 0;
  kept.delete(name);
}

/* a database that can't answer in this time: the visit goes on to the page at once, as middleware.ts did for its check */
const SLOW = 1_500;
function soon<T>(answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error("slow database")), SLOW)));
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

/** The page of an open store for this visit, with the headers it is to have; null: draw it for this visit.
    Fails when the database can't say now what the store is. */
export async function keptStorePage(slug: string, v: StoreVariant): Promise<{ body: Buffer<ArrayBuffer>; headers: string } | null> {
  const name = JSON.stringify([slug, v.search, v.lang, v.phone, v.asks, v.host]);
  const now = await soon(stateOf(slug));
  if (!now) {
    forget(name);
    return null;
  }
  const at = Date.now();
  const again = at - (asked.get(name) ?? 0) < LIFE;
  asked.delete(name);
  asked.set(name, at);
  if (asked.size > MAX_ASKED) for (const [oldest] of asked) {
    asked.delete(oldest);
    break;
  }
  let page = kept.get(name) ?? null;
  if (page && (page.state !== now.state || page.until <= at)) {
    forget(name);
    page = null;
  }
  if (page) {
    /* used just now: the last to go */
    kept.delete(name);
    kept.set(name, page);
  } else {
    const not = unkept.get(name);
    if (!again || (not?.state === now.state && at < not.until)) return null;
    /* the visitors who ask meanwhile wait for the same drawing: it began with the versions they have now, or is newer */
    const one = `${name} ${now.state} ${Math.floor(at / MINUTE)}`;
    let made = drawing.get(one);
    if (!made) {
      const failed = queriesFailed();
      made = draw(slug, v, now)
        .then((p) => {
          if (p) keep(name, p);
          else giveUp(name, now.state, Date.now() + (queriesFailed() === failed ? LIFE : BAD_MOMENT));
          return p;
        })
        .catch((e) => {
          console.error("[kept store pages]", slug, e);
          giveUp(name, now.state, Date.now() + BAD_MOMENT);
          return null;
        })
        .finally(() => drawing.delete(one));
      drawing.set(one, made);
    }
    page = await made;
    if (!page) return null;
  }
  return { body: Buffer.concat([page.before, Buffer.from(String(storeClock())), page.after]), headers: page.headers };
}
