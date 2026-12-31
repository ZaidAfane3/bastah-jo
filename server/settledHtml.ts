/* A page in one piece from a page sent in steps. Next sends a page as soon as its frame is drawn: where the page itself goes
   there is a "loading" screen, the page comes after it, hidden, and a small script puts it in its place. A page kept for
   many visitors (server/keptStorePages.ts) is all there already, so it is put in its place here, as that script would: the
   browser then shows it from its first bytes, not from its last.

   React's own marks are read (react-dom's server, the same in every version since 19): a part still to come is
   <!--$?--><template id="B:1"></template>its loading screen<!--/$-->, or <template id="P:2"></template>; it comes in
   <div hidden id="S:1">, and $RC("B:1","S:1") or $RS("S:2","P:2") puts it in its place. $RR("B:1","S:1",[["/a.css","dynamic"]])
   does as $RC once the style files it names are loaded: they go in the head here. Anything that isn't exactly this
   (a newer version may write it another way) gives null, and nothing is kept: every visit is then drawn for itself. */

const HIDDEN = /<div hidden id="(S:[0-9a-f]+)">/;
const SCRIPT = /<script>([\s\S]*?)<\/script>/g;
/* the script that puts a part in its place, after what defines it the first time */
const PLACED = /^(?:\$R[A-Z]+=[\s\S]*;)?\$R(?:([CS])\("([BPS]:[0-9a-f]+)","([BPS]:[0-9a-f]+)"|(R)\("(B:[0-9a-f]+)","(S:[0-9a-f]+)",(\[[^\n]*\]))\)$/;
/* where the frame ends and the scripts begin */
const FRAME_END = /<script>requestAnimationFrame\(function\(\)\{\$RT=|<script(?: [^>]*)? id="_R_"/;
/* what follows the frame: scripts, links and the page's title and descriptions, nothing else */
const LOOSE = /<script\b[^>]*>[\s\S]*?<\/script>|<title>[^<]*<\/title>|<(?:link|meta)\b[^>]*>/y;

/* the end of the element or the part that is open at `from`: both kinds of marks, and the one that closes */
function closeOf(html: string, from: number, open: RegExp): { at: number; end: number } | null {
  const marks = new RegExp(open.source, "g");
  marks.lastIndex = from;
  let depth = 1;
  for (let m = marks.exec(html); m; m = marks.exec(html)) {
    depth += m[0].startsWith("</") || m[0].startsWith("<!--/") ? -1 : 1;
    if (!depth) return { at: m.index, end: marks.lastIndex };
  }
  return null;
}
const DIV = /<div\b|<\/div>/;
const PART = /<!--\$[?!~]?-->|<!--\/\$-->/;

const inQuotes = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const STYLES = /<link\b[^>]*\bdata-precedence="([^"]*)"[^>]*>/g;

/* The head with the style files a part waits for, each after the last of its group (a new group after them all), as
   React's script puts them: [address, group, name, value, name, value...], or [address] when the page has it already. */
function withStyles(head: string, list: string): string | null {
  let files: unknown;
  try {
    files = JSON.parse(list);
  } catch {
    return null;
  }
  for (const file of Array.isArray(files) ? files : [null]) {
    if (!Array.isArray(file) || !file.length || !file.every((x) => typeof x === "string")) return null;
    const [href, group, ...more] = file.map(inQuotes);
    const there = [...head.matchAll(STYLES)];
    if (there.some((m) => m[0].includes(` href="${href}"`))) continue;
    const after = there.findLast((m) => m[1] === group) ?? there.at(-1);
    if (group === undefined || more.length % 2 || !after) return null;
    let link = `<link rel="stylesheet" href="${href}"`;
    for (let i = 0; i < more.length; i += 2) link += ` ${more[i]}="${more[i + 1]}"`;
    const at = after.index + after[0].length;
    head = `${head.slice(0, at)}${link} data-precedence="${group}"/>${head.slice(at)}`;
  }
  return head;
}

export function settledHtml(html: string): string | null {
  const places: { kind: string; to: string; from: string }[] = [];
  const styles: string[] = [];
  let odd = false;
  let rest = html.replace(SCRIPT, (script, code: string) => {
    const p = PLACED.exec(code);
    if (p?.[4]) {
      places.push({ kind: "C", to: p[5], from: p[6] });
      styles.push(p[7]);
    } else if (p) places.push(p[1] === "C" ? { kind: "C", to: p[2], from: p[3] } : { kind: "S", to: p[3], from: p[2] });
    else if (/^\$R/.test(code)) odd = true;
    return p ? "" : script;
  });
  if (odd) return null;

  const parts = new Map<string, string>();
  for (let m = HIDDEN.exec(rest); m; m = HIDDEN.exec(rest)) {
    const close = closeOf(rest, m.index + m[0].length, DIV);
    if (!close || parts.has(m[1])) return null;
    parts.set(m[1], rest.slice(m.index + m[0].length, close.at));
    rest = rest.slice(0, m.index) + rest.slice(close.end);
  }

  const begins = FRAME_END.exec(rest)?.index ?? -1;
  if (begins < 0) return null;
  let tail = rest.slice(begins);
  parts.set("", rest.slice(0, begins));
  for (const { kind, to, from } of places) {
    const came = parts.get(from);
    if (came === undefined) return null;
    parts.delete(from);
    const place = `${kind === "C" ? "<!--$?-->" : ""}<template id="${to}"></template>`;
    const [name, text] = [...parts].find(([, t]) => t.includes(place)) ?? [];
    if (name === undefined || text === undefined) return null;
    const at = text.indexOf(place);
    if (kind === "S") parts.set(name, text.slice(0, at) + came + text.slice(at + place.length));
    else {
      const close = closeOf(text, at + place.length, PART);
      if (!close) return null;
      parts.set(name, `${text.slice(0, at)}<!--$-->${came}${text.slice(close.at)}`);
    }
  }
  const frame = parts.get("") ?? "";
  if (parts.size !== 1 || /<!--\$\?-->|<template id="[BP]:/.test(frame)) return null;

  /* The page's title and descriptions, and what it asked to have before it (its font, its pictures, the store's own small
     scripts: StoreBootScript.tsx), came after the frame but ahead of the page: they go in the head, where a page drawn in
     one go has them, so they are still ahead of it. Next's own scripts stay after. */
  const first: string[] = [];
  const last: string[] = [];
  LOOSE.lastIndex = 0;
  let done = 0;
  for (let m = LOOSE.exec(tail); m; m = LOOSE.exec(tail)) {
    done = LOOSE.lastIndex;
    const own = /^<script>(?!\(?self\.__next_f|requestAnimationFrame\(function\(\)\{\$RT=)/.test(m[0]);
    (own || !m[0].startsWith("<script") ? first : last).push(m[0]);
  }
  tail = tail.slice(done);
  const head = frame.indexOf("</head>");
  if (tail !== "</body></html>" || head < 0) return null;
  let top: string | null = frame.slice(0, head);
  for (const list of styles) if ((top = withStyles(top, list)) === null) return null;
  return top + first.join("") + frame.slice(head) + last.join("") + tail;
}
