import { NextResponse } from "next/server";
import { mediaIdsIn, mediaUrl } from "@/components/mediaRules";
import { type PhotoAiInfo, type PhotoAiSetting, type PhotoEdit, type PhotoStyle } from "@/components/photoAi";
import { open, openBytes, seal, sealBytes } from "./crypto";
import { db } from "./db";
import { jordanStart } from "./jordanSql";
import { mediaInfo, type MediaProblem, putMedia, readMedia, storageFull } from "./media";
import { creditLine, creditsOf } from "./photoCredits";
import { askPhotoModel, photoModelReady, photoPrompt } from "./photoModel";
import { planOf } from "./plans";
import { readSetting, type Reader } from "./settings";
import { cliqOf } from "./themePay";
import { inTransaction } from "./tickets";
import { untilDone } from "./untilDone";

/* «حسّن الصورة» / "Improve photo" (components/photoAi.ts). A press takes one of the month's photos and answers at once with
   the new photo's id; the photo itself is made after that, and the page asks until it is there. So a phone that sleeps or
   a page that is closed loses nothing: it is waiting for him when he comes back.

   The count is the rows themselves: every photo made this month in Jordan's time (one that failed is not one), under one
   lock, so two presses at the same moment can't pass a limit together, his or Bastah's.

   The free photos go first: his plan's, while Bastah has some left. After them each photo uses one of the credits he
   bought (server/photoCredits.ts), which count in neither limit; one that fails gives its credit back. */

/** The longest side of a photo kept, and how it is kept: as components/media.ts keeps the ones he uploads (mediaRules.ts) */
const SIDE = 1_600;
const WEBP = 82;
/* the most points of a picture that is opened at all */
const PIXELS = 40_000_000;
/* a photo of the kinds that can be sent, still and readable: a moving WebP is one photo to the store, and many to a model */
const KINDS = ["image/jpeg", "image/png", "image/webp"];
/** One still "running" after this long was cut off by a restart of the server: it failed */
const STALE = "interval '5 minutes'";

const FREE = `created_at >= ${jordanStart("month")} AND status <> 'failed' AND NOT paid`;

/** The photos still being made that failed (`which`: SQL about its row), and the credit each one used back in its store: both or
    neither (`c`: a connection inside a transaction). A photo fails once, so its credit comes back once. */
async function endFailed(c: Reader, which: string, params: unknown[], problem: string, cost: number | null = null): Promise<void> {
  const { rows } = await c.query(
    `UPDATE photo_edits SET status = 'failed', problem = $${params.length + 1}, cost = $${params.length + 2}::numeric, done_at = now()
      WHERE id IN (SELECT id FROM photo_edits WHERE status = 'running' AND ${which} ORDER BY id FOR UPDATE) RETURNING id, account_id, paid`,
    [...params, problem, cost],
  );
  for (const r of rows) if (r.paid) await creditLine(c, { account: String(r.account_id), kind: "returned", amount: 1, edit: String(r.id) });
}
const OLD = `created_at < now() - ${STALE}`;
const endStale = (c: Reader) => endFailed(c, OLD, [], "stopped");
/* asked by every read, so nothing is locked while there is none */
async function stopStale(): Promise<void> {
  if ((await (await db()).query(`SELECT 1 FROM photo_edits WHERE status = 'running' AND ${OLD} LIMIT 1`)).rows.length) await inTransaction(endStale);
}

const editOf = (r: Record<string, unknown>): PhotoEdit => ({ id: String(r.id), photo: mediaUrl(String(r.photo)), style: r.style as PhotoStyle, status: r.status as PhotoEdit["status"], ...(String(r.problem ?? "").startsWith("refused:") ? { refused: true } : {}) });

/** Whether merchants have it now: Diwan's switch, and the server's key */
export const photoAiOn = (s: PhotoAiSetting): boolean => s.on && photoModelReady();

const usedBy = async (accountId: string, q: Reader): Promise<number> => Number((await q.query(`SELECT count(*)::int AS n FROM photo_edits WHERE account_id = $1 AND ${FREE}`, [accountId])).rows[0].n);
const usedByAll = async (q: Reader): Promise<number> => Number((await q.query(`SELECT count(*)::int AS n FROM photo_edits WHERE ${FREE}`, [])).rows[0].n);

