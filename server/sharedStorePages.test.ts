/* Visitors of one moment share a drawing of a store's page (sharedStorePages.ts). The page itself is a stand-in, but for how
   React writes a part that failed. */
import { PassThrough } from "node:stream";
import { createElement as h, Suspense, use } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { StoreVariant } from "@/components/storeVariant";
import { askedAgain, SHARED, sharedStorePage } from "./sharedStorePages";

const V: StoreVariant = { search: "", lang: "ar", phone: false, asks: false, host: "" };
let now = 1_000_000;
let n = 0;
let slug: string;
let asked: { url: string; headers: Record<string, string>; end: (page?: string | Error, init?: ResponseInit) => void }[];
const HTML = { headers: { "content-type": "text/html; charset=utf-8", "x-frame-options": "SAMEORIGIN", "content-encoding": "gzip", date: "x" } };
beforeEach(() => {
  slug = `store-${++n}`;
  now += 100_000;
  asked = [];
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("fetch", (url: string, o: { headers: Record<string, string> }) => new Promise<Response>((ok, no) => {
    const k = asked.length + 1;
    asked.push({ url, headers: o.headers, end: (page = `<html>${k}</html>`, init) => (page instanceof Error ? no(page) : ok(new Response(page, { ...HTML, ...init }))) });
  }));
});
afterEach(() => void (vi.unstubAllGlobals(), vi.restoreAllMocks()));
/* as middleware.ts asks: for the shared page only when another asked just before */
const visit = async (v = V, s = slug) => (askedAgain(s, v) ? (await sharedStorePage(s, v))?.body.toString() ?? null : null);

it("the first visit is drawn for itself; those of the same moment share the next drawing", async () => {
  expect(await visit()).toBeNull();
  expect(asked).toHaveLength(0);
  const waiting = Array.from({ length: 50 }, () => visit());
  expect(asked).toHaveLength(1);
  asked[0].end("<html>سلام</html>");
  expect(new Set(await Promise.all(waiting))).toEqual(new Set(["<html>سلام</html>"]));
  expect(await visit()).toBe("<html>سلام</html>");
  expect(asked).toHaveLength(1);
});

it("nobody gets a drawing that began more than a second before he asked, however long it took and however many ask", async () => {
  await visit();
  const began: number[] = [];
  const late: Promise<void>[] = [];
  /* a visit every 90 ms for a minute, each drawing taking 0 to 2.6 seconds */
  for (let i = 0; i < 660; i++) {
    now += 90;
    const at = now;
    const page = visit();
    while (began.length < asked.length) began.push(now);
    late.push(page.then((p) => {
      const k = Number(/\d+/.exec(p ?? "")?.[0]);
      expect(at - began[k - 1]).toBeGreaterThanOrEqual(0);
      expect(at - began[k - 1]).toBeLessThan(SHARED);
    }));
    asked.forEach((a, k) => now - began[k] >= (k % 14) * 200 && a.end());
  }
  asked.forEach((a) => a.end());
  await Promise.all(late);
  expect(asked.length).toBeLessThan(62);
});

it("a visit a second after the last one is a first one again, and what was shared is gone", async () => {
  await visit();
  const one = visit();
  asked[0].end();
  expect(await one).toBe("<html>1</html>");
  now += SHARED;
  expect(await visit()).toBeNull();
  expect(asked).toHaveLength(1);
});

it("each variant and each store has its own", async () => {
  const all: [StoreVariant, string][] = [[V, slug], [{ ...V, lang: "en" }, slug], [{ ...V, phone: true }, slug], [{ ...V, asks: true }, slug], [{ ...V, search: "?p=3" }, slug], [{ ...V, search: "?p=4" }, slug], [{ ...V, host: "www.example.com" }, slug], [V, `${slug}-b`]];
  for (const [v, s] of all) expect(await visit(v, s)).toBeNull();
  const pages = all.map(([v, s]) => visit(v, s));
  expect(asked).toHaveLength(all.length);
  asked.forEach((a) => a.end());
  expect(await Promise.all(pages)).toEqual(all.map((_, i) => `<html>${i + 1}</html>`));
  expect(asked[4].url).toMatch(new RegExp(`/${slug}\\?p=3$`));
  expect(asked[6].headers["x-bastah-store-host"]).toBe("www.example.com");
});

it("the page goes on exactly as it was sent, with its own headers", async () => {
  await visit();
  const page = sharedStorePage(slug, V);
  asked[0].end('<html>\u2028 $& "clock\\":1</html>');
  expect((await page)?.body.toString()).toBe('<html>\u2028 $& "clock\\":1</html>');
  expect(JSON.parse((await page)?.headers ?? "")).toEqual([["content-type", "text/html; charset=utf-8"], ["x-frame-options", "SAMEORIGIN"]]);
});

const drawnByReact = (fails: "before" | "after" | "never") =>
  new Promise<string>((ok) => {
    let html = "";
    const slow = fails === "never" ? Promise.resolve("fine") : new Promise<string>((_, no) => setTimeout(() => no(new Error("x")), 20));
    const Part = () => h("p", null, use(slow));
    const out = new PassThrough().on("data", (d) => (html += String(d))).on("end", () => ok(html));
    const s = renderToPipeableStream(h("html", null, h("body", null, h(Suspense, { fallback: "wait" }, h(Part)))), { onError: () => "123", [fails === "after" ? "onShellReady" : "onAllReady"]: () => void s.pipe(out) });
  });

it("a page that isn't whole, failed in part, or sets a cookie is shared with nobody, and tried again the next second only", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const html = { "content-type": "text/html" };
  const bad: [string | Error, ResponseInit?][] = [
    ["<html>half"], [new Error("down")], ["<html></html>", { status: 500 }], ["<html></html>", { headers: { "content-type": "text/plain" } }],
    ["<html></html>", { headers: { ...html, "set-cookie": "a=b" } }], [await drawnByReact("before")], [await drawnByReact("after")],
  ];
  for (const [page, init] of bad) {
    slug = `store-${++n}`;
    asked = [];
    await visit();
    const waiting = [visit(), visit(), visit()];
    asked[0].end(page, init);
    expect(await Promise.all(waiting), String(page)).toEqual([null, null, null]);
    expect(await visit()).toBeNull();
    expect(asked).toHaveLength(1);
    now += SHARED - 1;
    await visit();
    now += 1;
    const again = visit();
    asked[1].end(await drawnByReact("never"));
    expect(await again).toContain("fine");
  }
});
