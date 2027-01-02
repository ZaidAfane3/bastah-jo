import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { GlowBox } from "./GlowBox";

/* Bastah's buttons (owner, 2 Jan 2027: app/globals.css .gb): which pages have them, and which keep the round ones. */
const read = (f: string) => readFileSync(f, "utf8");

it("has an arrow that follows the language's side, or a plus that never turns, and says nothing to a screen reader", () => {
  const arrow = renderToStaticMarkup(<GlowBox />), plus = renderToStaticMarkup(<GlowBox plus />);
  expect(arrow).toContain('class="flip"');
  expect(plus).not.toContain("flip");
  for (const h of [arrow, plus]) expect(h).toMatch(/^<span class="gb-i" aria-hidden="true">/);
});

it("keeps the round pills on Orders, Products, Support and Diwan's Payments", () => {
  for (const f of ["components/Orders.tsx", "components/Products.tsx", "components/Support.tsx"]) expect(read(f), f).not.toMatch(/\bgb(-\w+)?\b/);
  const pay = read("app/diwan/(console)/payments/page.tsx");
  expect(pay).not.toMatch(/<Btn(?![^>]*kind="pill")/);
  expect(pay).toContain('<LoadMore kind="pill"');
});

it("leaves no website button in the old text style", () => {
  const files = execFileSync("git", ["ls-files", "components/*.tsx", "components/site/*.tsx"], { encoding: "utf8" }).split("\n").filter((f) => f && !f.endsWith(".test.tsx"));
  expect(files.filter((f) => /className="btn btn--(fill|ghost|ink)/.test(read(f)))).toEqual([]);
});
