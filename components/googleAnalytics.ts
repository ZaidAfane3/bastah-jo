import { latin } from "./digits";

/* Google Analytics in a merchant's store (owner, 29 Dec 2026): his Measurement ID alone (G-…), never code he pastes. The
   dashboard page (GoogleAnalyticsForm.tsx), the server that keeps it (server/googleAnalytics.ts), the public store
   (storefront/analytics.ts) and the frame Google's script runs in (public/frames/google-analytics.html) hold to this one
   rule. The plans that have it: plans.ts googleAnalytics. Diwan's switch for every store: the setting google_analytics. */

/* Google gives no rule for its length: the ones it makes have 10 letters and digits after "G-" */
export const GA_ID = /^G-[A-Z0-9]{8,12}$/;
/** What the box takes: capitals, without the spaces around or between them (Arabic digits read too, and any kind of dash) */
export const typedGaId = (v: string): string => latin(v).replace(/[\s\u200b-\u200f]+/g, "").replace(/[\u2010-\u2015\u2212]/g, "-").toUpperCase().slice(0, 40);
/** The Measurement ID, or null when it is not one */
export const gaIdOf = (v: unknown): string | null => (typeof v === "string" && GA_ID.test(v) ? v : null);

/** Why what he typed is not one: code he pasted, another of Google's numbers, or anything else */
export function gaIdProblem(v: string): "code" | "other" | "bad" | null {
  if (gaIdOf(v)) return null;
  if (/[<>(){};=]|SCRIPT|HTTPS?:/i.test(v)) return "code";
  return /^(UA|GTM|GT|AW|DC)-/.test(v) || /^\d{6,}$/.test(v) ? "other" : "bad";
}

export type GaSaved = { id: string; on: boolean };