/** His plan's free photos this month: how many, and how many he made. A photo that failed is not one. */
export async function freePhotos(accountId: string, s: PhotoAiSetting, q: Reader): Promise<{ limit: number; used: number }> {
  await stopStale();
  return { limit: s.limits[(await planOf(accountId, q)).plan], used: await usedBy(accountId, q) };
}

/** What the product editor shows */
export async function photoAiInfo(accountId: string): Promise<PhotoAiInfo> {
  const pool = await db();
  const s = await readSetting("photo_ai", pool);
  if (!photoAiOn(s)) return { on: false };
  const [free, all, credits, paying, cliq, me, last] = await Promise.all([
    freePhotos(accountId, s, pool),
    usedByAll(pool),
    creditsOf(accountId, pool),
    pool.query(`SELECT 1 FROM photo_credit_requests WHERE account_id = $1 AND status = 'waiting'`, [accountId]),
    cliqOf(pool),
    pool.query(`SELECT photo_ai_accepted_at AS at FROM accounts WHERE id = $1`, [accountId]),
    /* the last one of each photo: after "Try again" the one before it is behind him, unless the new one failed. Another
       photo's stays his to answer, for as long as its picture is kept. */
    pool.query(
      `SELECT id, photo, style, status FROM (SELECT DISTINCT ON (photo) id, photo, style, status, picture IS NOT NULL AS kept FROM photo_edits WHERE account_id = $1 AND status <> 'failed' ORDER BY photo, id DESC) l
        WHERE status = 'running' OR (status = 'done' AND kept)`,
      [accountId],
    ),
  ]);
  /* none for anyone (Bastah's total is 0 in Diwan), or none for his plan and he has no credits and can't buy any (Bastah's
     CliQ name is not set): no button, unless one he made before still waits for him */
  const his = free.limit > 0 || credits > 0 || paying.rows.length > 0 || !!cliq.cliq;
  if ((s.total === 0 || !his) && !last.rows.length) return { on: false };
  return { on: true, ...free, full: all >= s.total, credits, paying: paying.rows.length > 0, accepted: !!me.rows[0]?.at, keepDays: s.keepDays, open: last.rows.map(editOf) };
}

export type PhotoAsked =
  | { result: "ok"; edit: PhotoEdit }
  /** one is being made already: that one (a double press meets it) */
  | { result: "busy"; edit: PhotoEdit }
  | { result: "off" | "invalid" | "accept" | "limit" | "full" };

/** Whether a picture can be opened and doesn't move */
async function still(bytes: Buffer | null): Promise<boolean> {
  if (!bytes) return false;
  const { default: sharp } = await import("sharp");
  return sharp(bytes, { limitInputPixels: PIXELS })
    .metadata()
    .then((m) => (m.pages ?? 1) === 1 && m.width * m.height <= PIXELS)
    .catch(() => false);
}

/** "Make the photo": counts it, then makes it in the background. `photo`: the address of one of his own pictures;
    `accept`: he accepts PHOTO_ACCEPT with this press (its date is kept the first time). `done`: only for the tests. */
