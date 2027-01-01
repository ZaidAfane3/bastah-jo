"use client";

/* The rows of the Products page's list (components/Products.tsx), a component of their own so what is typed in the editor
   beside them never draws them again: everything given to them stays the same object until the list itself changes, and
   each row is drawn again only when something it shows changed. Every product of the list ends up in the page (so the
   browser's find, Tab and a screen reader reach all of them); a long list is drawn part by part, the first ones at once
   and the rest whenever the browser is free. Rows out of view cost nothing to lay out (content-visibility, products.css). */

import { memo, startTransition, useEffect, useMemo, useReducer, useRef } from "react";
import type { Lang } from "./content";
import { Jod } from "./Jod";
import { MissingChip, missingCopy } from "./MissingWords";
import { merchantMoney } from "./moneyText";
import { PIC_SIZES } from "./picture";
import { IC, Ico } from "./productFields";
import { productsCopy } from "./productsContent";
import { missingWords } from "./productWords";
import type { Product } from "./records";
import { shownCategory, type CategoryItem } from "./storefront/categories";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";

/* how many rows not in the page yet are drawn in one go: more than the tallest screen shows, few enough that an old phone
   still answers his next letter; and how many at a time follow by themselves (a letter typed meanwhile goes first) */
export const ROWS_AT_ONCE = 40;
export const ROWS_AFTER = 200;

/** How many of the list's rows, from its start, to draw now: the ones already in the page and at most `most`
    new ones, but always down to the product `to` (the one just saved, which comes into view). */
export function rowsToDraw(list: readonly { id: number }[], had: ReadonlySet<number>, to: number | null = null, most = ROWS_AT_ONCE): number {
  let fresh = 0;
  const stop = list.findIndex((x) => !had.has(x.id) && ++fresh > most);
  if (stop < 0) return list.length;
  return Math.max(stop, to === null ? 0 : list.findIndex((x) => x.id === to) + 1);
}

/* the browser's next free moment, half a second away at most (Safari has no requestIdleCallback) */
function whenFree(f: () => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(f, { timeout: 500 });
    return () => cancelIdleCallback(id);
  }
  const t = setTimeout(f, 30);
  return () => clearTimeout(t);
}

const priceLine = (price: number | null, sale: number | null, lang: Lang) =>
  price === null ? (
    <span className="pp-noprice">{productsCopy[lang].noPrice}</span>
  ) : sale !== null ? (
    <>
      <Jod num={merchantMoney(sale)} lang={lang} className="pp-money" /> <s dir="ltr">{merchantMoney(price)}</s>
    </>
  ) : (
    <Jod num={merchantMoney(price)} lang={lang} className="pp-money" />
  );

type Shared = {
  lang: Lang;
  /* his categories list, to name each product's in the page's language */
  catNames: CategoryItem[];
  /* a store in both languages: a product without its words in one of them says so */
  bothLangs: boolean;
  /* the checkboxes show («تحديد») */
  selecting: boolean;
  /* the same functions for as long as the page is open: a new one would draw every row again */
  onPress: (x: Product) => void;
  onPick: (id: number) => void;
};

const Row = memo(function Row({ x, on, flash, picked, lang, catNames, bothLangs, selecting, onPress, onPick }: Shared & { x: Product; on: boolean; flash: boolean; picked: boolean }) {
  const p = productsCopy[lang];
  const missing = bothLangs && !x.deletedAt ? missingWords(x) : [];
  return (
    <li data-row={x.id} className={`pp-r ${on ? "on" : ""} ${flash ? "flash" : ""} ${x.deletedAt ? "del" : ""} ${x.colours?.length ? "cols" : ""} ${x.featured && !x.deletedAt ? "star" : ""}`} onClick={() => onPress(x)}>
      {selecting && <input type="checkbox" className="pp-ck" checked={picked} onClick={(e) => e.stopPropagation()} onChange={() => onPick(x.id)} aria-label={x.name} />}
      <button type="button" className="pp-ropen" onClick={(e) => { e.stopPropagation(); onPress(x); }}>
        {/* the store's own placeholder when there is no photo, so the product looks the same here as in the store */}
        <ProductPhoto src={x.images?.[0]} hue={noPhotoHue(x.id)} className="pp-th" sizes={PIC_SIZES.thumb} imgStyle={x.focus ? { objectPosition: `${x.focus.x}% ${x.focus.y}%` } : undefined} />
        <span className="pp-rm">
          <span className="pp-rn">
            <span dir="auto">{x.name}</span>
            {x.featured && !x.deletedAt && <span title={p.featuredTag} className="inline-grid flex-none"><Ico {...IC.star} tint={IC.star.d} /></span>}
            {x.hidden && <span className="pp-tag">{p.hiddenTag}</span>}
            {missing.length > 0 && <MissingChip small>{missingCopy[lang].chip[missing[0].lang]}</MissingChip>}
            {!!x.deletedAt && <span className="pp-tag bad">{p.deletedTag}</span>}
          </span>
          <span className="pp-rmeta">
            <bdi>{x.categories.map((n) => shownCategory(n, catNames, lang)).join(lang === "ar" ? "، " : ", ") || p.otherCategory}</bdi> ·{" "}
            {x.unlimited ? p.unlimitedShort : x.quantity <= 0 ? <b className="pp-out">{p.soldOut}</b> : <bdi>{p.pcs(x.quantity)}</bdi>}
          </span>
          {/* its colours: a small swatch of each (the merchant's own colours), six at most then +N */}
          {!!x.colours?.length && (
            <span className="mt-0.5 flex items-center gap-1" aria-label={x.colours.map((c) => (lang === "ar" ? c.ar || c.en : c.en || c.ar)).join(lang === "ar" ? "، " : ", ")}>
              {x.colours.slice(0, 6).map((c) => <span key={c.id} aria-hidden title={lang === "ar" ? c.ar || c.en : c.en || c.ar} className="h-3 w-3 rounded-full border border-control" style={{ background: c.hex }} />)}
              {x.colours.length > 6 && <span dir="ltr" aria-hidden className="text-[11px] text-dk-muted">+{x.colours.length - 6}</span>}
            </span>
          )}
          <span className="pp-rp">{priceLine(x.price, x.sale, lang)}</span>
        </span>
      </button>
    </li>
  );
});

export const ProductRows = memo(function ProductRows({ list, open, flash, picked, ...shared }: Shared & {
  list: Product[];
  /* the product open in the editor, and the one just saved, whose row flashes */
  open: number | "new" | null;
  flash: number | null;
  picked: number[];
}) {
  /* the products whose rows are in the page: a list that changes keeps them, so a search emptied again or a new sort
     draws a few new rows at a time too */
  const had = useRef<ReadonlySet<number>>(new Set());
  const [part, next] = useReducer((n: number) => n + 1, 0);
  const partDrawn = useRef(0);
  const upTo = useMemo(() => rowsToDraw(list, had.current, flash, part === partDrawn.current ? ROWS_AT_ONCE : ROWS_AFTER), [list, flash, part]);
  useEffect(() => {
    had.current = new Set(list.slice(0, upTo).map((x) => x.id));
    partDrawn.current = part;
    if (upTo < list.length) return whenFree(() => startTransition(next));
  }, [list, upTo, part]);
  const ticked = useMemo(() => new Set(picked), [picked]);
  return list.slice(0, upTo).map((x) => <Row key={x.id} x={x} on={open === x.id} flash={flash === x.id} picked={ticked.has(x.id)} {...shared} />);
});
