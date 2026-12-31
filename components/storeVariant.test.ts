import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { drawnSearch, drawnWith, isPhone, storeVariant, variantOfQuery, variantQuery } from "./storeVariant";

const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const DESK = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";
const visit = (o: { h?: Record<string, string>; search?: string; cookies?: Record<string, string>; lang?: "ar" | "en"; host?: string } = {}) =>
  storeVariant(new Headers({ "user-agent": DESK, "accept-encoding": "gzip, br", "cf-ipcountry": "JO", ...o.h }), o.search ?? "", (n) => o.cookies?.[n], o.lang ?? "ar", o.host);

it("each thing a visit changes in the page is another variant", () => {
  const all = [visit(), visit({ lang: "en" }), visit({ h: { "user-agent": PHONE } }), visit({ h: { "cf-ipcountry": "DE" } }), visit({ search: "?p=3" }), visit({ search: "?p=4" }), visit({ search: "?category=x" }), visit({ search: "?lang=en" }), visit({ host: "www.example.com" })];
  expect(all.every(Boolean)).toBe(true);
  expect(new Set(all.map((v) => v && variantQuery(v))).size).toBe(all.length);
});

it("a country that isn't known is asked about cookies, as the page does", () => {
  expect(visit({ h: { "cf-ipcountry": "XX" } })?.asks).toBe(true);
  expect(visit({ h: { "cf-ipcountry": "" } })?.asks).toBe(true);
  expect(visit()?.asks).toBe(false);
});

it("anyone signed in, a program that reads pages and an address with anything else are drawn for themselves", () => {
  for (const c of ["bastah-shopper", "bastah-session", "bastah-diwan"]) expect(visit({ cookies: { [c]: "x" } })).toBeNull();
  for (const ua of ["", "Mozilla/5.0 (compatible; Googlebot/2.1)", "facebookexternalhit/1.1", "WhatsApp/2.23", "Twitterbot/1.0", "SomeCrawler"]) expect(visit({ h: { "user-agent": ua } })).toBeNull();
  for (const s of ["?page=3", "?account=returns", "?account=", "?return=1", "?show=all", "?category=x&show=all", "?cart=x", "?x=1", "?p=3&p=4", "?p=abc", "?p=03", "?lang=fr", "?category=", "?utm_source=a&secret=1", "?__proto__=1", "?constructor=1"]) expect(visit({ search: s })).toBeNull();
});

it("what ads add to an address is left out, the rest stays as it was written", () => {
  expect(drawnSearch("?fbclid=IwAR123&p=3&utm_source=ig&utm_medium=social")).toBe("?p=3");
  expect(drawnSearch("?gclid=1&igsh=2")).toBe("");
  expect(drawnSearch("?category=%D9%82%D9%85+a%26b&lang=en")).toBe("?category=%D9%82%D9%85+a%26b&lang=en");
});

it("goes to the route and back the same, and a made-up one is refused", () => {
  for (const v of [visit({ search: "?category=a%26b%20c&lang=en", lang: "en" }), visit({ h: { "user-agent": PHONE }, host: "shop.example.com" })]) expect(variantOfQuery(new URLSearchParams(v ? variantQuery(v) : ""))).toEqual(v);
  const good = { search: "", lang: "ar", phone: "0", asks: "0", host: "" };
  expect(variantOfQuery(new URLSearchParams(good))).not.toBeNull();
  for (const bad of [{ search: "?x=1" }, { search: "?fbclid=1" }, { lang: "fr" }, { phone: "2" }, { asks: "" }, { host: "a b" }, { host: "x/../y" }]) expect(variantOfQuery(new URLSearchParams({ ...good, ...bad }))).toBeNull();
});

it("the page is drawn with what the variant says, read by the page's own rules", () => {
  for (const phone of [true, false]) expect(isPhone(new Headers(drawnWith({ search: "", lang: "ar", phone, asks: true, host: "" })))).toBe(phone);
});

/* A visit's part in the page is only what a variant has. If one of these fails, the page reads something more of the visit:
   give it to StoreVariant (and drawnWith), or the kept page shows one visitor's to another. */
it("the store's page reads nothing else of a visit", () => {
  const page = readFileSync("app/[slug]/page.tsx", "utf8");
  expect(page.match(/await headers\(\)\)?[^;\n]*/g)?.map((s) => s.replace(/\s+/g, " "))).toHaveLength(4);
  expect([...page.matchAll(/headers\(\)\)\.(?:get|has)\(([^)]*)\)/g)].map((m) => m[1]).sort()).toEqual(['"cf-ipcountry"', "WHOLE"]);
  expect(page).toContain("storeHostOf(await headers())");
  expect(page).toContain("isPhone(await headers())");
  expect([...page.matchAll(/cookies\(\)\)\.(\w+\([^)]*\))/g)].map((m) => m[1])).toEqual(["get(LANG_COOKIE)"]);
  /* "p", "category" and "lang" are in the variant; an address with one of the others is drawn for itself (above) */
  const known = ["p", "category", "lang", "page", "account", "show"];
  expect([...page.matchAll(/\bq\.(\w+)/g)].map((m) => m[1]).filter((name) => !known.includes(name))).toEqual([]);
});

it("the cookies' names are the ones the server gives", () => {
  expect(readFileSync("server/shoppers.ts", "utf8")).toContain('SHOPPER_COOKIE = "bastah-shopper"');
  expect(readFileSync("server/auth.ts", "utf8")).toMatch(/COOKIE = "bastah-session"/);
  expect(readFileSync("server/staff.ts", "utf8")).toContain('STAFF_COOKIE = "bastah-diwan"');
});
