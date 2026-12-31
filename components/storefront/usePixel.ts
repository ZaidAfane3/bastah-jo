"use client";

import { useEffect, useRef, useState } from "react";
import type { Choice } from "./consent";
import { forgetPixel, pageView, pixelAddress, sendPixel, startPixel, stopPixel, viewContent } from "./pixel";

/** Whether Meta's script may run now: the store has an ID (its plan and Diwan's switch too: server/publicStore.ts), the
    visitor's choice for advertising is yes (consent.ts), and nothing private is open */
export const pixelMayRun = (x: { id: string; choice: Choice | null | undefined; open: boolean; quiet: boolean }): boolean => !!x.id && x.choice === "yes" && x.open && !x.quiet;

/** When a public store tells its merchant's Meta Pixel what (pixel.ts). `id`: "" for none, and in every place that is not
    the public store. `quiet`: the store is still opening, or the shopper's own pages are open. `view`: the page he is on,
    `product`: the product it shows. `seat`: the store's own mark, which what this browser keeps goes by, so it stays the
    store's when its link changes (publicStore.ts seat). */
export function usePixel({ id, slug, seat, choice, quiet, view, round, product }: { id: string; slug: string; seat: string; choice: Choice | null | undefined; quiet: boolean; view: string; /* as in useAnalytics.ts */ round: number; product: { id: number; price: number | null } | null }): void {
  /* the address holds nothing private (read after each draw: a cart link leaves the address once it was used) */
  const [open, setOpen] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (id) setOpen(pixelAddress(window.location.href, slug) !== null);
  });

  /* the page already sent */
  const seen = useRef("");
  const on = pixelMayRun({ id, choice, open, quiet });
  useEffect(() => {
    if (!on) return;
    startPixel(id, slug, seat);
    return () => {
      stopPixel();
      seen.current = "";
    };
  }, [on, id, slug, seat]);

  /* each page once: the same page drawn again is not another view */
  const shown = useRef(product);
  shown.current = product;
  useEffect(() => {
    if (!on || seen.current === `${round} ${view}`) return;
    seen.current = `${round} ${view}`;
    sendPixel(pageView());
    if (shown.current) sendPixel(viewContent(shown.current.id, shown.current.price));
  }, [on, view, round]);

  useEffect(() => {
    /* he refused, or the store has no Pixel any more (so he can't change his choice there): what Meta kept here goes */
    if (seat && (choice === "no" || !id) && window.top === window) forgetPixel(seat);
  }, [choice, seat, id]);
}
