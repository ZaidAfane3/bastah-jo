"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";
import { DkIcon } from "../dash/Icon";
import type { FreeStart, PlanId } from "../plans";
import { PIC_SIZES, pictureProps } from "../picture";
import { usePrefs } from "../Prefs";
import { contrast } from "../storefront/footerColors";
import type { StoreFront } from "@/server/storeFront";
import { planLine } from "./planBits";
import { statusOptions, StoreNo } from "./shopBits";
import { Bone, useFmt, useT } from "./ui";
import "./stores.css";

/* Diwan's list of stores, from the owner's design SL1 (29 Dec 2026): the numbers that filter it, and a row per store that
   starts with its little shop front. The look is stores.css; the page keeps the search, the filters, the sort, the CSV
   and "Load more" (app/diwan/(console)/shops/page.tsx). */

export type StoreRow = {
  id: string;
  name: string;
  slug: string | null;
  store_number: number | null;
  status: string;
  setup_done: number;
  product_count: number;
  store_orders: number;
  store_sales: string;
  hand_orders: number;
  last_seen_at: string | null;
  created_at: string;
  plan: PlanId | null;
  free?: FreeStart | null;
  front?: StoreFront | null;
};

const EASE = "cubic-bezier(.22,.8,.25,1)";
/* asked for less motion: nothing moves */
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How many stores have each status, each number a filter. The numbers are all the stores' (they don't follow the search or
    the filters); one line slides under the chosen one. They roll up once, when the page opens. */
