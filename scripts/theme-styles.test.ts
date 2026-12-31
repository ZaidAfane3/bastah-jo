/* The build step that gives each store theme a file of its own (theme-styles.mjs): no rule is lost, no theme's rule stays
   on every page, and in every store the rules keep the order that decides which of two equal ones wins. */
import fs from "node:fs";
import postcss, { type AtRule, type Rule, type Root } from "postcss";
import tailwindcss from "tailwindcss";
import { describe, expect, it } from "vitest";
import { themeFx } from "@/components/storefront/config";
import { cut, keepShared, keepTheme, specificity, themeNames, themesOf, wholeFile } from "./theme-styles.mjs";

const themes: string[] = themeNames();
const DIR = "components/storefront/themeStyles";
/* the file as a store had it before the cut: globals.css, built by Tailwind, and the two files that load after it */
const read = (f: string) => fs.readFileSync(f, "utf8");
const globals = (await postcss([tailwindcss()]).process(read("app/globals.css"), { from: "app/globals.css" })).root as Root;
const whole = globals.clone();
for (const f of ["shopperOrders", "returnForm"]) whole.append(postcss.parse(read(`components/storefront/${f}.css`)).nodes);

/* a property ties with itself and with the short form that sets it too (`border-color` with `border`, `top` with `inset`) */
const SHORT = ["animation", "background", "border", "flex", "font", "grid-area", "grid-column", "grid-row", "grid-template", "inset", "list-style", "margin", "mask", "outline", "overflow", "padding", "text-decoration", "transition"];
const forms = (prop: string) => {
  const p = prop.replace(/^-(webkit|moz)-/, "");
  return [p, ...SHORT.filter((x) => p !== "overflow-wrap" && p.startsWith(`${x}-`)), ...(/^(top|right|bottom|left)$/.test(p) ? ["inset"] : []), ...(p === "line-height" ? ["font"] : []), ...(/^(row|column)-gap$/.test(p) ? ["gap"] : [])];
};

type Said = { rule: string; selector: string; keys: string[] };
/** Every selector with what it sets, in order, under its @media. A rule written again for one theme's stores counts as itself. */
function said(root: Root): Said[] {
  const out: Said[] = [];
  root.walkRules((r: Rule) => {
    let at = "";
    for (let p = r.parent; p && p.type === "atrule"; p = p.parent) at = `@${(p as AtRule).name} ${(p as AtRule).params} ${at}`;
    if (/keyframes/.test(at)) return;
    const sets: string[] = [];
    r.each((d) => void (d.type === "decl" && sets.push(`${d.prop}:${d.value}${d.important ? "!" : ""}`)));
    const props = r.nodes.flatMap((d) => (d.type === "decl" ? [...forms(d.prop).map((f) => `${f}|${!!d.important}`)] : []));
    for (const s of r.selectors) {
      const selector = s.replace(/:where\(\[data-sf-fx~="\w+"\], \[data-sf-fx~="\w+"\] \*\)/, "");
      const weight = specificity(selector).join();
      out.push({ rule: `${at}${selector}{${sets.join(";")}}`, selector, keys: props.map((p) => `${weight}|${p}`) });
    }
  });
  return out;
}
const before = said(whole);
const left = whole.clone();
keepShared(left, themes);
const shared = said(left);
const cuts = new Map(themes.map((t) => {
  const root = whole.clone();
  keepTheme(root, t, themes);
  return [t, root];
}));
const own = new Map([...cuts].map(([t, root]) => [t, said(root)]));

describe("the themes' own styles", () => {
  it("every theme has its file, its line in themeStyles.tsx, and a name stores use", () => {
    const loader = read("components/storefront/themeStyles.tsx");
    const loaded = [...loader.matchAll(/^ {2}(\w+): \[dynamic\(\(\) => still\(\(\) => import\("\.\/themeStyles\/(\w+)"\)\)\), \(\) => import\("\.\/themeStyles\/(\w+)"\)\],$/gm)];
    expect(loaded.map((m) => m.slice(1))).toEqual([...themes].sort().map((t) => [t, t, t]));
    for (const t of themes) {
      expect(themeFx as readonly string[]).toContain(t);
      expect(read(`${DIR}/${t}.css`)).toContain(`@theme-styles ${t};`);
      expect(read(`${DIR}/${t}.ts`)).toContain(`import "./${t}.css";`);
    }
  });

  it("no rule is lost, and none that needs a theme stays on every page", () => {
    const everywhere = new Set(shared.map((x) => x.rule));
    const theirs = new Map([...own].map(([t, list]) => [t, new Set(list.map((x) => x.rule))]));
    for (const x of before) {
      const need = themesOf(x.selector, themes) as string[] | null;
      if (need) for (const t of need) expect(theirs.get(t)?.has(x.rule), `${t}: ${x.rule}`).toBe(true);
      expect(everywhere.has(x.rule), x.rule).toBe(!need);
    }
    expect(shared.length + before.filter((x) => themesOf(x.selector, themes)).length).toBe(before.length);
  });

  it("in every theme's stores, rules that can tie stand in the order they are written in", () => {
    for (const [t, list] of own) {
      const orders = (all: Said[]) => {
        const by = new Map<string, string[]>();
        for (const x of all) for (const k of new Set(x.keys)) by.set(k, [...(by.get(k) ?? []), x.rule]);
        /* of a rule written twice, the last one counts */
        for (const [k, rules] of by) by.set(k, rules.filter((r, i) => rules.lastIndexOf(r) === i));
        return by;
      };
      const was = orders(before.filter((x) => (themesOf(x.selector, themes) as string[] | null)?.includes(t) ?? true));
      const is = orders([...shared, ...list]);
      const moved = [...was].filter(([k, rules]) => rules.join("\n") !== is.get(k)?.join("\n")).map(([k]) => k);
      expect(moved, t).toEqual([]);
    }
  }, 60_000);

  it("what is written again for one theme reaches no other store", () => {
    for (const [t, root] of cuts)
      root.walkRules((r) => {
        const loose = r.selectors.filter((s) => !(themesOf(s, [t]) as string[] | null));
        if (loose.length) expect(loose, t).toEqual([]);
      });
  });

  it("the build's two halves do it to the files as they are", async () => {
    const run = async (from: string) => (await postcss([wholeFile(), tailwindcss(), cut()]).process(read(from), { from })).root as Root;
    expect(said(await run("app/globals.css")).some((x) => themesOf(x.selector, themes))).toBe(false);
    /* (the second theme is cut from what the first one had built) */
    for (const t of ["bareeq", "wahj"]) expect(said(await run(`${DIR}/${t}.css`)).map((x) => x.rule), t).toEqual(own.get(t)?.map((x) => x.rule));
  }, 60_000);

  it.each([
    ["a rule", '[data-sf-fx~="bareeq"] .a { color: red; .b { color: blue; } }'],
    ["a rule with &", '[data-sf-fx~="bareeq"] .a { & > .b { color: blue; } }'],
    ["a rule in a shared one", '.a { [data-sf-fx~="bareeq"] .b { color: blue; } }'],
    ["an @media", '[data-sf-fx~="bareeq"] .a { @media (min-width: 640px) { color: blue; } }'],
  ])("%s inside a rule stops the build, and says so, rather than going missing", (_, css) => {
    expect(() => keepShared(postcss.parse(css), themes)).toThrow(/is inside .* write it out in full/);
    expect(() => keepTheme(postcss.parse(css), "bareeq", themes)).toThrow(/is inside .* write it out in full/);
  });
});
