/* The one-time pass that takes the hidden data (a photo's place, its camera) out of files kept before it was taken out
   on the way in (server/media.ts cleanOldFiles): it reaches every row. On a real Postgres.
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_clean_test npx vitest run server/oldFilesCleaned.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const SECRET = "31.95N 35.91E";
/* a small JPEG that says where it was taken */
const photo = () => {
  const exif = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), Buffer.from(SECRET, "latin1")]);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2]), exif, Buffer.from([0xff, 0xdb, 0, 2, 0xff, 0xda, 0, 2, 1, 0xff, 0xd9])]);
};
/* the rows' numbers go from five digits to six, with more than a batch of 25 after it */
const IDS = Array.from({ length: 50 }, (_, i) => 99_990 + i);

describe.skipIf(!ok)("the hidden data of files kept before", () => {
  let pool: import("pg").Pool;
  let account = "";
  const done = (key: string) => pool.query(`SELECT 1 FROM start_seeds WHERE key = $1`, [key]).then((r) => r.rows.length > 0);

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    /* the pass every start makes is over */
    await vi.waitFor(async () => expect(await done("media-cleaned-2")).toBe(true), { timeout: 20_000 });
    account = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, '+962790000009', 'none') RETURNING id`, [`clean-${Date.now()}@example.test`])).rows[0].id);
  }, 60_000);
  afterAll(async () => {
    await pool?.query(`DELETE FROM accounts WHERE id = $1`, [account]);
    await pool?.end();
  });

  it("is taken out of every document and ticket picture, also where the pass of 17 Dec 2026 jumped over them", async () => {
    const { openBytes, seal, sealBytes } = await import("./crypto");
    const { cleanOldFiles } = await import("./media");
    const ticket = String((await pool.query(`INSERT INTO tickets (account_id, subject) VALUES ($1, 'T') RETURNING id`, [account])).rows[0].id);
    for (const id of IDS) {
      await pool.query(`INSERT INTO documents (id, account_id, kind, name, data, mime, bytes) VALUES ($1, $2, 'other', 'T', $3, 'image/jpeg', 1)`, [id, account, sealBytes(photo())]);
      await pool.query(`INSERT INTO ticket_pictures (id, ticket_id, data, mime, bytes) VALUES ($1, $2, $3, 'image/jpeg', 1)`, [id, ticket, seal(`data:image/jpeg;base64,${photo().toString("base64")}`)]);
    }
    /* as a server where the first pass was made already */
    await pool.query(`INSERT INTO start_seeds (key) VALUES ('media-cleaned-1') ON CONFLICT (key) DO NOTHING`);
    await pool.query(`DELETE FROM start_seeds WHERE key = 'media-cleaned-2'`);

    const counts = await cleanOldFiles(pool);
    const docs = (await pool.query(`SELECT id::int AS n, data FROM documents WHERE account_id = $1 ORDER BY n`, [account])).rows;
    expect(docs.filter((d) => (openBytes(d.data) as Buffer).includes(SECRET)).map((d) => d.n)).toEqual([]);
    const pics = (await pool.query(`SELECT id::int AS n, data FROM ticket_pictures WHERE ticket_id = $1 ORDER BY n`, [ticket])).rows;
    expect(pics.filter((p) => Buffer.from(String(p.data).split(",")[1], "base64").includes(SECRET)).map((p) => p.n)).toEqual([]);
    expect([docs.length, pics.length]).toEqual([50, 50]);
    /* the stores' own files were all reached the first time: not read again */
    expect(counts?.media).toBeUndefined();
    /* once */
    expect(await cleanOldFiles(pool)).toBeNull();
  }, 60_000);
});