export function StoreTotals({ totals, value, onPick }: { totals: Record<string, number>; value: string; onPick: (status: string) => void }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  /* the line under the chosen number: slid there when another is chosen, put there at once when the page's width changes */
  useLayoutEffect(() => {
    const all = box.current;
    const bar = line.current;
    if (!all || !bar) return;
    const place = (move: boolean) => {
      const on = all.querySelector('[aria-pressed="true"]');
      if (!on) return;
      const [p, r] = [all.getBoundingClientRect(), on.getBoundingClientRect()];
      const from = getComputedStyle(bar).transform;
      const to = `translate(${r.left - p.left}px, ${r.bottom - p.bottom + 1}px) scaleX(${r.width})`;
      bar.getAnimations().forEach((a) => a.cancel());
      bar.style.transform = to;
      if (move && !calm()) bar.animate([{ transform: from }, { transform: to }], { duration: 340, easing: EASE });
    };
    place(placed.current);
    placed.current = true;
    /* its first call comes at once, with nothing resized: it would cut the slide */
    let first = true;
    const ro = new ResizeObserver(() => (first ? void (first = false) : place(false)));
    /* each number too: the font arriving or a longer count moves the ones after it */
    [all, ...all.querySelectorAll("button")].forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [value, lang]);
  useEffect(() => {
    if (calm()) return;
    box.current?.querySelectorAll("b i").forEach((el, i) => el.animate([{ transform: "translateY(105%)" }, { transform: "none" }], { duration: 520, delay: i * 55, easing: EASE, fill: "backwards" }));
  }, []);
  const sum = Object.values(totals).reduce((a, n) => a + n, 0);
  return (
    <div ref={box} className="totals" role="group" aria-label={t("Status", "الحالة")}>
      {[{ value: "", label: t("All", "الكل") }, ...statusOptions(t)].map((o) => (
        <button key={o.value || "all"} type="button" aria-pressed={value === o.value} onClick={() => onPick(o.value)}>
          <b>
            <i>{f.num(o.value ? (totals[o.value] ?? 0) : sum)}</i>
          </b>
          {o.label}
        </button>
      ))}
      <span ref={line} className="totals__line" aria-hidden="true" />
    </div>
  );
}

/* a picture that can't be opened leaves its place empty */
const Pic = ({ src }: { src: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img {...pictureProps(src, PIC_SIZES.thumb)} alt="" loading="lazy" decoding="async" onError={(e) => (e.currentTarget.style.display = "none")} />
);

/** The store's front in small: its cover, or its colour with its first product, and three of its products under it. A store
    with neither shows the first letter of its name (without «متجر» before it). */
function Front({ name, front }: { name: string; front?: StoreFront | null }) {
  if (!front?.cover && !front?.items.length) {
    const letter = Array.from(name.replace(/^متجر\s+/, "").trim())[0] ?? "؟";
    return <span className="front is-letter">{letter}</span>;
  }
  /* white lines on a dark store colour (the store's own colour, saved as a hex) */
  const dark = !!front.color && contrast("#ffffff", front.color) >= contrast("#1f0433", front.color);
  return (
    <span className="front">
      <span className="front__bar" />
      {front.cover ? (
        <span className="front__hero has-banner"><Pic src={front.cover} /></span>
      ) : (
        <span className={`front__hero${dark ? " is-dark" : ""}`} style={front.color ? ({ "--store": front.color } as React.CSSProperties) : undefined}>
          <span className="front__words" />
          <Pic src={front.items[0]} />
        </span>
      )}
      <span className="front__items">
        {front.items.map((src, i) => (
          <span key={i}><Pic src={src} /></span>
        ))}
      </span>
      <span className="front__shutter" />
    </span>
  );
}

/** The rows. When the list changes, the rows that stay slide to their new place and the new ones fade in; the first time, the
    fronts of the stores that can be open raise their shutter. */
export function StoreRows({ rows }: { rows: StoreRow[] }) {
  const t = useT();
  const f = useFmt();
  const list = useRef<HTMLUListElement>(null);
  /* where each row was; null before the first list */
  const was = useRef<Map<string, number> | null>(null);
  useLayoutEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const top = ul.getBoundingClientRect().top;
    const items = [...ul.children] as HTMLElement[];
    const now = new Map(items.map((el) => [el.dataset.id ?? "", el.getBoundingClientRect().top - top]));
    const old = was.current;
    was.current = now;
    if (calm()) return;
    if (!old) {
      ul.querySelectorAll(".store:not(.is-ended):not(.is-suspended) .front__shutter").forEach((el, i) =>
        el.animate([{ transform: "none" }, { transform: "translateY(-101%)" }], { duration: 620, delay: 260 + Math.min(i, 8) * 80, easing: "cubic-bezier(.6,0,.2,1)", fill: "backwards" }),
      );
      return;
    }
    for (const el of items) {
      const [from, to] = [old.get(el.dataset.id ?? ""), now.get(el.dataset.id ?? "") ?? 0];
      if (from === undefined) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
      else if (from !== to) el.animate([{ transform: `translateY(${Math.max(-500, Math.min(500, from - to))}px)` }, { transform: "none" }], { duration: 380, easing: EASE });
    }
  }, [rows]);
  const names = Object.fromEntries(statusOptions(t).map((o) => [o.value, o.label]));
  const orders = (n: number) => (n ? f.count(n, ["order", "orders"], { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا" }) : t("No orders", "لا طلبات"));
  const products = (n: number) => (n ? f.count(n, ["product", "products"], { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" }) : t("No products", "لا منتجات"));
  return (
    <ul ref={list} className="list">
      {rows.map((r) => (
        <li key={r.id} data-id={r.id} className={`store is-${r.status}`}>
          <div className="store__front" aria-hidden="true">
            <Front name={r.name} front={r.front} />
          </div>
          <div className="store__name">
            <h2 title={r.name || undefined}>
              <Link href={`/diwan/shops/${r.id}`}><bdi>{r.name || t("(no name yet)", "(بلا اسم بعد)")}</bdi></Link>
            </h2>
            <small className="store__link">
              {r.slug && <bdi dir="ltr">/{r.slug}</bdi>}
              {r.slug && r.store_number != null && t(", ", "، ")}
              <StoreNo n={r.store_number} className="" />
            </small>
          </div>
          <div className="store__state">
            <span className="store__status">{names[r.status] ?? r.status}</span>
            <small>{planLine(t, f, r.plan, r.free ?? null)}</small>
          </div>
          <div className="store__set">
            <span>{products(r.product_count)}</span>
            <small><bdi dir="ltr">{r.setup_done}/6</bdi> {t("steps", "خطوات")}</small>
          </div>
          {/* what came through the store's page; what the merchant added himself is said beside it, never in the sum */}
          <div className="store__sales">
            <b>{f.jod(r.store_sales)}</b>
            <small>
              {orders(r.store_orders)}
              {r.hand_orders > 0 && t(`, added ${f.num(r.hand_orders)}`, `، مضافة ${f.num(r.hand_orders)}`)}
            </small>
          </div>
          <div className="store__dates">
            <span>{r.last_seen_at ? <>{t("Seen", "ظهر")} {f.ago(r.last_seen_at)}</> : t("Not seen yet", "لم يظهر بعد")}</span>
            <small>{t("Joined", "سجّل")} {f.date(r.created_at)}</small>
          </div>
          <span className="store__go" aria-hidden="true"><DkIcon name="chev" size={20} /></span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- while it loads: the same rules, so nothing moves when the stores come ---------- */
const Grey = ({ h, w }: { h: number; w: number | string }) => (
  <span className="flex items-center" style={{ height: h }}><Bone className="h-3.5 max-w-full" style={{ width: w }} /></span>
);

export const StoreTotalsSkeleton = () => (
  <>
    {/* (on a phone, as stores.css: smaller, and one name in each row takes two lines in English, and in Arabic
        on a narrow phone) */}
    <div className="totals" aria-hidden="true">
      {[30, 44, 140, 86, 130, 50].map((w, i) => (
        <span key={i} className={`min-w-0 pb-3 max-sm:pb-[10px] ${i === 2 || i === 3 ? "max-sm:ltr:pb-8" : ""} ${i === 2 || i === 4 ? "max-[379px]:pb-8" : ""}`}>
          <span className="flex h-[46px] items-center max-sm:h-[38px]"><Bone className="h-7 w-10 !rounded-lg" /></span>
          <span className="block max-sm:-my-0.5"><Grey h={26} w={w} /></span>
        </span>
      ))}
    </div>
    <div className="find" aria-hidden="true">
      <span className="find__box"><Bone className="h-[50px] w-full !rounded-xl" /></span>
      <Grey h={46} w={84} />
      <Grey h={46} w={150} />
    </div>
  </>
);

export const StoreRowsSkeleton = () => (
  <ul className="list" aria-hidden="true">
    {Array.from({ length: 8 }, (_, i) => (
      <li key={i} className="store">
        <div className="store__front"><span className="front !block !bg-fg/10 !shadow-none" /></div>
        <div className="store__name"><Grey h={32} w={i % 2 ? 130 : 170} /><small className="store__link"><Grey h={24} w={180} /></small></div>
        <div className="store__state"><Grey h={26} w={i % 3 ? 60 : 120} /><small><Grey h={24} w={90} /></small></div>
        <div className="store__set"><Grey h={26} w={70} /><small><Grey h={24} w={80} /></small></div>
        <div className="store__sales"><Grey h={32} w={96} /><small><Grey h={24} w={70} /></small></div>
        <div className="store__dates"><Grey h={26} w={110} /><small><Grey h={24} w={130} /></small></div>
      </li>
    ))}
  </ul>
);
