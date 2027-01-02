/* A message kept on the screen is kept as how to say it (components/message.ts), so a switch of the language changes it too.
   Ready words kept in a useState stayed in the old language: about 160 places did (language check, 1 Jan 2027). Every page of
   the dashboard, Diwan, the store and the website is read here; useMsg, useMsgs, useSaid, useBoxErrors and useDiwanMsg refuse
   ready words by their types, and their functions must not say words picked before the switch. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");
/* questions and short notes: a question's window covers the switch, and a short note is gone in a few seconds; a name put in a
   box for him to change; the sample store, made again at a switch; a chat typed out as a picture (the website) */
const PASSING = /^(setAsk|setToast|setThemeName|setNaming|setShowcase|setTyped)$/;
/* (the page's editor takes its messages away when the language changes) */
const CLEARS = new Set(["components/InfoPageEditor.tsx"]);

const codeIn = (dir: string): string[] =>
  readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => {
    const p = `${dir}/${f.name}`;
    return f.isDirectory() ? codeIn(p) : /\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name) ? [p] : [];
  });

const SAYS = /^use(Msgs?|Said|BoxErrors|DiwanMsg)\b/;
const isLang = (n: ts.Node) => ts.isIdentifier(n) && n.text === "lang";

/** What a file keeps in the language of the moment: `kept`, ready words in a useState; `old`, a message that says words picked
    before the switch */
function readyWords(file: string, text: string): { kept: string[]; old: string[] } {
  if (!/\buse(State|Msgs?|Said|BoxErrors|DiwanMsg)\b/.test(text)) return { kept: [], old: [] };
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = { kept: [] as string[], old: [] as string[] };
  const at = (n: ts.Node) => `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}: ${n.getText(sf).replace(/\s+/g, " ").slice(0, 90)}`;
  const states = new Set<string>(), says = new Set<string>();
  /* every name with the block it is for, and whether it is a table of words in the language of the moment */
  const names = new Map<string, { block: ts.Node; table: boolean }[]>();
  const name = (at: ts.Node, n: ts.BindingName, table: boolean): void => {
    if (!ts.isIdentifier(n)) return n.elements.forEach((e) => ts.isBindingElement(e) && name(at, e.name, false));
    let block = at.parent;
    while (!ts.isBlock(block) && !ts.isFunctionLike(block) && !ts.isSourceFile(block)) block = block.parent;
    names.set(n.text, [...(names.get(n.text) ?? []), { block, table }]);
  };
  const isTable = (n: ts.Node): boolean => {
    if (!ts.isIdentifier(n)) return false;
    const seen = (names.get(n.text) ?? []).filter((x) => x.block.pos <= n.pos && n.end <= x.block.end);
    return !!seen.sort((a, b) => b.block.pos - a.block.pos)[0]?.table;
  };
  /* words[lang], content[lang].signup, passwordError[why][lang] */
  const picks = (n: ts.Node): boolean =>
    ts.isElementAccessExpression(n) ? isLang(n.argumentExpression) || picks(n.expression) : (ts.isPropertyAccessExpression(n) || ts.isCallExpression(n) || ts.isNonNullExpression(n)) && picks(n.expression);
  const each = (n: ts.Node, f: (n: ts.Node) => void): void => {
    f(n);
    ts.forEachChild(n, (c) => each(c, f));
  };
  each(sf, (n) => {
    if (ts.isVariableDeclaration(n) || ts.isParameter(n)) name(n, n.name, !!n.initializer && picks(n.initializer));
    if (!ts.isVariableDeclaration(n) || !n.initializer) return;
    const [is, set] = ts.isArrayBindingPattern(n.name) ? n.name.elements : [];
    if (!set || !ts.isBindingElement(set)) return;
    const by = n.initializer.getText(sf);
    if (/^useState\b/.test(by)) states.add(set.name.getText(sf));
    /* what a box or a form got wrong, kept as a string: its words came ready from somewhere */
    if (/^(err|errs|errors?|problem|\w+Error)$/.test(is.getText(sf)) && /^useState(\(""\)|<(string>|.*(Record<.*string>|\?: string)).*)$/.test(by)) out.kept.push(at(n));
    if (SAYS.test(by)) says.add(set.name.getText(sf));
  });
  const fromTable = (n: ts.Node): boolean => (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n) || ts.isCallExpression(n)) && (isTable(n.expression) || fromTable(n.expression));
  const quoted = (n: ts.Node) => ts.isStringLiteralLike(n) || ts.isTemplateExpression(n);
  const ready = (n: ts.Node): boolean => {
    if (ts.isParenthesizedExpression(n)) return ready(n.expression);
    if (ts.isConditionalExpression(n)) return (/^lang ===/.test(n.condition.getText(sf)) && quoted(n.whenTrue)) || ready(n.whenTrue) || ready(n.whenFalse);
    if (ts.isBinaryExpression(n)) return ready(n.left) || ready(n.right);
    if (ts.isTemplateExpression(n)) return n.templateSpans.some((x) => ready(x.expression));
    if (ts.isObjectLiteralExpression(n)) return n.properties.some((x) => (ts.isPropertyAssignment(x) ? ready(x.initializer) : ts.isSpreadAssignment(x) && ready(x.expression)));
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "t") return n.arguments.length === 2 && n.arguments.every(quoted);
    return picks(n) || fromTable(n);
  };
  each(sf, (n) => {
    if (!ts.isCallExpression(n) || !ts.isIdentifier(n.expression) || !n.arguments[0]) return;
    const to = n.expression.text;
    if (states.has(to) && !PASSING.test(to) && ready(n.arguments[0])) out.kept.push(at(n));
    if (!says.has(to)) return;
    /* ready words, or a helper asked for them now: whyRefused(lang, r), saveFailWords(t, …) */
    const now = (x: ts.Node): boolean => ready(x) || (ts.isCallExpression(x) ? x.arguments.some((a) => isLang(a) || (ts.isIdentifier(a) && a.text === "t")) : (ts.isBinaryExpression(x) && (now(x.left) || now(x.right))) || (ts.isConditionalExpression(x) && (now(x.whenTrue) || now(x.whenFalse))));
    if (now(n.arguments[0])) return void out.kept.push(at(n));
    each(n.arguments[0], (f) => {
      if (!ts.isArrowFunction(f) || !/^[lt]$/.test(f.parameters[0]?.name.getText(sf) ?? "")) return;
      let stale = false;
      each(f.body, (x) => {
        if (!ts.isIdentifier(x)) return;
        const named = (ts.isPropertyAccessExpression(x.parent) && x.parent.name === x) || (ts.isPropertyAssignment(x.parent) && x.parent.name === x);
        if (!named && (isLang(x) || isTable(x))) stale = true;
      });
      if (stale) out.old.push(at(n));
    });
  });
  return out;
}

