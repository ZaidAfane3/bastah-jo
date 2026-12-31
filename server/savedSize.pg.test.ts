/* A store's saved values, kept small (SAVED_VALUES_SMALL, crypto.ts sealSmall), on a real Postgres: written and read
   through values.ts and the app's own pool with the setting on and off, and put back by scripts/saved-size-back.mjs, run
   as a person runs it. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never
   read from .env.local) of a database on this computer whose name ends in _test. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import type { Client, Pool } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const KEY = "/DW5PsjiIjNRuh5CI0SvthJlW9kILlOngp337LzoNP8=";
const OTHER = "q0cXvY1m8Wq3n6s1b7Jf2hR5tZ9pL4kD0aGxEuNiVwM=";
const list = (n: number) => JSON.stringify(Array.from({ length: 300 }, (_, i) => ({ id: i, name: `قميص ${i}`, price: n + i })));

describe.skipIf(!ok)("saved values kept small", () => {
  let pool: Pool;
  /* the rows as they are in the table (the app's pool opens them) */
  let raw: Client;
  let values: typeof import("./store/values");
  let id: string;
  const row = async (key: string) => (await raw.query(`SELECT value, plain_len, updated_at FROM store_data WHERE account_id = $1 AND key = $2`, [id, key])).rows[0];
  const isSmall = async (key: string) => ((await row(key)).value as string).startsWith("e1:z:");
  const on = () => vi.stubEnv("SAVED_VALUES_SMALL", "on");
  const off = () => vi.stubEnv("SAVED_VALUES_SMALL", "");
  const script = (args: string[], key = KEY) =>
    spawnSync(process.execPath, [path.resolve(__dirname, "../scripts/saved-size-back.mjs"), ...args], { env: { ...process.env, DUKKAN_DATA_KEY: key }, encoding: "utf8" });

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY = KEY;
    pool = await (await import("./db")).db();
    values = await import("./store/values");
    raw = new (await import("pg")).Client({ connectionString: url });
    await raw.connect();
    await raw.query(`DELETE FROM store_data`);
    const tag = `small-${Date.now()}`;
    id = String((await raw.query(`INSERT INTO accounts (email, name, phone, password_hash, email_hash) VALUES ($1, 'S', '', 'none', $1) RETURNING id`, [tag])).rows[0].id);
  }, 60_000);
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    await raw?.query(`DELETE FROM accounts WHERE id = $1`, [id]);
    await raw?.end();
    await pool?.end();
  });

  it("every way of saving keeps a value small only with the setting on, with its own length, and both are read", async () => {
    off();
    await values.putValues(pool, id, [["seen-products", list(1)], ["seen-tax", "{}"]]);
    expect(await isSmall("seen-products")).toBe(false);
    const size = await values.savedSize(pool, id);
    on();
    expect(await values.savedValue(pool, id, "seen-products")).toBe(list(1));
    await values.putValues(pool, id, [["seen-products", list(1)], ["seen-tax", "{}"]]);
    expect(await isSmall("seen-products")).toBe(true);
    expect(await isSmall("seen-tax")).toBe(false);
    /* the limits count what the merchant saved */
    expect((await row("seen-products")).plain_len).toBe(list(1).length);
    expect(await values.savedSize(pool, id)).toBe(size);
    await values.changeValue(pool, id, "seen-products", list(2));
    expect(await values.addValue(pool, id, "seen-orders", list(3))).toBe(true);
    expect([await isSmall("seen-products"), await isSmall("seen-orders")]).toEqual([true, true]);
    off();
    expect(await values.savedValues(pool, id, ["seen-products", "seen-orders", "seen-tax"])).toEqual(new Map([["seen-products", list(2)], ["seen-orders", list(3)], ["seen-tax", "{}"]]));
    await values.changeValue(pool, id, "seen-products", list(4));
    expect(await isSmall("seen-products")).toBe(false);
    expect(await values.savedValue(pool, id, "seen-products", "hold")).toBe(list(4));
  });

  it("the start-up sealing of old plain rows leaves a small value as it is", async () => {
    on();
    await values.putValue(pool, id, "seen-products", list(5));
    const was = await row("seen-products");
    await (await import("./encryptData")).encryptOldRows(pool);
    expect(await row("seen-products")).toEqual(was);
  });

  it("the way back: only counts at first, then puts every value back, the same text, date and length", async () => {
    on();
    await values.putValues(pool, id, [["seen-products", list(6)], ["seen-orders", list(7)], ["seen-tax", "{}"]]);
    off();
    const was = { products: await row("seen-products"), tax: await row("seen-tax") };
    const look = script([]);
    expect([look.status, look.stdout]).toEqual([0, expect.stringContaining("2 small values, and all of them open. Nothing was written.")]);
    expect(await row("seen-products")).toEqual(was.products);
    /* another key, or none, changes nothing */
    expect(script(["--write"], OTHER)).toMatchObject({ status: 1, stderr: expect.stringContaining("does not open") });
    expect(script(["--write"], "").status).toBe(2);
    expect(await row("seen-products")).toEqual(was.products);

    const done = script(["--write"]);
    expect([done.status, done.stdout]).toEqual([0, expect.stringContaining("2 values written back, 0 small ones left.")]);
    const now = await row("seen-products");
    expect(now.value).toMatch(/^e1:[A-Za-z0-9+/]+=*$/);
    expect({ ...now, value: "" }).toEqual({ ...was.products, value: "" });
    expect(await row("seen-tax")).toEqual(was.tax);
    expect(await values.savedValues(pool, id, ["seen-products", "seen-orders"])).toEqual(new Map([["seen-products", list(6)], ["seen-orders", list(7)]]));
    expect(script(["--write"]).stdout).toContain("0 values written back, 0 small ones left.");
  });

  it("the way back leaves a damaged value as it is, names it, and puts the others back", async () => {
    on();
    /* (the damaged one is read first: rows go by their key) */
    await values.putValues(pool, id, [["seen-orders", list(8)], ["seen-products", list(9)]]);
    const cut = ((await row("seen-orders")).value as string).slice(0, -40);
    await raw.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-orders'`, [id, cut]);
    const named = { status: 1, stderr: expect.stringContaining(`does not open: "seen-orders" of account ${id}`) };
    expect(script([])).toMatchObject(named);
    expect(await isSmall("seen-products")).toBe(true);
    expect(script(["--write"])).toMatchObject(named);
    expect((await row("seen-orders")).value).toBe(cut);
    expect(await isSmall("seen-products")).toBe(false);
    expect(await values.savedValue(pool, id, "seen-products")).toBe(list(9));
  });
});
