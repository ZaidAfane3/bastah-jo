/* Where a store asks before another company's tool may run (owner, 29 Dec 2026: "just do it for Europe and UK", as Shopify's
   stores do). By where the visitor is, as Cloudflare says it (cf-ipcountry, app/[slug]/page.tsx), not where the store is. */

/* the European Union, the rest of the European Economic Area, Switzerland, the United Kingdom, and the places under the
   same rules that have a code of their own */
const EUROPE = new Set(
  ("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE " + "IS LI NO CH GB " + "AX GP GF MQ RE YT MF GI GG JE IM").split(" "),
);

/** Whether a visitor from this country is asked first. Not known (no header, Cloudflare's XX, or T1 for Tor): asked. */
export function asksFirst(country: string | null | undefined): boolean {
  const c = (country ?? "").trim().toUpperCase();
  return !/^[A-Z]{2}$/.test(c) || c === "XX" || EUROPE.has(c);
}
