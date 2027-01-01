/* Which pictures may still be on a share card (server/media.ts shownMedia), on a real Postgres. Runs only with LOCAL_PG=1
   and a DATABASE_URL given in the environment, of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_cards_test npx vitest run server/shownMedia.pg.test.ts */
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("the pictures anyone may be shown now", () => {
  let pool: import("pg").Pool;
  beforeAll(async () => void (pool = await (await import("./db")).db()), 60_000);
  afterAll(async () => void (await pool?.end()));

  it("gives each one's hash, and leaves out a deleted one, one taken down and a suspended store's", async () => {
    const { putMedia, mediaInfo, shownMedia, takeDownMedia } = await import("./media");
    const n = Date.now() % 1_000_000_000;
    const account = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`c${n}@example.test`, `+9627${n}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug) VALUES ($1, 'Cards', $2) ON CONFLICT (account_id) DO UPDATE SET slug = EXCLUDED.slug`, [account, `cards-${n}`]);
    const put = async (owner: string | null) => {
      const r = await putMedia(pool, owner, "product", new Uint8Array(await sharp(randomBytes(60 * 60 * 3), { raw: { width: 60, height: 60, channels: 3 } }).png().toBuffer()));
      if (!r.ok) throw new Error(r.problem);
      return r.id;
    };
    const [a, b, c] = [await put(account), await put(account), await put(account)];
    const bastahs = await put(null);
    const all = [a, b, c, bastahs, "x".repeat(24)];
    const shown = async () => [...(await shownMedia(pool, all)).keys()].sort();
    expect((await shownMedia(pool, all)).get(a)).toBe((await mediaInfo(pool, a))?.sha256);
    expect(await shown()).toEqual([a, b, c, bastahs].sort());
    await pool.query(`DELETE FROM media WHERE id = $1`, [b]);
    const staff = String((await pool.query(`INSERT INTO staff (name, email, role, password_hash, active) VALUES ('T', $1, 'owner', 'none', true) RETURNING id`, [`s${n}@example.test`])).rows[0].id);
    await takeDownMedia(pool, c, staff);
    expect(await shown()).toEqual([a, bastahs].sort());
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [account]);
    expect(await shown()).toEqual([bastahs]);
    await pool.query(`UPDATE shops SET status = 'active' WHERE account_id = $1`, [account]);
    expect(await shown()).toEqual([a, bastahs].sort());
  });
});
