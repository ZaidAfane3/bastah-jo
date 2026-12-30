/* What a merchant's own domain opens (middleware.ts): his store at the top of it, the store's own calls and files, and
   nothing else of Bastah's. The answers of this server's own routes are stand-ins. */
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { sameOrigin } from "./auth";
import { config, middleware } from "@/middleware";
import { pixelAddress } from "@/components/storefront/pixel";

const HOST = "www.my-shop.com";
const store = { slug: "yasmin", host: HOST };
let lookup: () => Response;
let exists: (url: URL) => Response;
beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("CUSTOM_DOMAIN_TARGET", "connect.bastah.co");
  lookup = () => Response.json(store);
  exists = () => Response.json({ result: "ok" });
  vi.stubGlobal("fetch", async (to: URL) => {
    if (to.pathname === "/api/store-host") return to.searchParams.get("host")?.endsWith("my-shop.com") ? lookup() : Response.json({ result: "none" }, { status: 404 });
    if (to.pathname.startsWith("/api/store-exists/")) return exists(to);
    return new Response("<p>not here</p>", { headers: { "content-type": "text/html" } });
  });
});

const visit = async (path: string, o: { host?: string; method?: string; headers?: Record<string, string> } = {}) => {
  const host = o.host ?? HOST;
  const r = await middleware(new NextRequest(`https://${host}${path}`, { method: o.method ?? "GET", headers: { host, ...o.headers } }));
  const rewrite = r.headers.get("x-middleware-rewrite");
  return {
    status: r.status,
    to: r.headers.get("location"),
    page: rewrite && new URL(rewrite).pathname + new URL(rewrite).search,
    next: r.headers.get("x-middleware-next") === "1",
    at: r.headers.get("x-middleware-request-x-bastah-store-host"),
    text: await r.text(),
  };
};

it("his store is at the top of his domain", async () => {
  expect(await visit("/?p=3&lang=en")).toMatchObject({ status: 200, page: "/yasmin?p=3&lang=en", at: HOST });
  /* the store's address as it is at Bastah's leads to the same page here */
  expect(await visit("/Yasmin?p=3")).toMatchObject({ status: 301, to: `https://${HOST}/?p=3` });
  /* the name he forwards or typed without www */
  expect(await visit("/?p=3", { host: "my-shop.com" })).toMatchObject({ status: 301, to: `https://${HOST}/?p=3` });
});

it("a page that moved, or is gone, says so there too", async () => {
  exists = (u) => Response.json(u.searchParams.get("page") === "old" ? { page: "moved", to: "new" } : { page: "none" });
  expect(await visit("/?page=old&lang=en")).toMatchObject({ status: 301, to: `https://${HOST}/?page=new&lang=en` });
  expect(await visit("/?page=77")).toMatchObject({ status: 404, text: "<p>not here</p>" });
});

it("only the store's own calls and files open there", async () => {
  for (const p of ["/_next/static/a.js", "/media/abc", "/demo/perfume/logo.png", "/favicon.ico", "/icon.svg"]) expect(await visit(p)).toMatchObject({ next: true });
  for (const p of ["/api/public/store/yasmin", "/api/public/store/yasmin/orders", "/api/public/store/YASMIN/cart", "/api/shopper/me", "/api/store-ratings"]) expect(await visit(p)).toMatchObject({ next: true, at: HOST });
  for (const p of ["/api/public/store/yasmin-2/orders", "/api/public/store/other", "/api/auth/login", "/api/shopper/code", "/api/shopper/verify", "/api/diwan/shops", "/api/shop/domain", "/api/orders", "/api/store-host"]) expect((await visit(p, { method: "POST" })).status, p).toBe(404);
  for (const p of ["/login", "/dashboard", "/diwan/login", "/diwan", "/orders/invoices", "/other-store", "/pricing", "/en", "/blog/x", "/sitemap.xml", "/SKILL.md", "/llms.txt", "/invoice", "/connect"]) expect(await visit(p, { headers: { cookie: "bastah-session=x; bastah-diwan=x" } }), p).toMatchObject({ status: 404, page: "/_dukkan-none/_none" });
});

it("an account opens at Bastah's address, as do Bastah's own pages", async () => {
  expect(await visit("/?account=orders&lang=en")).toMatchObject({ status: 302, to: "https://bastah.co/yasmin?account=orders&lang=en" });
  expect(await visit("/privacy?lang=ar")).toMatchObject({ status: 302, to: "https://bastah.co/privacy?lang=ar" });
});

it("a domain no store has opens nothing, and one that can't be told now says to come back", async () => {
  for (const host of ["www.stranger.com", "connect.bastah.co", "abc.connect.bastah.co"]) {
    expect(await visit("/", { host })).toMatchObject({ status: 404, page: "/_dukkan-none/_none" });
    expect((await visit("/login", { host })).status).toBe(404);
    expect((await visit("/api/auth/login", { host, method: "POST" })).status).toBe(404);
  }
  lookup = () => Response.json({}, { status: 503 });
  expect((await visit("/")).status).toBe(503);
});

it("Bastah's own address is as it was, and so is everything while domains are not set up", async () => {
  for (const host of ["bastah.co", "www.bastah.co", "localhost:3000", "127.0.0.1:3000", "dukkan-jo:3000"]) expect(await visit("/yasmin?p=3", { host })).toMatchObject({ status: 200, next: true, page: null, at: null });
  vi.stubEnv("CUSTOM_DOMAIN_TARGET", "");
  expect(await visit("/yasmin")).toMatchObject({ status: 200, next: true, at: null });
  const others = config.matcher.find((m) => typeof m !== "string") as { missing: { value: string }[] };
  const ours = new RegExp(`^(?:${others.missing[0].value})$`);
  expect(["bastah.co", "www.bastah.co", "localhost", "127.0.0.1", HOST, "notbastah.co", "x.bastah.co"].map((h) => ours.test(h))).toEqual([true, true, true, true, false, false, false]);
});

it("search engines: closed until the launch, then open but for the account", async () => {
  expect((await visit("/robots.txt")).text).toBe("User-Agent: *\nDisallow: /\n");
  vi.stubEnv("SEARCH_INDEXING", "on");
  expect((await visit("/robots.txt")).text).toMatch(/Allow: \/\nDisallow: \/\*\?account=/);
});

it("a change is taken from the domain's own page only", () => {
  const from = (origin: string, headers: Record<string, string> = {}) => sameOrigin(new NextRequest(`https://${HOST}/api/public/store/yasmin/orders`, { method: "POST", headers: { host: HOST, origin, ...headers } }));
  expect(from(`https://${HOST}`, { "x-bastah-store-host": HOST })).toBe(true);
  expect(from(`http://${HOST}`, { "x-bastah-store-host": HOST })).toBe(false);
  expect(from("https://evil.example", { "x-bastah-store-host": HOST })).toBe(false);
  expect(from(`https://${HOST}`)).toBe(false);
});

it("the merchant's ad pixel is given the address he is at", () => {
  expect(pixelAddress(`https://${HOST}/?p=3&q=words`, "yasmin")).toBe(`https://${HOST}/?p=3`);
  expect(pixelAddress(`https://${HOST}/?account=orders`, "yasmin")).toBeNull();
  expect(pixelAddress("https://bastah.co/", "yasmin")).toBeNull();
});
