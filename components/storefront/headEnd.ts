/* Where the store's header ends on the screen now (--sf-headend), given only to the parts that sit under it over the page (a
   dropdown's panel, the "Added to cart" box, the cart as a page). It changes on every frame while the header moves, and a
   CSS variable goes down to everything inside the element that has it: on the store's root, each of those frames worked out
   the styles of the whole page again (a category of 200 products on an old phone stood still at each step). No React
   components and no browser APIs beyond the elements handed in. */

const NAME = "--sf-headend";

export function headEnd() {
  const under = new Set<HTMLElement>();
  let end = "";
  const give = (el: HTMLElement) => { if (end) el.style.setProperty(NAME, end); else el.style.removeProperty(NAME); };
  return {
    /** The header's end in px from the screen's top; null: not known, so those parts use the header's height (--sf-head) */
    put(low: number | null) {
      const now = low === null ? "" : `${Math.max(0, Math.round(low))}px`;
      if (now === end) return;
      end = now;
      under.forEach(give);
    },
    /** A part that sits under the header, from when it appears (a ref: it has the place before it is first painted) until it goes */
    part(el: HTMLElement | null) {
      if (!el) return;
      under.add(el);
      give(el);
      return () => {
        under.delete(el);
        el.style.removeProperty(NAME);
      };
    },
  };
}

/** A part's ref, as the store hands it to the ones drawn in files of their own (MegaMenu.tsx, Cart.tsx) */
export type UnderHead = ReturnType<typeof headEnd>["part"];
