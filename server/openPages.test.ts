/* Which pages a browser may keep for Back (components/openPage.ts, middleware.ts): the website and the open stores, for
   someone not signed in. Every other page of app/ keeps "no-store": this goes through all of them. */
import { readdirSync } from "node:fs";
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { config, middleware } from "@/middleware";
import { CLOSED_PAGE, OPEN_PAGE } from "@/components/openPage";
import nextConfig from "@/next.config.mjs";

let exists: () => Response;
beforeEach(() => {
  vi.unstubAllEnvs();
  exists = () => Response.json({ result: "ok" });
  vi.stubGlobal("fetch", async (to: URL) => {
    if (to.pathname === "/api/store-host") return Response.json({ slug: "yasmin", host: "www.my-shop.com" });
    if (to.pathname.startsWith("/api/store-exists/")) return exists();
    return new Response("<p>page</p>", { headers: { "content-type": "text/html", "cache-control": OPEN_PAGE["Cache-Control"] } });
  });
});

type Ask = { host?: string; method?: string; headers?: Record<string, string> };
const answer = (path: string, o: Ask = {}) => middleware(new NextRequest(`https://${o.host ?? "bastah.co"}${path}`, { method: o.method ?? "GET", headers: { host: o.host ?? "bastah.co", accept: "text/html,*/*;q=0.8", ...o.headers } }));
const open = async (path: string, o?: Ask) => (await answer(path, o)).headers.get("cache-control") === OPEN_PAGE["Cache-Control"];

/* every page of app/, at its address: "(merchant)" is not in it, "[id]" is some word */
const pages = readdirSync("app", { recursive: true, encoding: "utf8" })
  .filter((f) => /(^|\/)page\.tsx$/.test(f))
  .map((f) => `/${f.replace(/\/?page\.tsx$/, "").split("/").filter((x) => !/^\(.*\)$/.test(x)).join("/")}`);

/* Is a new page of yours missing here? Then it is private, as it should be until someone decides otherwise. Add it only
   when it shows the same to everyone, has nothing of a visitor's own in it, and is right after Back with no load. */
const OPEN = [
  "/", "/about", "/blog", "/blog/[slug]", "/contact", "/faq", "/industries", "/industries/[slug]", "/pricing",
  "/solutions/claude", "/solutions/marketing", "/solutions/payments", "/solutions/shipping", "/solutions/store-design", "/solutions/themes",
];
const ALL_OPEN = [...OPEN, ...OPEN.map((p) => (p === "/" ? "/en" : `/en${p}`)), "/privacy", "/terms", "/your-store", "/[slug]"];

it("every page of the site but the website's and the stores' keeps no-store", async () => {
  expect(pages.length).toBeGreaterThan(90);
  const real: Record<string, string> = { "/[slug]": "yasmin", "/blog/[slug]": "instagram-to-online-store", "/en/blog/[slug]": "instagram-to-online-store", "/industries/[slug]": "fashion", "/en/industries/[slug]": "fashion" };
  const got: string[] = [];
  /* (as if a store had every name: a page is not open because of that) */
  for (const p of pages) if (await open(p.replace(/\[\w+\]/, real[p] ?? "abc"))) got.push(p);
  expect(got.sort()).toEqual([...ALL_OPEN].sort());
  /* and Next hands each of them to middleware.ts */
  const matched = config.matcher.filter((m) => typeof m === "string").map((m) => new RegExp(`^${m.replace(/\/:path\+$/, "/.+")}$`));
  expect(ALL_OPEN.filter((p) => !matched.some((m) => m.test(p.replace("[slug]", "abc"))))).toEqual([]);
});

it("a page nobody named (no store has its name) is private", async () => {
  exists = () => Response.json({ result: "none" }, { status: 404 });
  for (const p of ["/my-new-page", "/new-thing/1", "/en/new", "/blog/not-a-post", "/solutions/new"]) expect(await open(p), p).toBe(false);
  /* nor one of which the server could not say */
  exists = () => Response.json({}, { status: 503 });
  expect(await open("/yasmin")).toBe(false);
  exists = () => { throw new Error("down"); };
  expect(await open("/yasmin")).toBe(false);
  exists = () => Response.json({ result: "ok", page: "none" });
  expect(await open("/yasmin?page=9")).toBe(false);
});

it("what is his own is private: signed in, his account, his cart's link, an address with an unknown word", async () => {
  for (const p of ["/yasmin", "/pricing", "/"]) {
    for (const c of ["bastah-session", "bastah-guest", "bastah-shopper", "bastah-diwan"]) expect(await open(p, { headers: { cookie: `seen-lang=en; ${c}=1` } }), `${p} ${c}`).toBe(false);
    for (const q of ["account=orders", "account=returns", "cart=5-abc", "p=3&account=profile", "order=7", "token=x"]) expect(await open(`${p}?${q}`), `${p} ${q}`).toBe(false);
    for (const q of ["", "p=3", "category=%D8%B9&lang=en", "q=x", "page=about", "utm_source=ig&fbclid=1", "gad_source=1&gad_campaignid=2&gclid=x&gbraid=y", "srsltid=x", "ScCid=x&msclkid=y"]) expect(await open(`${p}?${q}`, { headers: { cookie: "seen-lang=en" } }), `${p} ${q}`).toBe(true);
  }
});

