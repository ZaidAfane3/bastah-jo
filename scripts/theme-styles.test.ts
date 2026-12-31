/* The build step that gives each store theme a file of its own (theme-styles.mjs): no rule is lost, no theme's rule stays
   on every page, and in every store the rules keep the order that decides which of two equal ones wins. */
import fs from "node:fs";
import { createRequire } from "node:module";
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

/* The cut reads selectors with its own small reader, and so do the tests above. Here another one judges it: the reader
   Tailwind itself uses. For each theme, what a store of it gets (globals.css, then the theme's file) and what it got from
   the whole file are laid out rule by rule, and must decide every tie the same way. */
describe("judged by Tailwind's own reader of selectors", () => {
  type Node = { type: string; value: string; attribute?: string; operator?: string; nodes?: Node[]; parent?: Node };
  const parser = createRequire(createRequire(import.meta.url).resolve("tailwindcss"))("postcss-selector-parser") as () => { astSync: (s: string) => Node };
  const kids = (n: Node) => n.nodes ?? [];
  const LISTS = [":is", ":where", ":has", ":not"];
  const trees = new Map<string, Node>();
  const tree = (s: string) => {
    const n = trees.get(s) ?? kids(parser().astSync(s))[0];
    trees.set(s, n);
    return n;
  };
  const most = (all: number[][]) => all.reduce((a, b) => ((a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) >= 0 ? a : b), [0, 0, 0]);
  const weigh = (n: Node): number[] => {
    const sum = [0, 0, 0];
    for (const x of kids(n)) {
      const add = x.type === "id" ? [1, 0, 0] : x.type === "class" || x.type === "attribute" ? [0, 1, 0] : x.type === "tag" ? [0, 0, 1]
        : x.type !== "pseudo" ? [0, 0, 0] : x.value === ":where" ? [0, 0, 0] : LISTS.includes(x.value) ? most(kids(x).map(weigh))
        : /^::|^:(before|after|first-line|first-letter)$/.test(x.value) ? [0, 0, 1] : [0, 1, 0];
      add.forEach((k, i) => (sum[i] += k));
    }
    return sum;
  };
  /** can it match in a store whose only theme name is `t` ("" for none)? Everything but the theme names may match. */
  const can = (n: Node, t: string): boolean =>
    kids(n).every((x) => {
      if (x.type === "attribute" && x.attribute === "data-sf-fx" && x.operator === "~=" && themes.includes(x.value)) return x.value === t;
      return x.type === "pseudo" && [":is", ":where", ":has"].includes(x.value) ? kids(x).some((y) => can(y, t)) : true;
    });
  /* the scope a copied rule carries: in a store of its theme it matches what the rule did, and weighs nothing */
  const SCOPE = /:where\(\[data-sf-fx~="\w+"\], \[data-sf-fx~="\w+"\] \*\)/;
  type Line = { text: string; keys: string[] };
  const lines = (root: Root, t: string): Line[] => {
    const out: Line[] = [];
    root.walkRules((r) => {
      let at = "";
      for (let p = r.parent; p && p.type === "atrule"; p = p.parent) at = `@${(p as AtRule).name} ${(p as AtRule).params} ${at}`;
      if (/keyframes/.test(at)) return;
      for (const s of r.selectors) {
        if (!can(tree(s), t)) continue;
        const plain = s.replace(SCOPE, "");
        const weight = weigh(tree(plain)).join();
        expect(weigh(tree(s)).join(), s).toBe(weight);
        r.each((d) => {
          if (d.type === "decl") out.push({ text: `${at}${plain}{${d.prop}:${d.value}}`, keys: forms(d.prop).map((f) => `${weight}|${f}|${!!d.important}`) });
        });
      }
    });
    return out;
  };
  /** for each tie, its rules in order; of one written twice the last counts */
  const ties = (all: Line[]) => {
    const by = new Map<string, Map<string, true>>();
    for (const x of all)
      for (const k of x.keys) {
        const list = by.get(k) ?? new Map<string, true>();
        by.set(k, list);
        list.delete(x.text);
        list.set(x.text, true);
      }
    return new Map([...by].map(([k, list]) => [k, [...list.keys()].join("\n")]));
  };

  it("a store of each theme, and one of none, gets exactly the rules it had, each tie won by the same one", () => {
    for (const t of ["", ...themes]) {
      const was = lines(whole, t);
      const is = [...lines(left, t), ...lines(cuts.get(t) ?? postcss.root(), t)];
      const had = new Set(was.map((x) => x.text));
      const has = new Set(is.map((x) => x.text));
      expect([...had].filter((x) => !has.has(x)), `${t || "no theme"}: lost`).toEqual([]);
      expect([...has].filter((x) => !had.has(x)), `${t || "no theme"}: new`).toEqual([]);
      const now = ties(is);
      expect([...ties(was)].filter(([k, v]) => now.get(k) !== v).map(([k]) => k), `${t || "no theme"}: another order`).toEqual([]);
    }
  }, 120_000);

  it("a theme's file says nothing in a store of another theme, or of none", () => {
    for (const [t, root] of cuts) for (const other of ["", ...themes.filter((x) => x !== t)]) expect(lines(root, other), `${t} in ${other || "none"}`).toEqual([]);
  }, 120_000);
});
