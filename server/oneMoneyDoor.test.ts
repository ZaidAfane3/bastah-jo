/* Bastah's own money is recorded in one place (server/planTransfers.ts recordPayment), where it is asked about first and
   its number is kept once. A second place that saves a payment is how one transfer was recorded twice (29 Dec 2026). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));

it("only planTransfers.ts saves a payment, or changes a payment's number", () => {
  const all = [...files("app"), ...files("server")].map((f) => [f.replaceAll("\\", "/"), readFileSync(f, "utf8")] as const);
  const doing = (sql: RegExp) => all.filter(([, text]) => sql.test(text)).map(([f]) => f);
  expect(doing(/INSERT INTO payments\b/)).toEqual(["server/planTransfers.ts"]);
  expect(doing(/UPDATE payments\b[^`]*?\breference = /)).toEqual(["server/planTransfers.ts"]);
});