it("only a page load: never Next's in-page answers, nor anything but a page", async () => {
  for (const p of ["/yasmin", "/pricing"]) {
    const asks: Ask[] = [{ headers: { accept: "*/*" } }, { headers: { accept: "*/*", rsc: "1" } }, { headers: { rsc: "1" } }, { headers: { "next-router-prefetch": "1" } }, { method: "POST" }];
    for (const o of asks) expect(await open(p, o), JSON.stringify(o)).toBe(false);
  }
});

it("a merchant's own domain: his store the same way, nothing else of it", async () => {
  vi.stubEnv("CUSTOM_DOMAIN_TARGET", "connect.bastah.co");
  const host = "www.my-shop.com";
  expect(await open("/?p=3", { host })).toBe(true);
  for (const p of ["/?account=orders", "/pricing", "/dashboard", "/privacy", "/yasmin"]) expect(await open(p, { host }), p).toBe(false);
  expect(await open("/", { host, headers: { cookie: "bastah-shopper=1" } })).toBe(false);
});

it("a merchant's own domain, when Next asks this server again for the page: the second answer, the one he gets, is an open page too", async () => {
  vi.stubEnv("CUSTOM_DOMAIN_TARGET", "connect.bastah.co");
  const again = async (path: string, headers: Record<string, string> = {}) => {
    const first = await answer(path, { host: "www.my-shop.com", headers });
    const mark = first.headers.get("x-middleware-request-x-dukkan-store-checked") ?? "";
    return open(`/yasmin${path.slice(1)}`, { host: "localhost", headers: { ...headers, "x-dukkan-store-checked": mark } });
  };
  expect(await again("/?p=3")).toBe(true);
  expect(await again("/", { cookie: "bastah-shopper=1" })).toBe(false);
  /* the store could not be looked up */
  exists = () => { throw new Error("down"); };
  expect(await again("/")).toBe(false);
  /* the mark opens nothing else, nor does a plain one */
  for (const p of ["/dashboard", "/invoice", "/diwan"]) expect(await open(p, { headers: { "x-dukkan-store-checked": "found", cookie: "" } }), p).toBe(false);
  expect(await open("/yasmin", { headers: { "x-dukkan-store-checked": "1" } })).toBe(false);
});

it("PAGES_KEPT_FOR_BACK=off: no page is open, and nothing of it is sent", async () => {
  vi.stubEnv("PAGES_KEPT_FOR_BACK", "off");
  vi.stubEnv("CUSTOM_DOMAIN_TARGET", "connect.bastah.co");
  for (const [p, host] of [...ALL_OPEN.map((p) => [p.replace("[slug]", p === "/[slug]" ? "yasmin" : p.includes("/blog") ? "instagram-to-online-store" : "fashion"), "bastah.co"]), ["/?p=3", "www.my-shop.com"]]) {
    const h = (await answer(p, { host })).headers;
    expect([h.get("cache-control"), h.get("cdn-cache-control")], p).toEqual([null, null]);
  }
});

it("no cache in between keeps any page: private and a CDN's own no-store here, no-store everywhere else", async () => {
  const h = (await answer("/pricing")).headers;
  expect([h.get("cache-control"), h.get("cdn-cache-control")]).toEqual(["private, no-cache, max-age=0, must-revalidate", "no-store"]);
  const rules = ((await nextConfig.headers?.()) ?? []).filter((r) => r.headers.some((x) => x.key === "Cache-Control")).slice(-2);
  expect(rules.map((r) => [r.source, r.headers[0].value])).toEqual(["/", "/:path((?!_next/|api/|media/)[^.]*)"].map((s) => [s, "private, no-cache, no-store, max-age=0, must-revalidate"]));
});

it("every other page load says it is closed, so the page does nothing of keptPage.ts; what is not a page load says nothing", async () => {
  const says = async (path: string, o?: Ask) => (await answer(path, o)).headers.get("server-timing");
  const off = CLOSED_PAGE["Server-Timing"];
  expect([await says("/pricing"), await says("/yasmin?p=3")]).toEqual([null, null]);
  for (const p of ["/pricing", "/yasmin"]) expect(await says(p, { headers: { cookie: "bastah-session=1" } }), p).toBe(off);
  expect(await says("/yasmin?account=orders")).toBe(off);
  expect(await says("/pricing", { headers: { accept: "*/*" } })).toBeNull();
  vi.stubEnv("PAGES_KEPT_FOR_BACK", "off");
  for (const p of ["/", "/contact", "/yasmin"]) expect(await says(p), p).toBe(off);
});

it("an open page is never drawn from a copy on the disk: its Vary says *, put there as Next writes its own, last", async () => {
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("DATABASE_URL", "");
  const { ServerResponse, IncomingMessage } = await import("node:http");
  const { setHeader } = ServerResponse.prototype;
  try {
    await (await import("@/instrumentation")).register();
    const vary = (headers: Record<string, string>, value: string | string[] = "rsc, next-url") => {
      const res = new ServerResponse(new IncomingMessage(null as never));
      for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      res.setHeader("Vary", value);
      res.setHeader("Vary", res.getHeader("vary") as string);
      return res.getHeader("vary");
    };
    expect(vary(OPEN_PAGE)).toBe("*, rsc, next-url");
    expect(vary({ "Cache-Control": "private, no-cache, no-store, max-age=0, must-revalidate" })).toBe("rsc, next-url");
    expect(vary({ "Cache-Control": OPEN_PAGE["Cache-Control"] })).toBe("rsc, next-url");
  } finally {
    ServerResponse.prototype.setHeader = setHeader;
  }
});
