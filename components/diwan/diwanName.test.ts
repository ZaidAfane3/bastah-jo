/* Diwan's own pages say "Diwan" in Latin letters in both languages (owner, 29 Dec 2026). Only the emails to staff use the
   Arabic word for an Arabic reader (server/emailWords.ts), and they are not read here. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const files = ["app/diwan", "components/diwan"].flatMap((folder) =>
  readdirSync(path.join(ROOT, folder), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => path.join(folder, f)),
);

it("no page of Diwan writes its name as «ديوان»", () => {
  expect(files.length).toBeGreaterThan(50);
  const wrong = files.flatMap((f) =>
    readFileSync(path.join(ROOT, f), "utf8")
      .split("\n")
      .flatMap((line, i) => (line.includes("ديوان") ? [`${f}:${i + 1}`] : [])),
  );
  expect(wrong, 'write "Diwan" in Latin letters').toEqual([]);
});
