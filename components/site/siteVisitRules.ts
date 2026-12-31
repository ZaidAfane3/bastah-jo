/* Bastah's own website's visitor numbers (Diwan > Website visitors): the words the browser (components/site/siteVisit.ts),
   the server (server/siteVisits.ts) and Diwan's page share. Only pages of the website are counted (sitePageOf), never a
   store. */

/** Where a visit came from: one word. The AI apps have their own, as they send people too. */
export const SITE_SOURCES = [
  "google", "bing", "chatgpt", "perplexity", "claude", "gemini", "copilot",
  "instagram", "facebook", "whatsapp", "tiktok", "linkedin", "x", "youtube", "email", "direct", "other",
] as const;
export type SiteSource = (typeof SITE_SOURCES)[number];

export const SITE_DEVICES = ["phone", "tablet", "desktop"] as const;
export type SiteDevice = (typeof SITE_DEVICES)[number];

/** The device by the width of the browser's window, in CSS pixels */
export const deviceOfWidth = (w: number): SiteDevice => (w < 640 ? "phone" : w < 1024 ? "tablet" : "desktop");

/** The width the heat map shows each device's page at, and the widths its clicks come from */
export const HEAT_WIDTH: Record<SiteDevice, number> = { phone: 390, tablet: 820, desktop: 1280 };

/** At most this many clicks are sent from one page view, and kept for one heat map */
export const CLICKS_PER_VIEW = 40;
export const HEAT_POINTS = 6000;

/** The periods Diwan's page offers, in days */
export const SITE_PERIODS = [7, 30, 90] as const;

/** How long the rows are kept, in days */
export const SITE_DAYS_KEPT = 180;

/** A click's target as the page sends it: a link's address on this site (without its query, except the sign-up's
    log-in tab), another site's name, or a button's name; at most 60 characters */
export function clickTarget(href: string | null, label: string | null, here: string): string {
  if (href) {
    try {
      const u = new URL(href, here);
      if (u.origin !== new URL(here).origin) return u.hostname.slice(0, 60);
      const tab = u.pathname === "/signup" && u.searchParams.get("tab") === "login" ? "?tab=login" : "";
      return `${u.pathname}${tab}`.slice(0, 60);
    } catch {
      return "";
    }
  }
  return (label ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** True for a click on "Start free" (any link to the sign-up page that is not its log-in tab) */
export const isStartFree = (target: string) => target === "/signup";
