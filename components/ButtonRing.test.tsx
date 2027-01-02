import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ButtonRing } from "./ButtonRing";

/* the circle the mouse becomes over Bastah's buttons (owner, 2 Jan 2027) */
const read = (f: string) => readFileSync(f, "utf8");

it("is hidden from screen readers, and takes no click from the button under it", () => {
  expect(renderToStaticMarkup(<ButtonRing />)).toMatch(/^<div class="gb-ring" aria-hidden="true">/);
  expect(read("app/globals.css")).toMatch(/\.gb-ring > span \{[^}]*pointer-events: none;/);
});

it("is on the website, the merchant's pages and Diwan, never on a store", () => {
  for (const f of ["components/Sections.tsx", "app/(merchant)/layout.tsx", "app/diwan/layout.tsx"]) expect(read(f), f).toContain("<ButtonRing />");
  for (const f of ["app/layout.tsx", "app/[slug]/page.tsx"]) expect(read(f), f).not.toContain("ButtonRing");
});
