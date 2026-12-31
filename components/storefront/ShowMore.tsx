"use client";

import type { Lang } from "../content";

/* The end of a long list of products (the store's main list, a category, the search results): how many of them show, and
   "Show more" for the next ones. Drawing every card of a category of 1,400 products held an old phone for 9 seconds. */

/** How many products a list shows at first when the merchant set no number of his own, and how many more "Show more" brings
    each time. Whole rows of 2, 3, 4 and 6 */
export const FIRST_CARDS = 48;
/** This many of a list's products, up to a whole row (5 in a row: 50), so no gap shows above "Show more". A list saved with
    no number of columns is never left empty by it */
export const wholeRows = (n: number, cols: number) => (cols > 1 ? Math.ceil(n / cols) * cols : n);

/** How many products "Show more" brought after the first ones, and for what: the page, with these filters and this sorting
    (`of`) */
export type More = { page?: string; of: string; n: number };
/** What it brought, for what is shown now: the same while nothing changed, nothing yet once a filter or the sorting did, and
    what was kept for a page he came back to (`was`) */
export const moreOf = (saved: More, page: string | undefined, of: string, was?: More): More =>
  saved.page === page && saved.of === of ? saved : saved.page !== page && was?.of === of ? was : { page, of, n: 0 };

/** What it brought when the page opens: what was kept for it, or everything where the address asks for the whole list
    (?show=all). The store's loading screen may have kept "nothing yet" for the same page a moment before (it is drawn with
    the first products only), so that never cuts the whole list short. */
export const moreAtStart = (whole: boolean, page: string | undefined, of: string, was?: More): More =>
  was && !(whole && was.of === of) ? was : { page, of, n: whole ? Infinity : 0 };

/* the cards that were there may be drawn anew, and the browser would then hold on to the button under them and carry the
   page to the end of the list: it stays where it is while the list grows, so the first new products are in view */
export const keepPlace = () => {
  const page = document.documentElement.style;
  page.setProperty("overflow-anchor", "none");
  setTimeout(() => page.removeProperty("overflow-anchor"), 400);
};
/** The keyboard goes on from the first product that came (`from`: how many there were) */
export const focusCard = (list: { readonly current: HTMLElement | null }, from: number) =>
  requestAnimationFrame(() => list.current?.querySelectorAll("article")[from]?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true }));

/** `href`: the address that shows the whole list (?show=all), where the store has addresses: a plain press brings the next
    ones here, and search engines (or a new tab) follow it, so no product is left without a link to it. */
export function ShowMore({ lang, shown, of, href, onMore }: { lang: Lang; shown: number; of: number; href?: string; onMore: (e: React.MouseEvent) => void }) {
  const look = "inline-flex min-h-[48px] items-center justify-center rounded-[var(--sf-btn)] border-2 border-[var(--sf-text)] px-8 text-base font-bold text-[var(--sf-text)] transition hover:bg-[var(--sf-text)] hover:text-[var(--sf-bg,#fff)]";
  const words = lang === "ar" ? "عرض المزيد" : "Show more";
  return (
    <div data-sf-more="" className="mt-8 text-center">
      <p className="mb-3 text-sm text-sf-text/70">{lang === "ar" ? `${shown} من ${of} منتجًا` : `${shown} of ${of} products`}</p>
      {href ? <a href={href} onClick={onMore} className={look}>{words}</a> : <button type="button" onClick={onMore} className={look}>{words}</button>}
    </div>
  );
}
