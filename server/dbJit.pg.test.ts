/* The settings the pool's connections start with (server/db.ts), on a real Postgres: it doesn't compile queries (JIT),
   the time limits are still there, and what PGOPTIONS or DATABASE_URL say wins. Runs only with LOCAL_PG=1 and a
   DATABASE_URL given in the environment of a database on this computer whose name ends in _test, made for it. */
import { afterEach, describe, expect, it, vi } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("the pool's settings", () => {
  const g = globalThis as unknown as { dukkanPool?: import("pg").Pool; dukkanReady?: Promise<void> };
  /* a new pool, made under this environment */
  const settings = async (env: Record<string, string>) => {
    vi.resetModules();
    delete g.dukkanPool;
    delete g.dukkanReady;
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const pool = await (await import("./db")).db();
    try {
      const r = await pool.query(`SELECT name, setting FROM pg_settings WHERE name IN ('jit', 'work_mem', 'statement_timeout', 'idle_in_transaction_session_timeout')`);
      return Object.fromEntries(r.rows.map((x: { name: string; setting: string }) => [x.name, x.setting]));
    } finally {
      await pool.end();
    }
  };
  afterEach(() => {
    vi.unstubAllEnvs();
    delete g.dukkanPool;
    delete g.dukkanReady;
  });

  it("queries are not compiled, and the time limits stay", async () => {
    expect(await settings({ PGOPTIONS: "" })).toMatchObject({ jit: "off", statement_timeout: "30000", idle_in_transaction_session_timeout: "60000" });
  }, 120_000);

  it("PGOPTIONS adds to it and wins", async () => {
    expect(await settings({ PGOPTIONS: "-c work_mem=8MB" })).toMatchObject({ jit: "off", work_mem: "8192" });
    expect(await settings({ PGOPTIONS: "-c jit=on" })).toMatchObject({ jit: "on" });
  }, 120_000);

  it("a DATABASE_URL with its own options still connects, with its options and the time limits", async () => {
    const own = `${url}${url.includes("?") ? "&" : "?"}options=${encodeURIComponent("-c work_mem=9MB -c jit=off")}`;
    expect(await settings({ PGOPTIONS: "", DATABASE_URL: own })).toMatchObject({ jit: "off", work_mem: "9216", statement_timeout: "30000" });
  }, 120_000);
});
