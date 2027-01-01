/* The database pool's settings that belong together (server/db.ts): connections kept past the once-a-minute checks are
   only safe while a silently cut one is noticed. No database needed: the pool connects on its first query. */
import { expect, it } from "vitest";
import type { Pool } from "pg";

it("connections outlive the open pages' once-a-minute checks, and a cut one is noticed sooner than it used to be closed", async () => {
  await import("./db");
  const { options } = (globalThis as unknown as { dukkanPool: Pool }).dukkanPool;
  expect(options.idleTimeoutMillis).toBeGreaterThan(60_000);
  expect(options.keepAlive).toBe(true);
  expect(options.keepAliveInitialDelayMillis).toBeGreaterThan(0);
  expect(options.keepAliveInitialDelayMillis).toBeLessThan(30_000);
  /* a script that never closes the pool must not wait those minutes to end */
  expect(options.allowExitOnIdle).toBe(true);
  /* two versions run together during a deploy: both pools and their listeners stay far under Postgres's 100 */
  expect(options.max).toBe(10);
});
