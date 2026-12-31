/* Which visits middleware.ts gives a kept page (server/keptStorePages.ts), and what becomes of the others. This server's
   own routes are stand-ins. */
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { KEPT_HEADERS } from "@/components/storeVariant";
import { middleware } from "@/middleware";

let asked: string[];
let answer: () => Response | Promise<Response>;
const keptPage = () =>
  new Response("<html>kept</html>", { headers: { "content-type": "application/octet-stream", [KEPT_HEADERS]: JSON.stringify([["content-type", "text/html; charset=utf-8"], ["x-frame-options", "SAMEORIGIN"], ["link", "</a>; rel=preload"], ["link", "</b>; rel=preload"]]) } });
beforeEach(() => {
  vi.unstubAllEnvs();
  asked = [];
  answer = keptPage;
  vi.stubGlobal("fetch", async (to: URL) => {
    asked.push(to.pathname + to.search);
    if (to.pathname.startsWith("/api/store-page/")) return answer();
    if (to.pathname.startsWith("/api/store-exists/")) return Response.json({ result: "ok" });
    return new Response("<p>not here</p>", { headers: { "content-type": "text/html" } });
  });
});
const visit = (path = "/yasmin", headers: Record<string, string> = {}, method = "GET") =>
  middleware(new NextRequest(`https://bastah.co${path}`, { method, headers: { host: "bastah.co", "user-agent": "Mozilla/5.0 (iPhone) Mobile", "accept-encoding": "gzip, br", ...headers } }));

it("a kept page is given as it is, with its own headers", async () => {
  const r = await visit();
  expect(r.status).toBe(200);
  expect(Object.fromEntries(r.headers)).toEqual({ "content-type": "text/html; charset=utf-8", "x-frame-options": "SAMEORIGIN", link: "</a>; rel=preload, </b>; rel=preload" });
  expect(await r.text()).toBe("<html>kept</html>");
  expect(asked).toHaveLength(1);
});

it("it is asked for in the visit's own variant", async () => {
  await visit("/Yasmin?p=3&fbclid=abc", { cookie: "seen-lang=en", "cf-ipcountry": "JO" });
  const u = new URL(asked[0], "http://x");
  expect(u.pathname).toBe("/api/store-page/yasmin");
  expect(Object.fromEntries(u.searchParams)).toEqual({ search: "?p=3", lang: "en", phone: "1", asks: "0", host: "" });
});

it("no kept page: the visit goes on to the page, and a store that isn't there is still a 404", async () => {
  for (const no of [() => Response.json({ result: "ok" }), () => Response.json({ result: "error" }, { status: 503 }), () => Promise.reject(new Error("down"))]) {
    answer = no;
    expect((await visit()).headers.get("x-middleware-next")).toBe("1");
  }
  answer = () => Response.json({ result: "none" }, { status: 404 });
  expect((await visit()).status).toBe(404);
});

it("the others are never asked about: not a page load, someone signed in, a page of the store, a reader of pages, or switched off", async () => {
  for (const [path, headers, method] of [["/yasmin", { rsc: "1" }], ["/yasmin", { "next-router-prefetch": "1" }], ["/yasmin", {}, "HEAD"], ["/yasmin", {}, "POST"], ["/yasmin", { cookie: "bastah-shopper=x" }], ["/yasmin?page=3", {}], ["/yasmin?account=orders", {}], ["/yasmin", { "user-agent": "facebookexternalhit/1.1" }]] as [string, Record<string, string>, string?][]) {
    const r = await visit(path, headers, method);
    expect(r.headers.get("x-middleware-next"), path).toBe("1");
  }
  vi.stubEnv("STORE_PAGES_KEPT", "off");
  expect((await visit()).headers.get("x-middleware-next")).toBe("1");
  expect(asked.filter((a) => a.startsWith("/api/store-page/"))).toEqual([]);
});