export async function askPhoto(accountId: string, ask: { photo: string; style: PhotoStyle; accept: boolean; product: { id: string | null; name: string } }): Promise<PhotoAsked & { done?: Promise<void> }> {
  const pool = await db();
  const ids = mediaIdsIn(ask.photo);
  /* only a picture of his own store, whichever address he sends */
  const file = ids.length === 1 && ask.photo === mediaUrl(ids[0]) ? await mediaInfo(pool, ids[0]) : null;
  if (!file || file.accountId !== accountId || !KINDS.includes(file.mime)) return { result: "invalid" };
  if (!(await still(await readMedia(pool, file)))) return { result: "invalid" };
  const prompt = photoPrompt(ask.style);
  const got = await inTransaction(async (c): Promise<PhotoAsked & { model?: string }> => {
    await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('photo-ai', 0))`);
    const s = await readSetting("photo_ai", c);
    if (!photoAiOn(s)) return { result: "off" };
    await endStale(c);
    const going = (await c.query(`SELECT id, photo, style, status FROM photo_edits WHERE account_id = $1 AND status = 'running'`, [accountId])).rows[0];
    if (going) return { result: "busy", edit: editOf(going) };
    if (ask.accept) await c.query(`UPDATE accounts SET photo_ai_accepted_at = now() WHERE id = $1 AND photo_ai_accepted_at IS NULL`, [accountId]);
    if (!(await c.query(`SELECT 1 FROM accounts WHERE id = $1 AND photo_ai_accepted_at IS NOT NULL`, [accountId])).rows.length) return { result: "accept" };
    /* a free one while there is one, else one of his credits */
    const over = (await usedBy(accountId, c)) >= s.limits[(await planOf(accountId, c)).plan] ? "limit" : (await usedByAll(c)) >= s.total ? "full" : null;
    /* a total of 0: Bastah makes none for anyone now */
    if (over && (s.total === 0 || (await creditsOf(accountId, c)) < 1)) return { result: over };
    const { rows } = await c.query(
      `INSERT INTO photo_edits (account_id, photo, product_id, product_name, style, prompt, model, keep_days, paid) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, photo, style, status`,
      [accountId, file.id, ask.product.id, ask.product.name ? seal(ask.product.name) : "", ask.style, prompt, s.model, s.keepDays, over !== null],
    );
    if (over && !(await creditLine(c, { account: accountId, kind: "used", amount: -1, edit: String(rows[0].id) }))) throw new Error("the credit just counted is gone");
    return { result: "ok", edit: editOf(rows[0]), model: s.model };
  });
  if (got.result !== "ok") return got;
  const { model, ...said } = got;
  const done = make(got.edit.id, file, model!, prompt).catch((e) => {
    console.error("[photo-ai]", got.edit.id, e);
    return fail(got.edit.id, "answer", "Bastah could not finish it").catch(() => {});
  });
  /* a server asked to stop waits for it as long as it can: the service is paid for it all the same */
  untilDone(done);
  return { ...said, done };
}

/* a failure gives the photo back: it is not counted, and the credit it used returns. Only while it is running: one given
   up on already stays so. `cost`: what the service took all the same, for staff to see. */
async function fail(id: string, problem: string, said: string, cost: number | null = null): Promise<void> {
  console.warn(`[photo-ai] ${id} failed: ${problem} (${said})`);
  await inTransaction((c) => endFailed(c, "id = $1", [id], `${problem}: ${said}`.slice(0, 400), cost));
}

async function make(id: string, file: { id: string; backend: string }, model: string, prompt: string): Promise<void> {
  const pool = await db();
  const { default: sharp } = await import("sharp");
  const bytes = await readMedia(pool, file);
  if (!bytes) return fail(id, "photo", "the photo is not there any more");
  /* drawn again: turned the way it is seen, on white, without its place, device or any other hidden data */
  const sent = await (async () => {
    const pic = sharp(bytes, { limitInputPixels: PIXELS });
    if (((await pic.metadata()).pages ?? 1) > 1) return null;
    return pic.rotate().resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true }).flatten({ background: "white" }).jpeg({ quality: 92 }).toBuffer({ resolveWithObject: true });
  })().catch(() => null);
  if (!sent) return fail(id, "photo", "the photo could not be read, or it moves");
  const made = await askPhotoModel({ model, prompt, jpeg: sent.data, width: sent.info.width, height: sent.info.height });
  if ("problem" in made) return fail(id, made.problem, made.said, made.cost);
  const webp = await sharp(made.picture, { limitInputPixels: PIXELS }).rotate().resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true }).webp({ quality: WEBP }).toBuffer().catch(() => null);
  if (!webp) return fail(id, "answer", "the answer is not a picture", made.cost);
  if (await storageFull(pool, webp.length)) return fail(id, "answer", "Bastah has no room for files", made.cost);
  await pool.query(`UPDATE photo_edits SET status = 'done', picture = $2, cost = $3, done_at = now() WHERE id = $1 AND status = 'running'`, [id, sealBytes(webp), made.cost]);
}

/** One of his own, or null */
export async function photoEdit(accountId: string, id: string): Promise<PhotoEdit | null> {
  await stopStale();
  const { rows } = await (await db()).query(`SELECT id, photo, style, status, problem FROM photo_edits WHERE id = $1 AND account_id = $2`, [id, accountId]);
  return rows[0] ? editOf(rows[0]) : null;
}

/** "Use": the new photo becomes a file of his store, like one he uploads, and its address is given; the original stays.
    Asked twice, the same file. "gone": it isn't there to use (given up, failed or its days are over). */
export async function usePhoto(accountId: string, id: string): Promise<{ result: "ok"; url: string } | { result: "gone" | MediaProblem }> {
  const pool = await db();
  const r = (await pool.query(`SELECT status, picture, result_id FROM photo_edits WHERE id = $1 AND account_id = $2`, [id, accountId])).rows[0];
  if (!r) return { result: "gone" };
  if (r.status === "used" && r.result_id) return { result: "ok", url: mediaUrl(r.result_id) };
  const bytes = r.status === "done" ? openBytes(r.picture) : null;
  if (!bytes) return { result: "gone" };
  const kept = await putMedia(pool, accountId, "product", bytes);
  if (!kept.ok) return { result: kept.problem };
  await pool.query(`UPDATE photo_edits SET status = 'used', result_id = $3, picture = NULL WHERE id = $1 AND account_id = $2 AND status IN ('done', 'used')`, [id, accountId, kept.id]);
  return { result: "ok", url: kept.url };
}

/** "Cancel" on a new photo: it isn't offered again. It still counts, and staff see it until its days are over. */
export async function dropPhoto(accountId: string, id: string): Promise<void> {
  await (await db()).query(`UPDATE photo_edits SET status = 'dropped' WHERE id = $1 AND account_id = $2 AND status = 'done'`, [id, accountId]);
}

/** The pictures nobody used go once their days are over; the rows stay. Once a day (server/endedRows.ts). The days he was
    told before he made it (keep_days), or fewer when Diwan has fewer now: never more. */
export async function clearOldPhotos(q: Reader): Promise<void> {
  const { keepDays } = await readSetting("photo_ai", q);
  await q.query(`UPDATE photo_edits SET picture = NULL WHERE picture IS NOT NULL AND created_at < now() - make_interval(days => LEAST(COALESCE(keep_days, $1::int), $1::int))`, [keepDays]);
}

/* ---------------- the pictures, for their two readers ---------------- */

/* never on a public address, and kept nowhere on the way: only the store's own merchant, and Diwan's staff */
const PRIVATE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-origin" };
const none = () => NextResponse.json({ result: "none" }, { status: 404, headers: { "Cache-Control": "no-store" } });

/** One picture of a row: the new photo, or the one it was made from (while the store still has it). `accountId`: only of
    this store; null: staff. */
export async function sendPhoto(id: string, accountId: string | null, which: "original" | "result"): Promise<NextResponse> {
  const pool = await db();
  const r = (await pool.query(`SELECT account_id, photo, result_id, ${which === "result" ? "picture" : "NULL AS picture"} FROM photo_edits WHERE id = $1`, [id])).rows[0];
  if (!r || (accountId !== null && String(r.account_id) !== accountId)) return none();
  const own = openBytes(r.picture);
  if (own) return new NextResponse(new Uint8Array(own), { headers: { ...PRIVATE, "Content-Type": "image/webp" } });
  const file = which === "result" ? r.result_id : r.photo;
  const info = file ? await mediaInfo(pool, file) : null;
  const bytes = info && info.accountId === String(r.account_id) ? await readMedia(pool, info) : null;
  return bytes ? new NextResponse(new Uint8Array(bytes), { headers: { ...PRIVATE, "Content-Type": info!.mime } }) : none();
}

export const productNameOf = (sealed: string): string => (sealed ? open(sealed) : "");
