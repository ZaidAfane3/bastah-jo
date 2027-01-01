/* Every theme of Bastah is one file of code (themes.ts, 280 KB on the wire): a merchant page that shows no theme never
   brings it as it opens. Read from the imports, so it needs no build. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const PAGES = "app/(merchant)";
const THEMES = path.normalize("components/themes.ts");
/* the pages that show themes */
const SHOW = ["design", "preview", "store", "themes", "themes/mine"];

const file = (from: string, to: string) => {
  const at = to.startsWith("@/") ? path.normalize(to.slice(2)) : to.startsWith(".") ? path.join(path.dirname(from), to) : null;
  return at && ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((e) => at + e).find((f) => /\.tsx?$/.test(f) && existsSync(f));
};
const known = new Map<string, string[]>();
/** What a file imports as it loads: not its types, nor what it asks for later with import() */
function imports(f: string): string[] {
  const all = known.get(f) ?? [...readFileSync(f, "utf8").matchAll(/^(?:import|export)\s+(?!type\b)(?:([^;"']*?)\s*from\s+)?"([^"]+)"/gm)].flatMap(([, names, to]) => {
    const only = /^\{([^}]*)\}$/.exec(names ?? "")?.[1].split(",").map((n) => n.trim()).filter(Boolean);
    return (only?.length && only.every((n) => n.startsWith("type ")) ? null : file(f, to)) ?? [];
  });
  known.set(f, all);
  return all;
}
/** The way from a page to the themes, or null */
function way(from: string): string[] | null {
  const came = new Map<string, string | null>([[from, null]]);
  for (const f of came.keys()) {
    if (f === THEMES) {
      const steps = [];
      for (let at: string | null = f; at; at = came.get(at) ?? null) steps.unshift(at);
      return steps;
    }
    for (const to of imports(f)) if (!came.has(to)) came.set(to, f);
  }
  return null;
}

it("no merchant page that shows no theme brings every theme with it", () => {
  const pages = (readdirSync(PAGES, { recursive: true }) as string[]).filter((f) => /(^|[\\/])(page|layout)\.tsx$/.test(f));
  expect(pages.length).toBeGreaterThan(30);
  const ways = pages.flatMap((f) => (way(path.join(PAGES, f)) ? [path.dirname(f).replaceAll("\\", "/")] : []));
  /* one more here? `way` of its page says through which file */
  expect(ways.sort()).toEqual(SHOW);
  expect(way("app/layout.tsx")).toBeNull();
});
