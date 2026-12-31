import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";
import { asksFirst } from "./storefront/cookieCountries";

/* Which drawing of a store's page a visit gets (server/sharedStorePages.ts shares one between visitors of the same moment). A
   store's page (app/[slug]/page.tsx) is drawn from the store and, of the visit itself, only from what is here: the address's
   query, the language, a phone or not, a country that is asked about cookies first or not, and the merchant's own domain.
   A shared page is drawn with what is made from these alone, never with a visitor's own headers or cookies, so nothing of
   his can be in it. Anything not known here is no variant: that visit is drawn for itself, as before. Used by middleware.ts
   too, so nothing of the server's is asked for here. */

/** The header middleware.ts tells app/api/store-exists the visit's variant with (variantQuery), and is told "1" in when
    another visitor asked for the same page in the same moment */
export const VISIT = "x-bastah-visit";
/** The header app/api/store-page answers a shared page with: the headers the page is to have */
export const PAGE_HEADERS = "x-bastah-page-headers";

export type StoreVariant = { search: string; lang: "ar" | "en"; phone: boolean; asks: boolean; host: string };

type Seen = Pick<Headers, "get">;

/** A phone, from the browser's name (or its hint), so the store's first drawing is the phone layout */
export const isPhone = (h: Seen): boolean => h.get("sec-ch-ua-mobile") === "?1" || /Mobi|iPhone|iPod|Android.+Mobile|Windows Phone/i.test(h.get("user-agent") ?? "");

/* what advertisers and apps add to a link: only the browser reads them (Meta Pixel, Google Analytics), from its own
   address. Left out of the drawing, or every visit from an ad would be a page of its own. */
const FROM_ADS = /^(?:utm_[a-z_]{1,30}|fbclid|gclid|gbraid|wbraid|ttclid|igsh|igshid)$/;
const KNOWN: Record<string, RegExp> = { p: /^[1-9]\d{0,14}$/, category: /^.{1,200}$/, lang: /^(?:ar|en)$/ };

/** The query a store's page is drawn with, without what ads add to it; null when it has anything else than one product or
    category and a language */
export function drawnSearch(search: string): string | null {
  if (search.length > 2000) return null;
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const part of search.replace(/^\?/, "").split("&")) {
    if (!part) continue;
    const [[name, value] = ["", ""]] = [...new URLSearchParams(part)];
    if (FROM_ADS.test(name)) continue;
    if (!Object.hasOwn(KNOWN, name) || !KNOWN[name].test(value) || seen.has(name)) return null;
    seen.add(name);
    kept.push(part);
  }
  return kept.length ? `?${kept.join("&")}` : "";
}

/* The cookies that change nothing in the page: the language (read by middleware.ts, part of the variant), and what counts
   visits (Google, Meta, TikTok, Cloudflare). With any other one (a shopper, a merchant or staff signed in, one that is new)
   the visit is drawn for itself. */
const PLAIN_COOKIES = /^(?:seen-lang|_ga(?:_\w+)?|_gid|_gat\w*|_gcl_\w+|_fb[cp]|_ttp|_ttclid|__cf_bm|_cfuvid|cf_clearance)$/;

/** The variant this visit gets, or null when it is to be drawn for itself. `cookies`: the names of its cookies; `lang`: the
    language middleware.ts read for it. */
export function storeVariant(h: Seen, search: string, cookies: string[], lang: "ar" | "en", host = ""): StoreVariant | null {
  const agent = h.get("user-agent") ?? "";
  /* a program that reads pages (a search engine, a link's preview) gets its title and description at the top of the page,
     which Next does for it by its name */
  if (!agent || HTML_LIMITED_BOT_UA_RE.test(agent) || /bot|crawl|spider|preview|external/i.test(agent)) return null;
  if (!cookies.every((name) => PLAIN_COOKIES.test(name))) return null;
  const drawn = drawnSearch(search);
  if (drawn === null) return null;
  return { search: drawn, lang, phone: isPhone(h), asks: asksFirst(h.get("cf-ipcountry")), host };
}

/** A variant as app/api/store-page is asked for it, and back (null: not one) */
export const variantQuery = (v: StoreVariant): string => new URLSearchParams({ search: v.search, lang: v.lang, phone: v.phone ? "1" : "0", asks: v.asks ? "1" : "0", host: v.host }).toString();
export function variantOfQuery(q: URLSearchParams): StoreVariant | null {
  const search = q.get("search");
  const [lang, phone, asks, host] = ["lang", "phone", "asks", "host"].map((k) => q.get(k) ?? "");
  if (search === null || drawnSearch(search) !== search || (lang !== "ar" && lang !== "en") || !/^[01]{2}$/.test(phone + asks) || !/^(?:[a-z0-9.-]{4,253})?$/.test(host)) return null;
  return { search, lang, phone: phone === "1", asks: asks === "1", host };
}

/** The headers the page of a variant is drawn with */
export function drawnWith(v: StoreVariant): Record<string, string> {
  return {
    "user-agent": v.phone ? "Bastah Mobile" : "Bastah",
    cookie: v.lang === "en" ? "seen-lang=en" : "",
    ...(v.asks ? {} : { "cf-ipcountry": "JO" }),
  };
}
