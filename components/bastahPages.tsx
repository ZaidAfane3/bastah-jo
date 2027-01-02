import Link from "next/link";
import { Fragment } from "react";

/* Pages Bastah's team publishes for merchants (guides, news, rules), read in the merchant dashboard at /from-bastah.
   Made in Diwan's marketing pages (/diwan/pages). Shared by the server (the rules) and the pages (the limits and how a
   page's text is shown).

   A page's text is plain text, never HTML:
   - a blank line starts a new paragraph
   - a line starting with "## " is a heading
   - lines starting with "- " are a list
   - [words](https://… or /path) is a link (only web addresses and Bastah's own pages; anything else stays plain text)

   The website's blog (components/site/blog.tsx) has three more, with `article`:
   - a line starting with "### " is a smaller heading
   - lines starting with "1. ", "2. "... are a numbered list
   - lines of "| cell | cell |" are a table; the first line is its heads, and each row's first cell names the row */

export * from "./bastahPageRules";

const LINK = /\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)/g;
/** A link a page may have: a web address, or a page of Bastah itself (/path, never //other-site) */
const safeHref = (h: string) => /^https?:\/\/[^\s]+$/i.test(h) || /^\/(?!\/)[^\s]*$/.test(h);

function Inline({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of Array.from(text.matchAll(LINK))) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const [whole, words, href] = m;
    if (!safeHref(href)) out.push(whole);
    else if (href.startsWith("/"))
      out.push(<Link key={at} href={href} className="font-semibold text-primary underline underline-offset-2">{words}</Link>);
    else
      out.push(<a key={at} href={href} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-primary underline underline-offset-2">{words}</a>);
    last = at + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

type Block = { kind: "p"; lines: string[] } | { kind: "h"; text: string } | { kind: "h3"; text: string } | { kind: "ul"; items: string[] } | { kind: "ol"; items: string[] } | { kind: "table"; rows: string[][] };

function blocksOf(text: string, article: boolean): Block[] {
  const blocks: Block[] = [];
  let cur: Block | null = null;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      cur = null;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push({ kind: "h", text: line.slice(3).trim() });
      cur = null;
    } else if (article && line.startsWith("### ")) {
      blocks.push({ kind: "h3", text: line.slice(4).trim() });
      cur = null;
    } else if (article && /^\d+\. /.test(line)) {
      const item = line.replace(/^\d+\. /, "");
      if (cur?.kind === "ol") cur.items.push(item);
      else blocks.push((cur = { kind: "ol", items: [item] }));
    } else if (article && /^\|.*\|$/.test(line)) {
      const row = line.slice(1, -1).split("|").map((c) => c.trim());
      if (cur?.kind === "table") cur.rows.push(row);
      else blocks.push((cur = { kind: "table", rows: [row] }));
    } else if (/^\s*- /.test(line)) {
      const item = line.replace(/^\s*- /, "");
      if (cur?.kind === "ul") cur.items.push(item);
      else blocks.push((cur = { kind: "ul", items: [item] }));
    } else if (cur?.kind === "p") cur.lines.push(line);
    else blocks.push((cur = { kind: "p", lines: [line] }));
  }
  return blocks;
}

/** A table of an article. On a phone each row is a card, its cells under each other with their heads beside them
    (site/blog.css); the roles keep it a table for screen readers there too. */
function BodyTable({ rows: [heads, ...rows] }: { rows: string[][] }) {
  return (
    <table className="bl-table" role="table">
      <thead role="rowgroup">
        <tr role="row">
          {heads.map((h, i) => <th key={i} scope="col" role="columnheader"><Inline text={h} /></th>)}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((r, i) => (
          <tr key={i} role="row">
            {r.map((c, j) =>
              j === 0 ? <th key={j} scope="row" role="rowheader"><Inline text={c} /></th> : <td key={j} role="cell" data-head={heads[j]}><Inline text={c} /></td>,
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A page's text, shown safely (React text only). `article`: a post of the website's blog */
export function PageBody({ text, className = "", article = false }: { text: string; className?: string; article?: boolean }) {
  return (
    /* a long word with no space (a link, a code) wraps instead of running out of the page */
    <div className={`space-y-4 break-words text-[15px] leading-relaxed [overflow-wrap:anywhere] ${className}`}>
      {blocksOf(text, article).map((b, i) =>
        b.kind === "h" ? (
          <h2 key={i} className="pt-2 text-lg font-extrabold"><Inline text={b.text} /></h2>
        ) : b.kind === "h3" ? (
          <h3 key={i} className="pt-1 text-base font-bold"><Inline text={b.text} /></h3>
        ) : b.kind === "table" ? (
          <BodyTable key={i} rows={b.rows} />
        ) : b.kind === "ol" ? (
          <ol key={i} className="list-decimal space-y-1.5 ps-5">
            {b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}
          </ol>
        ) : b.kind === "ul" ? (
          <ul key={i} className="list-disc space-y-1.5 ps-5">
            {b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}
          </ul>
        ) : (
          <p key={i}>
            {b.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Inline text={l} />
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
