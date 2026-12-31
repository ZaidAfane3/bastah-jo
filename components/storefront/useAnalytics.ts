"use client";

import { useEffect, useRef } from "react";
import type { Choice } from "./consent";
import { atPlace, forgetAnalytics, pageHref, pageView, startAnalytics, stopAnalytics, track, viewItem, type Line } from "./analytics";

/** Whether Google's script may run now: the store has an ID (its plan and Diwan's switch too: server/publicStore.ts), the
    visitor accepted, and a public page is open */
export const mayRun = (x: { id: string; choice: Choice | null | undefined; path: string | null }): boolean => !!x.id && x.choice === "yes" && x.path !== null;

/** When a public store tells its merchant's Google Analytics what (analytics.ts). `id`: "" for none, and in every place that
    is not the public store. `slug`: the store's own mark (publicStore.ts seat). `path`: the open page's own address, null
    while none may be told (the store is still opening, or the shopper's own pages are open). `product`: the product the
    page shows. */
export function useAnalytics({ id, slug, choice, path, title, round, product }: { id: string; slug: string; choice: Choice | null | undefined; path: string | null; title: string; /* goes up when he comes back to the page (StorefrontTheme): another view of it */ round: number; product: Omit<Line, "qty"> | null }): void {
  const on = mayRun({ id, choice, path });
  const now = useRef({ title, product });
  now.current = { title, product };
  /* the page already told: the same page drawn again is not another view */
  const seen = useRef("");
  useEffect(() => {
    if (!on || path === null) return;
    const place = { address: pageHref(window.location.origin, path, window.location.search), title: now.current.title };
    startAnalytics(id, slug, place);
    atPlace(place);
    if (seen.current === `${round} ${path}`) return;
    seen.current = `${round} ${path}`;
    track(pageView());
    if (now.current.product) track(viewItem(now.current.product));
  }, [on, id, slug, path, round]);
  useEffect(() => {
    if (!on) return;
    return () => {
      stopAnalytics();
      seen.current = "";
    };
  }, [on, id, slug]);
  useEffect(() => {
    /* he refused, or the store has no Google Analytics any more (so he can't change his choice there) */
    if (slug && (choice === "no" || !id)) forgetAnalytics(slug);
  }, [choice, slug, id]);
}
