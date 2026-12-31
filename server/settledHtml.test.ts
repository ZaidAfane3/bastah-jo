/* A page sent in steps, put in one piece (settledHtml.ts): what React itself sends when it is asked for the whole page. The
   steps are React's own (react-dom/server), so a newer React that writes them another way fails here, not on a store. */
import { PassThrough } from "node:stream";
import { createElement as h, lazy, Suspense, use, type ReactNode } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { expect, it } from "vitest";
import { settledHtml } from "./settledHtml";

const after = (ms: number) => new Promise<string>((ok) => setTimeout(() => ok(`came ${ms}`), ms));
/* a page with a loading screen, in it parts that come later still, one within another, and one only the browser draws */
function page(): ReactNode {
  const [first, second, third] = [after(20), after(40), after(60)];
  const Late = ({ what, children }: { what: Promise<string>; children?: ReactNode }) => h("p", null, use(what), " $& <b>&", children);
  const Later = lazy(() => second.then(() => ({ default: () => h("div", null, h("div", null, "lazy"), "ok") })));
  return h(
    "html",
    null,
    h("head", null, h("meta", { charSet: "utf-8" })),
    h(
      "body",
      null,
      h("div", { hidden: true }, h(Suspense, null, h(Late, { what: third }))),
      h(
        Suspense,
        { fallback: h("div", null, h(Suspense, { fallback: null }, "loading")) },
        h(Late, { what: first }),
        h("section", null, h(Suspense, { fallback: h("i", null, "wait") }, h(Later), h(Late, { what: third }, h("div", null, "deep")))),
      ),
      h("noscript", null, "end"),
    ),
  );
}
const NEXT = '<script id="_R_">start()</script>';
const drawn = (whole: boolean, what = page()) =>
  new Promise<string>((ok, no) => {
    let html = "";
    const out = new PassThrough().on("data", (d) => (html += String(d))).on("end", () => ok(html));
    const s = renderToPipeableStream(what, { onError: no, [whole ? "onAllReady" : "onShellReady"]: () => void s.pipe(out) });
  });
/* as Next adds its start script after the frame, and the ending last */
const sent = async (what = page()) => {
  const html = (await drawn(false, what)).replace("</body></html>", "");
  const frame = html.indexOf("</noscript>") + "</noscript>".length;
  return `${html.slice(0, frame)}${NEXT}${html.slice(frame)}</body></html>`;
};
/* React's own small script that notes when the page was first shown is only in the one in steps */
const plain = (html: string | null) => html?.replace(NEXT, "").replace(/<script[^>]*>requestAnimationFrame\([\s\S]*?<\/script>/g, "");

it("is what React sends when the whole page is waited for", async () => {
  const steps = await sent();
  expect(steps).toContain("<!--$?-->");
  expect(steps).toContain("$RC(");
  const one = settledHtml(steps);
  expect(one).not.toMatch(/\$R[CS]/);
  expect(plain(one)).toBe(plain(await drawn(true)));
});

it("the style files a part waits for go in the head, each after its group, as when the whole page is waited for", async () => {
  const css = (href: string, precedence: string, more = {}) => h("link", { rel: "stylesheet", href, precedence, ...more });
  const Styled = ({ what, children }: { what: Promise<string>; children?: ReactNode }) => h("p", null, use(what), children);
  const styled = () => {
    const [first, second] = [after(20), after(40)];
    return h(
      "html",
      null,
      h("head", null, h("meta", { charSet: "utf-8" })),
      h(
        "body",
        null,
        css("/base.css", "next"),
        h(Suspense, { fallback: "wait" }, h(Styled, { what: first }, css("/base.css", "next"), css("/t.css?a=1&b=2", "dynamic", { media: "screen" }), css("/more.css", "next"))),
        h(Suspense, { fallback: "wait" }, h(Styled, { what: second }, css("/t.css?a=1&b=2", "dynamic", { media: "screen" }), css("/last.css", "dynamic"))),
        h("noscript", null, "end"),
      ),
    );
  };
  const steps = await sent(styled());
  expect(steps.match(/\$RR\("B/g)).toHaveLength(2);
  const one = settledHtml(steps);
  expect(one).not.toMatch(/\$R[CSR]/);
  /* (in steps, React also told the browser early that these files are coming: said again, it changes nothing) */
  expect(plain(one)?.replace(/<link rel="preload" as="style"[^>]*>/g, "")).toBe(plain(await drawn(true, styled())));
  /* a list it can't read, or no style file to put them after */
  expect(settledHtml(steps.replace('"dynamic"', "7"))).toBeNull();
  expect(settledHtml(steps.replaceAll('data-precedence="next"', ""))).toBeNull();
});

it("what came ahead of the page stays ahead of it, in the head, and Next's own scripts stay after it", () => {
  const html =
    `<html><head></head><body><!--$?--><template id="B:0"></template>wait<!--/$-->${NEXT}<script src="/a.js" async=""></script><script>self.__next_f.push([1,"a"])</script>` +
    `<title>T</title><meta name="description" content="d"/><link rel="preload" href="/f"/><script>boot()</script><div hidden id="S:0"><div>store</div></div><script>$RC=function(a){x("</div>");};$RC("B:0","S:0")</script><script>self.__next_f.push([1,"b"])</script></body></html>`;
  expect(settledHtml(html)).toBe(
    `<html><head><title>T</title><meta name="description" content="d"/><link rel="preload" href="/f"/><script>boot()</script></head><body><!--$--><div>store</div><!--/$-->${NEXT}<script src="/a.js" async=""></script><script>self.__next_f.push([1,"a"])</script><script>self.__next_f.push([1,"b"])</script></body></html>`,
  );
});

it("anything it doesn't know gives nothing, never half a page", async () => {
  const good = await sent();
  for (const bad of [
    good.replace("</body></html>", ""),
    good.replace("</body></html>", "<p>more</p></body></html>"),
    good.replace(/<script>[^<]*\$RC\("[^<]*<\/script>/, ""),
    good.replace("</body></html>", '<script>$RX("B:9","1")</script></body></html>'),
    good.replace("</body></html>", '<script>$RC("B:9","S:9")</script></body></html>'),
    good.replace(/<div hidden id="S:/, '<svg hidden id="S:'),
    good.replace(/<script id="_R_">[\s\S]*?<\/script>/g, ""),
    "",
  ])
    expect(settledHtml(bad)).toBeNull();
});
