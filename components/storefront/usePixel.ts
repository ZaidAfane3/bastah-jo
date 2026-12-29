"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { forgetPixel, keepPixelChoice, pageView, pixelAddress, pixelChoice, pixelChoiceKey, sendPixel, startPixel, stopPixel, viewContent, type PixelChoice } from "./pixel";

/* When a public store may run its merchant's Meta Pixel (pixel.ts), and what the visitor sees of it: the notice
   (PixelNotice.tsx) until he chose, and again from the footer's «خيارات الخصوصية» / "Privacy choices". */

export type PixelSeat = {
  /** the notice is open */
  asking: boolean;
  /** what he chose before, when he opened it again himself */
  chosen: PixelChoice | null;
  /** the footer's link; none for a store without a Pixel */
  reopen?: () => void;
  answer: (choice: PixelChoice) => void;
};

/** Whether Meta's script may run now: the store has an ID (its plan too: server/publicStore.ts), the visitor pressed Allow,
    and nothing private is open */
export const pixelMayRun = (x: { id: string; choice: PixelChoice | null | undefined; open: boolean; quiet: boolean }): boolean => !!x.id && x.choice === "yes" && x.open && !x.quiet;

/** `id`: the store's Pixel ID ("": none, and in every place that is not the public store). `quiet`: the store is still
    opening, or the visitor's own pages are open. `view`: the page he is on, `product`: the product it shows. */
export function usePixel(id: string, slug: string, quiet: boolean, view: string, product: { id: number; price: number | null } | null): PixelSeat {
  /* undefined: not read yet. In a frame (a preview of the store in another page) it stays so: nothing is asked or sent */
  const [choice, setChoice] = useState<PixelChoice | null | undefined>(undefined);
  /* the store has no Pixel now (he took it away, his plan ended, Diwan stopped it): what Meta's script kept here goes, as
     the footer no longer has a way to ask for it */
  const none = !id && !!slug && !quiet;
  useEffect(() => {
    if (none && window.top === window) forgetPixel(slug);
  }, [none, slug]);
  const [again, setAgain] = useState(false);
  /* the address holds nothing private (read after each draw: a cart link leaves the address once it was used) */
  const [open, setOpen] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (id) setOpen(pixelAddress(window.location.href, slug) !== null);
  });
  useEffect(() => {
    if (!id || window.top !== window) return;
    const read = () => setChoice(pixelChoice(slug));
    read();
    /* changed in another tab */
    const other = (e: StorageEvent) => (e.key === pixelChoiceKey(slug) || e.key === null) && read();
    window.addEventListener("storage", other);
    return () => window.removeEventListener("storage", other);
  }, [id, slug]);

  /* the page already sent */
  const seen = useRef("");
  const on = pixelMayRun({ id, choice, open, quiet });
  useEffect(() => {
    if (!on) return;
    startPixel(id, slug);
    return () => {
      stopPixel();
      seen.current = "";
    };
  }, [on, id, slug]);

  /* each page once: the same page drawn again is not another view */
  const shown = useRef(product);
  shown.current = product;
  useEffect(() => {
    if (!on || seen.current === view) return;
    seen.current = view;
    sendPixel(pageView());
    if (shown.current) sendPixel(viewContent(shown.current.id, shown.current.price));
  }, [on, view]);

  const answer = useCallback(
    (c: PixelChoice) => {
      keepPixelChoice(slug, c);
      if (c === "no") forgetPixel(slug);
      setChoice(c);
      setAgain(false);
    },
    [slug],
  );
  const reopen = useCallback(() => setAgain(true), []);
  return { asking: !!id && !quiet && (again || (choice === null && open)), chosen: again ? (choice ?? null) : null, reopen: id ? reopen : undefined, answer };
}
