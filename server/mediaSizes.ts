import { access, constants, mkdir, readdir, readFile, rename, stat, statfs, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Pool } from "pg";
import { MEDIA_WIDTHS } from "@/components/picture";
import { readMedia, type MediaFile } from "./media";

/* A stored picture made smaller for a phone: /media/<id>?w=320|640|1280 (app/media/[id]/route.ts, components/picture.ts).
   Merchants' photos are kept up to 1600 (products) or 2400 (designs) pixels wide, and a phone showing them in a card
   half its screen wide downloaded all of it. Each width is drawn once with sharp (it comes with Next) as a WebP, then
   kept on this server's disk and sent from there, and browsers and Cloudflare keep it like the file itself.

   Why it can't be used to wear the server out: only the three fixed widths exist (any other ?w= gets the file as it is),
   so a picture has at most three copies, each drawn once; at most two are drawn at the same time; and the route's limit
   per visitor still applies. Moving pictures (GIF, a WebP with several frames) and videos are never redrawn (they would
   stop moving): they are sent as they are, and so is a copy that would not be smaller than the file.

   The copies are only a cache, drawn again when asked: MEDIA_SIZES_DIR, or the system's temporary folder when that is
   unset or can't be written to. In production it is a Docker volume (Dockerfile, docker-compose.yml), so a deploy keeps
   them: it used to lose them all, and every shopper after it waited while they were redrawn. As nothing empties the
   folder by itself, it has a ceiling (MAX_BYTES), and never takes the disk's last room, which the database needs. A copy
   whose file is gone (deleted, taken down) is never sent, because the route asks the database for the file first, and
   the copies of gone files are cleared from the disk once an hour while pictures are asked for. */

export type MediaWidth = (typeof MEDIA_WIDTHS)[number];

const TEMPORARY = path.join(os.tmpdir(), "dukkan-media-sizes");
/* The most the copies may take together (MEDIA_SIZES_MAX_BYTES, 5 GB when unset). Past it the oldest go, at the hourly
   clearing; until then new copies are sent without being kept. */
const MAX_BYTES = Number(process.env.MEDIA_SIZES_MAX_BYTES) > 0 ? Number(process.env.MEDIA_SIZES_MAX_BYTES) : 5_000_000_000;
/* no copy is kept when the disk has less room than this left */
const ROOM_LEFT = 1_000_000_000;

/* The folder, chosen once: a volume that can't be written to (made by another user) must not mean drawing every picture
   every time it is asked for, so the temporary folder takes its place. */
let folder: Promise<string> | null = null;
const copiesDir = () =>
  (folder ??= (async () => {
    const wanted = process.env.MEDIA_SIZES_DIR?.trim();
    if (!wanted) return TEMPORARY;
    try {
      await mkdir(wanted, { recursive: true });
      await access(wanted, constants.W_OK | constants.X_OK);
      return wanted;
    } catch (e) {
      console.warn("[media] smaller copies are kept in", TEMPORARY, "as MEDIA_SIZES_DIR can't be used:", e instanceof Error ? e.message : e);
      return TEMPORARY;
    }
  })());
/* the kinds drawn smaller; a GIF may move, so it is left alone (a WebP that moves is found when it is read) */
const DRAWN = new Set(["image/jpeg", "image/png", "image/webp"]);
const QUALITY = 74;
/* sharp's own limit on a picture's size (pixels), the same the upload check allows (components/safe.ts MAX_PIXELS) */
const MAX_PIXELS = 40_000_000;

/** The width asked for in ?w=, when it is one of the widths made; anything else is null (the file as it is) */
export function mediaWidth(value: string | null): MediaWidth | null {
  if (!value) return null;
  return (MEDIA_WIDTHS as readonly number[]).find((w) => String(w) === value) as MediaWidth | undefined ?? null;
}

/* how the copies are drawn: raised when that changes (the quality above too, as copies outlive a deploy), so a copy
   drawn the old way (on this server's disk, or in a browser or Cloudflare by its tag) is never sent as a new one.
   2: a photo turned the way its camera says. */
export const DRAWN_AS = 2;
/* a copy that is no smaller than its file is remembered as "the same" (an empty file), so it is not drawn again */
const nameOf = (dir: string, id: string, w: MediaWidth) => path.join(dir, `${id}.w${w}.v${DRAWN_AS}.webp`);

/* at most two pictures are drawn at a time; the others wait their turn */
let drawing = 0;
const waiting: (() => void)[] = [];
async function turn<T>(job: () => Promise<T>): Promise<T> {
  if (drawing >= 2) await new Promise<void>((go) => waiting.push(go));
  drawing++;
  try {
    return await job();
  } finally {
    drawing--;
    waiting.shift()?.();
  }
}

/* the same copy asked for twice at once is drawn once */
const pending = new Map<string, Promise<Buffer | null>>();
let warned = false;

/** The picture at this width as WebP bytes, or null when the file itself should be sent (not a still picture, no
    smaller than it, or it could not be drawn) */
