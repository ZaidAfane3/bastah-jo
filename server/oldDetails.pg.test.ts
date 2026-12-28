/* The dates of birth and genders saved before 28 Dec 2026 are erased when the app sets its database up (server/schema.ts,
   server/shopperSchema.ts), and nothing else on those accounts is touched. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on this computer
   whose name ends in _test, made for it. */
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("birth dates and genders saved before", () => {
  let pool: Pool | undefined;
  /* the app as it starts on a server: a new process, setting up what this version has not set up yet */
  const start = async () => {
    const g = globalThis as { dukkanReady?: unknown };
    g.dukkanReady = undefined;
    vi.resetModules();
    return (pool = await (await import("./db")).db());
  };
  afterAll(async () => void (await pool?.end()));

  it("are erased at the next start, and the rest of the account stays", async () => {
    let p = await start();
    const { seal } = await import("./crypto");
    const tag = `${Date.now()}`;
    const { rows: m } = await p.query(
      `INSERT INTO accounts (email, password_hash, name, city, dob, gender, email_hash, phone) VALUES ($1, 'x', $2, $3, $4, $5, $6, $7) RETURNING id`,
      [seal(`old-${tag}@example.test`), seal("Old Merchant"), seal("Irbid"), seal("1990-01-02"), seal("female"), `m${tag}`, seal(`79${tag.slice(-7)}`)],
    );
    const { rows: s } = await p.query(
      `INSERT INTO shopper_accounts (phone, name, first_name, email, email_hash, birthday, gender) VALUES ('', $1, $1, $2, $3, $4, $5) RETURNING id`,
      [seal("Old Shopper"), seal(`shop-${tag}@example.test`), `s${tag}`, seal("1991-03-04"), seal("m")],
    );
    await p.query(`DELETE FROM start_seeds WHERE key LIKE 'setup:%'`);
    p = await start();
    expect((await p.query(`SELECT name, city, dob, gender FROM accounts WHERE id = $1`, [m[0].id])).rows[0]).toEqual({ name: "Old Merchant", city: "Irbid", dob: null, gender: "" });
    expect((await p.query(`SELECT name, first_name, birthday, gender FROM shopper_accounts WHERE id = $1`, [s[0].id])).rows[0]).toEqual({ name: "Old Shopper", first_name: "Old Shopper", birthday: null, gender: null });
  }, 60_000);
});
