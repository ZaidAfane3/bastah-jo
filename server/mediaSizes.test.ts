/* The smaller copies of a stored picture (server/mediaSizes.ts): a photo kept lying down comes out upright, and a copy
   drawn the old way is never sent. The folder outlives deploys, so what it holds is bounded, and one that can't be used
   never costs a visitor the picture. */
import { mkdtemp, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let bytes: Buffer;
vi.mock("./media", () => ({ readMedia: async () => bytes }));
const ID = "a".repeat(24);
let dir = "";
let sizes: typeof import("./mediaSizes");
const pool = { query: async () => ({ rows: [{ id: ID }] }) } as never;
const file = (id = ID) => ({ id, mime: "image/jpeg" }) as never;
const photo = (w: number, h: number, orientation?: number) => {
  const p = sharp({ create: { width: w, height: h, channels: 3, background: "#884422", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg({ quality: 95 });
  return (orientation ? p.withMetadata({ orientation }) : p).toBuffer();
};
const sizeOf = async (b: Buffer | null) => {
  const m = await sharp(b as Buffer).metadata();
  return [m.width, m.height, m.orientation];
};

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "bastah-sizes-test-"));
  vi.stubEnv("MEDIA_SIZES_DIR", dir);
  sizes = await import("./mediaSizes");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("mediaAtWidth", () => {
  it("turns a photo the way its camera says, the width being the turned picture's; old copies are left unread, then cleared", async () => {
    /* what the old code left on the disk: the sideways copy, under the name without the mark */
    await writeFile(path.join(dir, `${ID}.w640.webp`), "old");
    bytes = await photo(1600, 1200, 6);
    expect(await sizeOf(await sizes.mediaAtWidth(pool, file(), 640))).toEqual([640, 853, undefined]);
    await vi.waitFor(async () => expect(await readdir(dir)).toEqual([`${ID}.w640.v${sizes.DRAWN_AS}.webp`]));
    /* kept: the same copy again, from the disk */
    expect(await sizeOf(await sizes.mediaAtWidth(pool, file(), 640))).toEqual([640, 853, undefined]);
  });

  it("an upright photo is as before, and one narrower than asked once turned is not made bigger", async () => {
    bytes = await photo(1600, 1200);
    expect((await sizeOf(await sizes.mediaAtWidth(pool, file("b".repeat(24)), 640))).slice(0, 2)).toEqual([640, 480]);
    bytes = await photo(1600, 1200, 8);
    expect((await sizeOf(await sizes.mediaAtWidth(pool, file("c".repeat(24)), 1280))).slice(0, 2)).toEqual([1200, 1600]);
  });
});

/* a server started anew on a folder that already holds something */
describe("the folder kept over restarts", () => {
  let kept = "";
  const live = new Set<string>();
  const some = { query: vi.fn(async (_sql: string, [ids]: [string[]]) => ({ rows: ids.filter((id) => live.has(id)).map((id) => ({ id })) })) } as never;
  const start = async (env: Record<string, string> = {}) => {
    vi.resetModules();
    vi.stubEnv("MEDIA_SIZES_DIR", kept);
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    return import("./mediaSizes");
  };
  const id = (c: string) => c.repeat(24);
  const copy = (c: string) => `${id(c)}.w640.v${sizes.DRAWN_AS}.webp`;

  beforeEach(async () => {
    kept = await mkdtemp(path.join(os.tmpdir(), "bastah-sizes-kept-"));
    live.clear();
    bytes = await photo(1600, 1200);
  });
  afterEach(async () => {
    vi.stubEnv("MEDIA_SIZES_DIR", dir);
    vi.stubEnv("MEDIA_SIZES_MAX_BYTES", "");
    vi.restoreAllMocks();
    await rm(kept, { recursive: true, force: true });
  });

  it("sends the copy the server before it drew, without reading the file again", async () => {
    live.add(id("a"));
    const first = await (await start()).mediaAtWidth(some, file(id("a")), 640);
    bytes = Buffer.from("not a picture");
    expect(await (await start()).mediaAtWidth(some, file(id("a")), 640)).toEqual(first);
  });

  it("after a start clears the copies of gone files and what was left half written, not what is being written now", async () => {
    live.add(id("a"));
    const old = `${copy("a")}.7.${Date.now() - 2 * 3_600_000}.part`;
    const now = `${copy("a")}.7.${Date.now()}.part`;
    for (const n of [copy("a"), copy("g"), old, now, "something-else.txt"]) await writeFile(path.join(kept, n), "x");
    /* a copy already there is enough: nothing has to be drawn first */
    await (await start()).mediaAtWidth(some, file(id("a")), 640);
    await vi.waitFor(async () => expect((await readdir(kept)).sort()).toEqual([copy("a"), now, "something-else.txt"].sort()));
  });

  it("past its ceiling the oldest copies go; a copy that has no room is sent and not kept", async () => {
    for (const [i, c] of ["a", "b", "c", "d"].entries()) {
      live.add(id(c));
      await writeFile(path.join(kept, copy(c)), Buffer.alloc(300));
      await utimes(path.join(kept, copy(c)), 1000 + i, 1000 + i);
    }
    const s = await start({ MEDIA_SIZES_MAX_BYTES: "1000" });
    await s.mediaAtWidth(some, file(id("d")), 640);
    await vi.waitFor(async () => expect((await readdir(kept)).sort()).toEqual([copy("c"), copy("d")]));
    expect((await sizeOf(await s.mediaAtWidth(some, file(id("e")), 640))).slice(0, 2)).toEqual([640, 480]);
    expect((await readdir(kept)).sort()).toEqual([copy("c"), copy("d")]);
  });

  it("a folder that can't be used: the temporary folder takes its place", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await writeFile(path.join(kept, "a-file"), "");
    const s = await start({ MEDIA_SIZES_DIR: path.join(kept, "a-file", "sizes"), TMPDIR: kept });
    expect((await sizeOf(await s.mediaAtWidth(some, file(id("a")), 640))).slice(0, 2)).toEqual([640, 480]);
    expect((await stat(path.join(kept, "dukkan-media-sizes", copy("a")))).size).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalledOnce();
  });
});
