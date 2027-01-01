/* Every search in Diwan is a search icon that opens into its box (SearchIcon.tsx; owner, 1 Jan 2027), never a box that is
   always there: no other file of Diwan draws one. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./ui", () => ({ useT: () => (en: string) => en }));
const { SearchIcon } = await import("./SearchIcon");

const ROOT = path.resolve(__dirname, "../..");
const files = ["app/diwan", "components/diwan"].flatMap((dir) =>
  readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))
    .map((f) => `${dir}/${f.replaceAll("\\", "/")}`),
);

/** The boxes in a file that people search with: by their kind, by what they say, or by the name of what they hold */
const searchBoxes = (code: string) =>
  [...code.matchAll(/<input\b[\s\S]*?\/>/g)]
    .map((m) => m[0])
    .filter((box) => /type="search"|role="(searchbox|combobox)"|\b(search|find)\b|بحث|value=\{(q|query|search|list\.q|filters\.q)\}/i.test(box));

describe("Diwan's searches", () => {
  it("are all the shared search icon, never a box of a page's own", () => {
    expect(files.length).toBeGreaterThan(80);
    const own = files.filter((f) => f !== "components/diwan/SearchIcon.tsx" && searchBoxes(readFileSync(path.join(ROOT, f), "utf8")).length);
    expect(own, "use <SearchIcon> (components/diwan/SearchIcon.tsx) here").toEqual([]);
  });

  it("show only the button until it is pressed, and the box while something is typed", () => {
    const draw = (value: string) => renderToStaticMarkup(<SearchIcon label="Search stores" placeholder="Store or its number" value={value} onChange={() => {}} />);
    for (const empty of ["", "  "]) {
      expect(draw(empty)).toContain('aria-label="Search stores"');
      expect(draw(empty)).toContain('aria-expanded="false"');
      expect(draw(empty)).not.toContain("<input");
    }
    expect(draw("oud")).toContain('aria-expanded="true"');
    expect(draw("oud")).toMatch(/<input[^>]*value="oud"/);
    expect(draw("oud")).toContain('aria-label="Clear search"');
  });
});
