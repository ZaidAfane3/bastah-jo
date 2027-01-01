/* Each store theme's own styles go to the stores that use it, not to every page. They are written in app/globals.css, by
   the theme's name in theme.fx (`[data-sf-fx~="bareeq"] …`), among the rules every store shares, and stay there: which
   rule wins between two equal ones is their order in that file. This build step (postcss.config.mjs) cuts the built file:

   - app/globals.css, on every page: everything but the rules that need one theme;
   - components/storefront/themeStyles/<theme>.css, one line `@theme-styles <theme>;`: that theme's rules. The store asks for
     it (components/storefront/themeStyles.tsx), so it comes after globals.css. A shared rule that stood below a theme's
     rule and wins a tie with it only by standing there (the cart page, `hover:` and `md:` classes) would lose now: such
     a rule is written again in the theme's file, in its old place, for that theme's stores only. So every store looks
     as if the file were whole (scripts/theme-styles.test.ts holds it to that).

   A theme is what has a file in that folder; a theme without one keeps its rules in globals.css. */
import fs from "node:fs";
import path from "node:path";

const GLOBALS = path.join("app", "globals.css");
const DIR = path.join("components", "storefront", "themeStyles");
/* what is loaded after globals.css and draws inside a store too (ShopperPages.tsx, ReturnRequest.tsx): it stood below
   every theme as well */
const LATER = [path.join("components", "storefront", "shopperOrders.css"), path.join("components", "storefront", "returnForm.css")];

export const themeNames = (root = process.cwd()) => fs.readdirSync(path.join(root, DIR)).filter((f) => f.endsWith(".css")).map((f) => f.slice(0, -4));

/* ---- selectors ---- */

/** Where the string or bracket that opens at `i` ends */
function close(s, i) {
  if (s[i] === '"' || s[i] === "'") {
    for (let j = i + 1; j < s.length; j++) {
      if (s[j] === "\\") j++;
      else if (s[j] === s[i]) return j;
    }
  } else {
    const end = s[i] === "[" ? "]" : ")";
    for (let j = i + 1; j < s.length; j++) {
      if (s[j] === "\\") j++;
      else if (s[j] === end) return j;
      else if ("[(\"'".includes(s[j])) j = close(s, j);
    }
  }
  throw new Error(`theme styles: "${s}" does not close`);
}