export async function mediaAtWidth(pool: Pool, file: MediaFile, w: MediaWidth): Promise<Buffer | null> {
  if (!DRAWN.has(file.mime)) return null;
  const dir = await copiesDir();
  pruneSoon(pool, dir);
  const name = nameOf(dir, file.id, w);
  const kept = await readFile(name).catch(() => null);
  if (kept) return kept.length ? kept : null;
  const running = pending.get(name);
  if (running) return running;
  const job = turn(async () => {
    const bytes = await readMedia(pool, file);
    if (!bytes) return null;
    const sharp = (await import("sharp")).default;
    /* A moving WebP (uploads keep it whole, components/media.ts) would come out as its first frame only, a still and
       smaller picture, so it is remembered as "the same" and the file itself is sent, still moving */
    const { pages = 1 } = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
    if (pages > 1) {
      await keep(dir, name, Buffer.alloc(0));
      return null;
    }
    /* a phone's photo is often kept lying down with a note of which way is up (EXIF): the WebP carries no such note, so
       it is turned first, and the width is the turned picture's */
    const out = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY }).toBuffer();
    const smaller = out.length < bytes.length;
    await keep(dir, name, smaller ? out : Buffer.alloc(0));
    return smaller ? out : null;
  })
    .catch((e) => {
      console.error("[media] drawing a smaller copy", file.id, w, e instanceof Error ? e.message : e);
      return null;
    })
    .finally(() => pending.delete(name));
  pending.set(name, job);
  return job;
}

/* what the copies take together: counted at the hourly clearing, and added to in between */
let held = 0;

/* Written under a passing name and then renamed, so a copy half written is never read. Its bytes reach the disk before the
   rename (flush): after a power cut the name could otherwise be there with an empty file, which means "the same". */
async function keep(dir: string, name: string, bytes: Buffer) {
  const part = `${name}.${process.pid}.${Date.now()}.part`;
  try {
    await mkdir(dir, { recursive: true });
    if (held + bytes.length > MAX_BYTES) return;
    const disk = await statfs(dir);
    if (disk.bavail * disk.bsize < ROOM_LEFT) throw new Error("the disk is almost full");
    await writeFile(part, bytes, { flush: true });
    await rename(part, name);
    held += bytes.length;
  } catch (e) {
    /* no room or no right to write: the copy is still sent, only drawn again next time */
    await unlink(part).catch(() => {});
    if (!warned) console.warn("[media] can't keep smaller copies in", dir, e instanceof Error ? e.message : e);
    warned = true;
  }
}

/* Cleared at most once an hour, and once after a start: the copies of files that are gone, the ones drawn the old way, what
   a stopped server left half written, and the oldest copies when they take more than MAX_BYTES together. */
const HOUR = 3_600_000;
let prunedAt = 0;
function pruneSoon(pool: Pool, dir: string) {
  if (Date.now() - prunedAt < HOUR) return;
  prunedAt = Date.now();
  void prune(pool, dir).catch((e) => console.error("[media] clearing old smaller copies", e instanceof Error ? e.message : e));
}

async function prune(pool: Pool, dir: string) {
  const remove = (n: string) => unlink(path.join(dir, n)).catch(() => {});
  const byId = new Map<string, string[]>();
  for (const n of await readdir(dir).catch(() => [] as string[])) {
    const m = /^([A-Za-z0-9_-]{24})\.w\d+(?:\.v\d+)?\.webp(?:\.\d+\.(\d+)\.part)?$/.exec(n);
    if (!m) continue;
    /* one being written now (by this server, or the one it takes over from) is left alone */
    if (m[2]) {
      if (Date.now() - Number(m[2]) > HOUR) await remove(n);
    } else byId.set(m[1], [...(byId.get(m[1]) ?? []), n]);
  }
  const ids = Array.from(byId.keys());
  const kept: { n: string; size: number; at: number }[] = [];
  for (let i = 0; i < ids.length; i += 1000) {
    const some = ids.slice(i, i + 1000);
    const { rows } = await pool.query(`SELECT id FROM media WHERE id = ANY($1::text[])`, [some]);
    const live = new Set(rows.map((r: { id: string }) => r.id));
    for (const id of some)
      for (const n of byId.get(id) ?? []) {
        if (!live.has(id) || !n.endsWith(`.v${DRAWN_AS}.webp`)) await remove(n);
        else {
          const s = await stat(path.join(dir, n)).catch(() => null);
          if (s) kept.push({ n, size: s.size, at: s.mtimeMs });
        }
      }
  }
  let total = kept.reduce((sum, k) => sum + k.size, 0);
  if (total > MAX_BYTES * 0.9) {
    /* down to a good part under the ceiling, so there is room for an hour's new copies */
    kept.sort((a, b) => a.at - b.at);
    for (const k of kept) {
      if (total <= MAX_BYTES * 0.8) break;
      await remove(k.n);
      total -= k.size;
    }
  }
  held = total;
}
