import { campaignCode } from "./campaignCode";
import { sendChange } from "./sendChange";
import { noteCampaign } from "./storefront/campaignNote";
import type { VisitKind } from "./visitStats";

/** Tells Bastah's server a visitor opened a page of the public store (POST /api/public/store/<slug>/visit). Sent after
    the page has loaded, with sendBeacon when the browser has it (it never holds the page up), else a fetch that may
    outlive the page. Nothing comes back and nothing waits for it. */
export function sendVisit(slug: string, kind: VisitKind, productId?: number | null) {
  try {
    let ref = "";
    if (document.referrer) {
      const host = new URL(document.referrer).hostname;
      /* only the name of the site the visitor came from, never the page; a page of this site counts as direct */
      if (host !== window.location.hostname) ref = host.slice(0, 100);
    }
    const params = new URLSearchParams(window.location.search);
    const utm = (params.get("utm_source") ?? "").slice(0, 40);
    /* the merchant's own campaign, when the link that was opened is one of its links (components/campaignLinks.ts) */
    const code = campaignCode(params.get("utm_campaign"));
    /* this browser knows whether the link was just opened or its page only reloaded, so people behind one address are each
       counted; one that keeps nothing leaves it to the server (server/storeVisits.ts) */
    const opened = noteCampaign(slug, code, utm);
    const campaign = opened === "same" ? null : code;
    const medium = (params.get("utm_medium") ?? "").slice(0, 20);
    const body = JSON.stringify({ kind, ...(productId ? { product: productId } : {}), ...(ref ? { ref } : {}), ...(utm ? { utm } : {}), ...(medium ? { medium } : {}), ...(campaign ? { campaign, ...(opened === "new" ? { opened: true } : {}) } : {}) });
    const url = `/api/public/store/${encodeURIComponent(slug)}/visit`;
    const go = () => {
      const blob = new Blob([body], { type: "text/plain" });
      if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, blob)) return;
      void sendChange(url, "POST", blob, { fresh: true, leaving: true, headers: { "Content-Type": "text/plain" } });
    };
    if (document.readyState === "complete") window.setTimeout(go, 0);
    else window.addEventListener("load", () => window.setTimeout(go, 0), { once: true });
  } catch {
    /* a page that can't be counted still works */
  }
}