/** "a, b:is(c, d)" → ["a", "b:is(c, d)"] */
function parted(s) {
  const out = [];
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if ("[(\"'".includes(s[i])) i = close(s, i);
    else if (s[i] === ",") {
      out.push(s.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(s.slice(from).trim());
  return out;
}

/** The simple selectors of one selector, in order: { kind, text, at, inside (the selectors in its brackets) } */
function simple(s) {
  const out = [];
  const name = /(?:\\[0-9a-f]{1,6}\s?|\\.|[\w-]|[\u0080-\uffff])*/iy;
  const word = (i) => {
    name.lastIndex = i;
    return i + name.exec(s)[0].length;
  };
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (c === "[") {
      const j = close(s, i) + 1;
      out.push({ kind: "attribute", text: s.slice(i, j), at: i });
      i = j;
    } else if (c === "." || c === "#") {
      const j = word(i + 1);
      out.push({ kind: c === "." ? "class" : "id", text: s.slice(i, j), at: i });
      i = j;
    } else if (c === ":") {
      const element = s[i + 1] === ":";
      let j = word(i + (element ? 2 : 1));
      const text = s.slice(i, j).toLowerCase();
      let inside;
      if (s[j] === "(") {
        const end = close(s, j);
        inside = s.slice(j + 1, end);
        j = end + 1;
      }
      out.push({ kind: element || /^:(before|after|first-line|first-letter)$/.test(text) ? "element" : "pseudo", text, at: i, inside });
      i = j;
    } else if (/[\w\\-]|[\u0080-\uffff]/.test(c)) {
      const j = word(i);
      out.push({ kind: "tag", text: s.slice(i, j), at: i });
      i = j;
    } else {
      if (!/[\s>+~*]/.test(c)) throw new Error(`theme styles: "${c}" in "${s}" is not read here (a rule inside a rule: write it out in full)`);
      if (c !== "*" && !(/\s/.test(c) && out.at(-1)?.kind === "gap")) out.push({ kind: "gap", text: c, at: i });
      i++;
    }
  }
  return out;
}

const LISTS = new Set([":is", ":where", ":not", ":has"]);

/** A selector's specificity as [ids, classes, tags] */
export function specificity(s) {
  const sum = [0, 0, 0];
  for (const p of simple(s)) {
    if (p.kind === "id") sum[0]++;
    else if (p.kind === "class" || p.kind === "attribute") sum[1]++;
    else if (p.kind === "tag" || p.kind === "element") sum[2]++;
    else if (p.kind === "pseudo" && !LISTS.has(p.text)) {
      if (p.inside && /\sof\s/.test(p.inside)) throw new Error(`theme styles: "of" is not counted: "${s}"`);
      sum[1]++;
    } else if (p.kind === "pseudo" && p.text !== ":where") {
      const most = parted(p.inside).map(specificity).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
      most.forEach((n, k) => (sum[k] += n));
    }
  }
  return sum;
}

/** The themes a selector needs one of, or null when it can match a store of no theme too */
export function themesOf(s, themes) {
  let need = null;
  for (const p of simple(s)) {
    let own = null;
    if (p.kind === "attribute") {
      const name = /^\[\s*data-sf-fx\s*~=\s*["']?([\w-]+)["']?\s*\]$/.exec(p.text)?.[1];
      if (name && themes.includes(name)) own = [name];
    } else if (p.text === ":is" || p.text === ":where" || p.text === ":has") {
      const each = parted(p.inside).map((x) => themesOf(x, themes));
      if (each.every(Boolean)) own = each.flat();
      /* the scope written on a rule for one theme (inTheme) covers what is inside that store, nothing around it */
      if (own && p.text === ":has") throw new Error(`theme styles: a rule outside the store: "${s}"`);
    }
    if (own) need = [...new Set([...(need ?? []), ...own])];
  }
  return need;
}

/** The same selector and specificity, only in stores of `theme` */
function inTheme(s, theme) {
  const parts = simple(s);
  const from = parts.findLastIndex((p) => p.kind === "gap") + 1;
  const at = parts.slice(from).find((p) => p.kind === "element")?.at ?? s.length;
  const own = `[data-sf-fx~="${theme}"]`;
  return `${s.slice(0, at)}:where(${own}, ${own} *)${s.slice(at)}`;
}

/* ---- which rules can say something else about the same thing ---- */

/** The groups a property is in: two rules that share none never overrule each other. Wide on purpose (`border-color` and
    `border-radius` are one group): a rule too many in a theme's file changes nothing, one too few would. */
function groups(prop) {
  if (prop.startsWith("--")) return [prop];
  const p = prop.toLowerCase().replace(/^-(webkit|moz|ms)-/, "");
  if (/^(inset|top|right|bottom|left)\b/.test(p)) return ["inset"];
  if (/^((min|max)-)?(width|height|inline-size|block-size)$/.test(p)) return ["size"];
  if (/gap$/.test(p)) return ["gap"];
  if (/^columns?\b/.test(p)) return ["column"];
  if (/^(place|align|justify)-/.test(p)) return ["align"];
  if (p === "line-height") return ["font"];
  if (/^(white-space|text-wrap)/.test(p)) return ["wrap"];
  if (p === "word-wrap" || p === "overflow-wrap") return ["overflow-wrap"];
  if (/^(box|line)-/.test(p) || p.startsWith("text-") || p.startsWith("grid-row") || p.startsWith("grid-column") || p === "grid-area") return p.startsWith("text-decoration") ? ["text-decoration"] : p.startsWith("grid-") ? ["grid-place"] : [p];
  return [p.split("-")[0]];
}

/* ---- the cut ---- */

/** Every rule in the order it is written, inside its @media and @supports; keyframes and fonts are not rules here */
function eachRule(root, visit) {
  root.walkRules((rule) => {
    for (let p = rule.parent; p; p = p.parent) if (p.type === "atrule" && /keyframes$/i.test(p.name)) return;
    /* cut with the rule around it, it would be gone without a word */
    const inside = rule.nodes.find((n) => n.type === "rule" || n.nodes);
    if (inside) throw inside.error(`theme styles: "${inside.selector ?? `@${inside.name}`}" is inside "${rule.selector}": write it out in full, as a rule of its own`);
    visit(rule);
  });
}

function dropEmpty(root) {
  root.walkComments((c) => c.remove());
  /* deepest first: a wrapper emptied by its last child goes too */
  const at = [];
  root.walkAtRules((a) => at.push(a));
  for (const a of at.reverse()) if (a.nodes && !a.nodes.length) a.remove();
}

/** Leaves the whole built file without the rules that need a theme */
export function keepShared(root, themes) {
  eachRule(root, (rule) => {
    const kept = rule.selectors.filter((s) => !themesOf(s, themes));
    if (!kept.length) rule.remove();
    else if (kept.length < rule.selectors.length) rule.selectors = kept;
  });
  dropEmpty(root);
}

/** Leaves the whole built file with one theme's rules, and the shared ones below them that a tie needs */
export function keepTheme(root, theme, themes) {
  /* what the rules kept so far set: "specificity|group|important" */
  const set = new Set();
  root.walkAtRules((a) => {
    if (!a.nodes || /^(font-face|property|page)$|keyframes$/i.test(a.name)) a.remove();
  });
  eachRule(root, (rule) => {
    const says = [];
    rule.each((d) => {
      if (d.type === "decl") for (const g of groups(d.prop)) says.push(`${g}|${!!d.important}`);
    });
    const kept = [];
    for (const s of rule.selectors) {
      const need = themesOf(s, themes);
      if (need && !need.includes(theme)) continue;
      const weight = specificity(s).join();
      const keys = says.map((x) => `${weight}|${x}`);
      if (!need && !keys.some((k) => set.has(k))) continue;
      keys.forEach((k) => set.add(k));
      kept.push(need?.length === 1 ? s : inTheme(s, theme));
    }
    if (kept.length) rule.selectors = kept;
    else rule.remove();
  });
  dropEmpty(root);
}

/* ---- the two plugins, one before Tailwind and one after ---- */

const themeAsked = (root) => {
  let theme;
  root.walkAtRules("theme-styles", (a) => {
    theme = a.params.trim();
  });
  return theme;
};
const asked = new WeakMap();

/* The whole file as Tailwind last built it: it takes seconds, and every theme cuts from the same one. Used again while no
   file it was made from (the ones Tailwind and wholeFile name in their messages) has changed. */
let built = null;
const stampOf = (messages) => {
  const dirs = new Set(messages.filter((m) => m.type === "dir-dependency").map((m) => m.dir));
  const files = messages.filter((m) => m.type === "dependency").map((m) => m.file);
  for (const dir of dirs) for (const f of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) if (f.isFile()) files.push(path.join(f.parentPath, f.name));
  return `${files.length} ${files.reduce((last, f) => Math.max(last, fs.statSync(f).mtimeMs), 0)}`;
};

/** Before Tailwind: a theme's one line becomes the whole file, so the same classes are built below it */
export const wholeFile = () => ({
  postcssPlugin: "theme-styles-whole-file",
  Once(root, { result, parse }) {
    const theme = themeAsked(root);
    if (!theme) return;
    if (!themeNames().includes(theme)) throw root.error(`No theme is called "${theme}"`);
    root.removeAll();
    const made = built && stampOf(built.messages) === built.stamp ? built : null;
    asked.set(result, { theme, made });
    if (made) return;
    for (const file of [GLOBALS, ...LATER]) {
      const full = path.resolve(file);
      root.append(parse(fs.readFileSync(full, "utf8"), { from: full }).nodes);
      /* (where Tailwind puts the `hover:` and `md:` classes by itself: at the end of globals.css) */
      if (file === GLOBALS) root.append({ name: "tailwind", params: "variants" });
      result.messages.push({ type: "dependency", plugin: "theme-styles", file: full, parent: result.opts.from });
    }
  },
});
wholeFile.postcss = true;

/** After Tailwind: only the part asked for is left */
export const cut = () => ({
  postcssPlugin: "theme-styles-cut",
  Once(root, { result }) {
    const { theme, made } = asked.get(result) ?? {};
    if (!theme) {
      if (path.relative(process.cwd(), result.opts.from ?? "") === GLOBALS) keepShared(root, themeNames());
      return;
    }
    if (made) {
      root.append(made.root.clone().nodes);
      for (const m of made.messages) result.messages.push({ ...m, parent: result.opts.from });
    } else {
      const messages = result.messages.filter((m) => /^(dir-)?dependency$/.test(m.type));
      built = { root: root.clone(), messages, stamp: stampOf(messages) };
    }
    keepTheme(root, theme, themeNames());
  },
});
cut.postcss = true;
