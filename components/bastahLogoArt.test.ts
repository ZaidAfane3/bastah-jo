import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BASTAH_FULL, BASTAH_MARK, BASTAH_MARK_SMALL, BASTAH_TONES, BASTAH_VIEWBOX } from "./bastahLogoArt";

/* the logo drawn in the pages is the brand file itself, character for character */
it.each([
  ["bastah-logo-purple", BASTAH_FULL, BASTAH_VIEWBOX.full],
  ["bastah-box-purple", BASTAH_MARK, BASTAH_VIEWBOX.mark],
  ["bastah-box-small", BASTAH_MARK_SMALL, BASTAH_VIEWBOX.mark],
])("public/brand/%s.svg is what the pages draw", (file, art, box) => {
  const svg = readFileSync(`public/brand/${file}.svg`, "utf8");
  expect(svg.includes(` d="${art}"`)).toBe(true);
  expect(svg).toContain(`viewBox="${box}"`);
  expect(svg).toContain(`fill="${BASTAH_TONES["on-light"]}" fill-rule="evenodd"`);
});
