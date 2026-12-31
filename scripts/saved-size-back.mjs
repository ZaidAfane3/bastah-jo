/* Run by hand to put the stores' saved values back as they were kept before SAVED_VALUES_SMALL was turned on (server/crypto.ts
   sealSmall), so a version of the app from before it can read them again. Turn the setting off FIRST, and start the app
   again without it, or new small values keep coming (docs/database.md "Smaller saved values"):
     node scripts/saved-size-back.mjs            only counts and tries them (the default: nothing is written)
     node scripts/saved-size-back.mjs --write    writes them back
   It reads DATABASE_URL and DUKKAN_DATA_KEY. What a store saved stays the same, and so do its date and its length: only how
   it is kept changes. The app may run meanwhile: each value is changed by itself, held for that moment only. A
   value that does not open is left as it is and named at the end, and the rest go on; the script then ends with an error.
   It can be run again and goes on with what is left. */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { zstdDecompressSync } from "node:zlib";
import pg from "pg";

function stop(why) {
  console.error(`saved-size-back: ${why}`);
  process.exit(2);
}
const args = process.argv.slice(2);
const write = args.includes("--write");
if (args.some((a) => a !== "--write")) stop("the only option is --write");
if (!process.env.DATABASE_URL) stop("DATABASE_URL is not set");
const master = Buffer.from(process.env.DUKKAN_DATA_KEY ?? "", "base64");
if (master.length !== 32) stop("DUKKAN_DATA_KEY is missing or not 32 bytes of base64");

/* the same marks, key, cipher and limit as server/crypto.ts (the app's code is not in the server's image as files a
   script could load); server/savedSize.pg.test.ts runs this script on values the app wrote, and reads them back with it */
const MARK = "e1:";
const SMALL = "e1:z:";
const SMALL_MAX = 64_000_000;
const key = Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "dukkan data encryption", 32));
/* the saved text's bytes; fails when the value does not open */
function openSmall(value) {
  const all = Buffer.from(value.slice(SMALL.length), "base64");
  const d = createDecipheriv("aes-256-gcm", key, all.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(SMALL));
  d.setAuthTag(all.subarray(12, 28));
  return zstdDecompressSync(Buffer.concat([d.update(all.subarray(28)), d.final()]), { maxOutputLength: SMALL_MAX });
}
function seal(bytes) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(bytes), c.final()]);
  return MARK + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const SMALL_ROWS = `SELECT account_id, key FROM store_data WHERE value LIKE '${SMALL}%' ORDER BY account_id, key`;
let done = 0;
const closed = [];
try {
  await db.connect();
  const { rows } = await db.query(SMALL_ROWS);
  for (const r of rows) {
    const id = [r.account_id, r.key];
    await db.query("BEGIN");
    /* read again under its lock: the store may have saved or removed it since */
    const now = (await db.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2${write ? " FOR UPDATE" : ""}`, id)).rows[0]?.value;
    if (now?.startsWith(SMALL)) {
      let text;
      try {
        text = openSmall(now);
      } catch {
        await db.query("ROLLBACK");
        closed.push(`"${r.key}" of account ${r.account_id}`);
        continue;
      }
      /* updated_at stays: the store did not change anything */
      if (write) await db.query(`UPDATE store_data SET value = $3 WHERE account_id = $1 AND key = $2`, [...id, seal(text)]);
    }
    await db.query("COMMIT");
    if (now?.startsWith(SMALL)) done += 1;
  }
  const left = write ? (await db.query(SMALL_ROWS)).rows.length : 0;
  if (write) console.log(`${done} values written back, ${left} small ones left.`);
  if (closed.length) {
    for (const x of closed) console.error(`does not open: ${x}`);
    const why = done ? "they are damaged, and were left as they are" : "none opens: is this the DUKKAN_DATA_KEY they were saved with?";
    throw new Error(`${closed.length} of ${closed.length + done} small values do not open (${why})`);
  }
  if (!write) console.log(`${done} small values, and all of them open. Nothing was written. To write them back: node scripts/saved-size-back.mjs --write`);
  else {
    if (left) throw new Error("small values were saved meanwhile: turn SAVED_VALUES_SMALL off, start the app again, then run this again");
    console.log("A version of the app from before small values can read this database now.");
  }
} catch (e) {
  console.error(`saved-size-back: ${done} values ${write ? "written back" : "open"}, but: ${e?.message ?? e}`);
  process.exitCode = 1;
} finally {
  /* a value not finished is undone by the database when the connection closes */
  await db.end().catch(() => {});
}