describe("messages on the screen follow a switch of the language", () => {
  it("no page keeps ready words, nor says words picked before the switch", () => {
    const files = ["app", "components"].flatMap(codeIn).filter((f) => !CLEARS.has(f));
    expect(files.length).toBeGreaterThan(400);
    const found = files.map((f) => readyWords(f, readFileSync(path.join(ROOT, f), "utf8")));
    expect({ kept: found.flatMap((x) => x.kept), old: found.flatMap((x) => x.old) }).toEqual({ kept: [], old: [] });
  }, 60_000);
  it("finds the ways it was written", () => {
    const page = (line: string) => `const w = words[lang]; const c = content[lang].signup; const [it, setErr] = useState(""); const [said, say] = useSaid(x, lang); const [ask, setAsk] = useState(null);\n${line}`;
    for (const line of ["setErr(w.short)", "setErr(bad ? c.errServer : \"\")", "setErr(words[lang].short)", "setErr({ tone: \"bad\", text: w.failed(3) })", "setErr(lang === \"ar\" ? \"قصير\" : \"Short\")", "setErr(t(\"Not saved.\", \"لم يُحفظ.\"))"])
      expect(readyWords("a.tsx", page(line)).kept, line).toHaveLength(1);
    for (const line of ["const [err, set] = useState(\"\");", "const [errors, set] = useState<Partial<Record<Box, string>>>({});"]) expect(readyWords("a.tsx", line).kept, line).toHaveLength(1);
    for (const line of ["say(w.short)", "say(saveFailWords(t, r))", "say(why || whyRefused(lang, r))"]) expect(readyWords("a.tsx", page(line)).kept, line).toHaveLength(1);
    for (const line of ["say((l) => w.short)", "say((l) => whyRefused(lang, r))"]) expect(readyWords("a.tsx", page(line)).old, line).toHaveLength(1);
    for (const line of ["setErr(\"\")", "setErr({ text: (l) => words[l].short })", "say((l) => words[l].short)", "setAsk({ title: w.sure })"]) expect(readyWords("a.tsx", page(line)), line).toEqual({ kept: [], old: [] });
  });
});
