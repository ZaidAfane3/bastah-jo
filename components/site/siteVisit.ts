"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { newKey, sendChange } from "../sendChange";
import { sitePageOf } from "./sitePages";
import { CLICKS_PER_VIEW, clickTarget } from "./siteVisitRules";

/* Tells Bastah's server about a page of its own website a visitor opened (POST /api/public/site/visit), for Diwan >
   Website visitors: once the page has loaded, then as the page is hidden or left, how far down it was read and where
   it was clicked (for the heat map). Sent with sendBeacon when the browser has it (it never holds the page up), else a
   fetch that may outlive the page. Nothing comes back, nothing is kept in the browser (no cookie, no storage), and a
   page that can't be counted still works. Only pages of the website count (sitePageOf), and not inside a frame (Diwan's
   heat map shows the page in one). */

const URL_ = "/api/public/site/visit";

function beacon(body: Record<string, unknown>) {
  const text = JSON.stringify(body);
  const blob = new Blob([text], { type: "text/plain" });
  if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(URL_, blob)) return;
  void sendChange(URL_, "POST", blob, { fresh: true, leaving: true, headers: { "Content-Type": "text/plain" } });
}

/** Counts the page the visitor is on; the website's footer calls it, so every page of the website has it */
export function useSiteVisit() {
  const path = usePathname();
  useEffect(() => {
    try {
      if (window.top !== window.self || !sitePageOf(path)) return;
    } catch {
      return;
    }
    const view = newKey().replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
    let depth = 0;
    let clicks: { x: number; y: number; t: string }[] = [];
    let sentClicks = 0;
    let started = false;

    const measure = () => {
      const doc = document.documentElement;
      const h = Math.max(doc.scrollHeight, 1);
      depth = Math.max(depth, Math.min(100, Math.round(((window.scrollY + window.innerHeight) / h) * 100)));
    };
    const start = () => {
      if (started) return;
      started = true;
      measure();
      let ref = "";
      try {
        if (document.referrer) {
          const host = new URL(document.referrer).hostname;
          /* only the name of the site the visitor came from, never the page; a page of this site counts as direct */
          if (host !== window.location.hostname) ref = host.slice(0, 100);
        }
      } catch {
        /* no referrer */
      }
      const q = new URLSearchParams(window.location.search);
      const utm = (q.get("utm_source") ?? "").slice(0, 40);
      const medium = (q.get("utm_medium") ?? "").slice(0, 20);
      beacon({ t: "view", view, path, w: window.innerWidth, ...(ref ? { ref } : {}), ...(utm ? { utm } : {}), ...(medium ? { medium } : {}) });
    };
    const leave = () => {
      if (!started) return;
      measure();
      beacon({ t: "leave", view, depth, w: document.documentElement.clientWidth, clicks });
      clicks = [];
    };
    const onClick = (e: MouseEvent) => {
      if (sentClicks >= CLICKS_PER_VIEW) return;
      const doc = document.documentElement;
      const w = Math.max(doc.clientWidth, 1);
      const el = (e.target as Element | null)?.closest?.("a, button");
      const href = el instanceof HTMLAnchorElement ? el.getAttribute("href") : null;
      const label = el ? el.getAttribute("aria-label") || el.textContent : null;
      clicks.push({
        x: Math.max(0, Math.min(1000, Math.round((e.pageX / w) * 1000))),
        y: Math.max(0, Math.round(e.pageY)),
        t: el ? clickTarget(href, label, window.location.href) : "",
      });
      sentClicks++;
    };
    const onHide = () => document.visibilityState === "hidden" && leave();

    /* the timer is cancelled with the rest when this page's count ends first (a page left at once, or React running
       the effect twice in development), so one page is one view */
    let timer = 0;
    if (document.readyState === "complete") timer = window.setTimeout(start, 0);
    else window.addEventListener("load", start, { once: true });
    window.addEventListener("scroll", measure, { passive: true });
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", leave);
    return () => {
      /* moving to another page of the website inside the app: this page's view ends here */
      leave();
      window.clearTimeout(timer);
      window.removeEventListener("load", start);
      window.removeEventListener("scroll", measure);
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", leave);
    };
  }, [path]);
}
