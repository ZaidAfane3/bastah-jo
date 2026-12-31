/* Which visits middleware.ts gives a shared page (server/sharedStorePages.ts), and what becomes of the others. This server's
   own routes are stand-ins. */
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { PAGE_HEADERS, variantOfQuery, VISIT } from "@/components/storeVariant";
import { middleware } from "@/middleware";

let asked: string[];
let told: string | null;
let answer: () => Response | Promise<Response>;
let exists: () => Response | Promise<Response>;
const sharedPage = () =>
  new Response("<html>shared</html>", { headers: { "content-type": "application/octet-stream", [PAGE_HEADERS]: JSON.stringify([["content-type", "text/html; charset=utf-8"], ["x-frame-options", "SAMEORIGIN"], ["link", "</a>; rel=preload"], ["link", "</b>; rel=preload"]]) } });
beforeEach(() => {
  vi.unstubAllEnvs();
  asked = [];
  answer = sharedPage;
  told = null;
  exists = () => Response.json({ result: "ok" }, { headers: { [VISIT]: "1" } });
  vi.stubGlobal("fetch", async (to: URL, o?: RequestInit) => {
    asked.push(to.pathname + to.search);
    if (to.pathname.startsWith("/api/store-page/")) return answer();
    if (to.pathname.startsWith("/api/store-exists/")) return (told = new Headers(o?.headers).get(VISIT)), exists();
    return new Response("<p>not here</p>", { headers: { "content-type": "text/html" } });
  });
});
const visit = (path = "/yasmin", headers: Record<string, string> = {}, method = "GET") =>
  middleware(new NextRequest(`https://bastah.co${path}`, { method, headers: { host: "bastah.co", "user-agent": "Mozilla/5.0 (iPhone) Mobile", "accept-encoding": "gzip, br", ...headers } }));

it("a shared page is given as it is, with its own headers", async () => {
  const r = await visit();
  expect(r.status).toBe(200);
  expect(Object.fromEntries(r.headers)).toEqual({ "content-type": "text/html; charset=utf-8", "x-frame-options": "SAMEORIGIN", link: "</a>; rel=preload, </b>; rel=preload" });
  expect(await r.text()).toBe("<html>shared</html>");
  expect(asked).toHaveLength(2);
});

it("it is asked for in the visit's own variant", async () => {
  await visit("/Yasmin?p=3&fbclid=abc", { cookie: "seen-lang=en", "cf-ipcountry": "JO" });
  const u = new URL(asked[1], "http://x");
  expect(u.pathname).toBe("/api/store-page/yasmin");
  expect(Object.fromEntries(u.searchParams)).toEqual({ search: "?p=3", lang: "en", phone: "1", asks: "0", host: "" });
});

it("no page to share, or any trouble getting it: the visit goes on to the page", async () => {
  const broken = () => new Response("x", { headers: { [PAGE_HEADERS]: "{" } });
  for (const no of [() => new Response(null, { status: 204 }), () => new Response("", { status: 500 }), broken, () => Promise.reject(new Error("down"))]) {
    answer = no;
    expect((await visit()).headers.get("x-middleware-next")).toBe("1");
  }
});

it("with nobody else asking for the page in this moment, it is drawn for this visit and nothing more is asked", async () => {
  exists = () => Response.json({ result: "ok" });
  expect((await visit()).headers.get("x-middleware-next")).toBe("1");
  expect(asked).toHaveLength(1);
  expect(variantOfQuery(new URLSearchParams(told ?? ""))).toMatchObject({ search: "", phone: true });
});

it("a store that isn't there, or can't be looked up now, is never asked for", async () => {
  exists = () => Response.json({ result: "none" }, { status: 404 });
  expect((await visit()).status).toBe(404);
  exists = () => Promise.reject(new Error("slow"));
  expect((await visit()).headers.get("x-middleware-next")).toBe("1");
  expect(asked.filter((a) => a.startsWith("/api/store-page/"))).toEqual([]);
});

it("the others are never asked about: not a page load, someone signed in, a page of the store, a reader of pages, or switched off", async () => {
  for (const [path, headers, method] of [["/yasmin", { rsc: "1" }], ["/yasmin", { "next-router-prefetch": "1" }], ["/yasmin", {}, "HEAD"], ["/yasmin", {}, "POST"], ["/yasmin", { cookie: "bastah-shopper=x" }], ["/yasmin?page=3", {}], ["/yasmin?account=orders", {}], ["/yasmin", { "user-agent": "facebookexternalhit/1.1" }]] as [string, Record<string, string>, string?][]) {
    const r = await visit(path, headers, method);
    expect(r.headers.get("x-middleware-next"), path).toBe("1");
    expect(told, path).toBeNull();
  }
  vi.stubEnv("STORE_PAGES_SHARED", "off");
  expect((await visit()).headers.get("x-middleware-next")).toBe("1");
  expect(asked.filter((a) => a.startsWith("/api/store-page/"))).toEqual([]);
});
