"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FilterBar } from "./Filters";
import { shownGroups, type LogGroups } from "./logGroups";
import { DIWAN_NAV } from "./nav";
import { ShopOnly, useUrlParam } from "./shopBits";
import { ActivitySkeleton } from "./skeletons";
import { storeToday } from "../jordanTime";
import { SEARCH_BOX_MAX } from "../limits";
import { tell } from "./dialogs";
import { ListTop, Accent, Btn, chip, downloadCsv, field, Loaded, LoadMore, PageHead, segBox, segTab, Timeline, useMore, useT, type MoreState } from "./ui";
import { shaped, useListScroll, useListState, type ListField } from "./useListState";

/* What Diwan's two logs share (Staff log, Merchant log): the chips for what to see (?show=, several at once, applied at
   once) and the other filters, applied with "Show", all kept in the address so Back from a store brings the log back as
   it was; one store's lines only (?shop=); and the lines as a timeline, newest first, with "Load more". Each page brings
   its own choices and its own line. The sidebar has one Logs icon for both: a tab for each log stands under the heading,
   and one store's lines stay chosen from one log to the other. */

type LogData = { rows: { id: string; at: string }[]; next: string | null; shopName: string | null };
type Days = "from" | "to";
/* in every log's list: LOG_FIELDS */
type Shared = Days | "show" | "action" | "q";
type Line = React.ComponentProps<typeof Timeline>["rows"][number];

const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
/* q: words to find in the lines (who, the store, the kind of line), applied as typed, as the other lists' search boxes */
export const LOG_FIELDS: Record<Shared, ListField> = { show: shaped(/^[a-z]{1,20}(,[a-z]{1,20}){0,19}$/), action: shaped(/^[\w.:-]{1,80}$/), from: shaped(DAY), to: shaped(DAY), q: shaped(/^[^\n\r]{1,100}$/) };

export const logLabel = "mb-1 block text-xs font-medium text-muted";

/** `list`: the page's own filters and LOG_FIELDS, the same object on every render */
export function useLog<D extends LogData, K extends string = never>(address: string, list: Record<K | Shared, ListField>) {
  const [filters, setFilters] = useListState(list);
  const [draft, setDraft] = useState(filters);
  /* a filter changed by the address (the log's own tab, a link to it) and not by its box: the box follows */
  const [was, setWas] = useState(filters);
  if (was !== filters) {
    const moved = (Object.keys(filters) as (keyof typeof filters)[]).filter((k) => was[k] !== filters[k]);
    setWas(filters);
    if (moved.some((k) => draft[k] !== filters[k])) setDraft({ ...draft, ...Object.fromEntries(moved.map((k) => [k, filters[k]])) });
  }
  /* one store's lines only, from its page's "See all" (?shop=) */
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const url = useMemo(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries<string>(filters)) if (v.trim()) q.set(k, v.trim());
    if (shop) q.set("shop", shop);
    return `${address}?${q}`;
  }, [address, filters, shop]);
  const s = useMore<D>(url, (d) => (d.next ? `before=${d.next}` : null));
  useListScroll(s);
  const clear = () => {
    const none = Object.fromEntries(Object.keys(list).map((k) => [k, ""])) as typeof filters;
    setDraft(none);
    setFilters(none);
  };
  const pick = (k: Days | "action", v: string) => setDraft({ ...draft, [k]: v });
  /* the chips and one exact kind of line are two ways to say what to see: choosing one lets go of the other. The other
     boxes keep what was typed in them and not yet applied. */
  const setShow = (show: string) => {
    setDraft({ ...draft, show, action: "" });
    setFilters({ ...filters, show, action: "" });
  };
  const setQ = (q: string) => {
    setDraft({ ...draft, q });
    setFilters({ ...filters, q });
  };
  const apply = () => {
    const next = draft.action ? { ...draft, show: "" } : { ...draft, show: filters.show };
    setDraft(next);
    setFilters(next);
  };
  /* the chips show by themselves which are chosen, so they are not in the button's number */
  const on = Object.entries<string>(filters).filter(([k, v]) => k !== "show" && k !== "q" && v.trim()).length;
  return { s, draft, setDraft, pick, setShow, show: filters.show as string, action: filters.action as string, q: filters.q as string, setQ, apply, clear, on, shop, setShop, url };
}

type Log<D extends LogData> = {
  s: MoreState<D>; draft: Record<Days | "action", string>; pick: (k: Days | "action", v: string) => void; setShow: (v: string) => void; show: string; action: string;
  apply: () => void; clear: () => void; on: number; shop: string; setShop: (v: string) => void; q: string; setQ: (v: string) => void; url: string;
};

/** `href`: the log's own page, its tab; `id`: starts the boxes' ids; `groups`: the chips; `hides`: the group left out until it is asked for;
    `actions`: the exact kinds of line, with their words; `choices`: the page's own lists, first; `buttons`: the place of Show and Clear */
/* the most lines one file holds: 40 reads of 50, newest first, with the filters and search on the page */
const CSV_MOST = 2000;

export function LogPage<D extends LogData>({ title, href, id, log, groups, hides, actions, choices, buttons = "", line, bar, searchHint, csv }: {
  /** what the search box finds, in its placeholder */
  searchHint: string;
  /** the file's name, its first row and each line's cells, for "Export CSV" */
  csv: { name: string; head: string[]; row: (row: D["rows"][number]) => (string | number | null | undefined)[] };
  title: string; href: string; id: string; log: Log<D>; groups: LogGroups; hides?: string; actions: { value: string; label: string }[]; choices?: React.ReactNode; buttons?: string;
  /** the filters' row in grey, while the page doesn't know yet whether the log has a line */
  bar: React.ReactNode;
  line: (row: D["rows"][number]) => Omit<Line, "id" | "at">;
}) {
  const t = useT();
  const { s, draft } = log;
  const shown = shownGroups(log.show, groups);
  const pill = (label: string, on: boolean, press: () => void) => (
    <button key={label} type="button" aria-pressed={on} onClick={press} className={chip(on)}>{label}</button>
  );
  /* one more group, or one less; the last one let go is the log as it opens */
  const toggle = (g: string) => log.setShow(Object.keys(groups).filter((k) => (k === g ? !shown.includes(k) : shown.includes(k))).join(","));
  /* a log that had a line or a filter keeps its bar: while the next answer is on its way, the lines are still the last
     choice's, and none of those says nothing about the log */
  const [used, setUsed] = useState(false);
  if (!used && (!!s.data?.rows.length || !!log.on || !!log.show)) setUsed(true);
  const plain = !log.action && !shown.length;
  const hidden = hides ? groups[hides] : undefined;
  /* every line the filters and search find, up to CSV_MOST, read page by page as "Load more" does */
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    const rows: D["rows"] = [];
    let before = "";
    let more = true;
    try {
      while (more && rows.length < CSV_MOST) {
        const r = await fetch(`${log.url}${before ? `&before=${before}` : ""}`, { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as D;
        rows.push(...d.rows);
        more = !!d.next;
        before = d.next ?? "";
      }
    } catch {
      setExporting(false);
      return void tell({ title: t("Not exported", "لم يتم التصدير"), body: t("The log didn't load. Try again.", "لم يُحمَّل السجل. حاول مجددًا.") });
    }
    setExporting(false);
    downloadCsv(`${csv.name}-${storeToday()}.csv`, [csv.head, ...rows.slice(0, CSV_MOST).map(csv.row)]);
    if (more) await tell({ title: t(`The file holds the newest ${CSV_MOST} lines`, `يحوي الملف أحدث ${CSV_MOST} سطر`), body: t("Narrow the days or the search for older ones.", "ضيّق الأيام أو البحث لترى الأقدم.") });
  };
  const day = (k: Days, label: string) => (
    <div>
      <label htmlFor={`${id}-${k}`} className={logLabel}>{label}</label>
      <input id={`${id}-${k}`} type="date" className={field} value={draft[k]} onChange={(e) => log.pick(k, e.target.value)} />
    </div>
  );
  return (
    <div>
      <PageHead
        title={title}
        headline={
          <>
            {t("What ", "ماذا ")}
            <Accent>{t("happened", "حدث")}</Accent>
          </>
        }
        actions={
          <Btn kind="ghost" onClick={() => void exportCsv()} disabled={exporting || !s.data?.rows.length}>
            {exporting ? t("Preparing…", "جارٍ التجهيز…") : t("Export CSV", "تصدير CSV")}
          </Btn>
        }
      />

      <nav aria-label={t("Logs", "السجلات")} className={`${segBox} mb-5`}>
        {DIWAN_NAV.filter((i) => i.group === "logs").map((i) => (
          <Link key={i.href} href={log.shop ? `${i.href}?shop=${log.shop}` : i.href} aria-current={i.href === href ? "page" : undefined} className={segTab(i.href === href)}>
            {t(i.en, i.ar)}
          </Link>
        ))}
      </nav>

      <ShopOnly id={log.shop} name={s.data?.shopName} onClear={() => log.setShop("")} />

      {/* hidden while the log has nothing at all (no filter used and no line), only the empty state then (owner, 16 Dec 2026);
          a log that leaves a group out may still have that one, so its chips stay */}
      <ListTop s={s} none={s.data?.rows.length === 0 && !used && !hides} skeleton={bar}>
        <FilterBar
          count={log.on}
          onClear={log.clear}
          searchIcon={{ label: t("Search the log", "البحث في السجل"), typed: !!log.q }}
          search={
            <input
              type="search"
              maxLength={SEARCH_BOX_MAX}
              value={log.q}
              onChange={(e) => log.setQ(e.target.value)}
              placeholder={searchHint}
              aria-label={t("Search the log", "البحث في السجل")}
              className={field}
            />
          }
          tabs={
            <div role="group" aria-label={t("What to show", "ما الذي يظهر")} className="flex flex-wrap gap-2">
              {hidden && pill(t(`All but ${hidden.en.toLowerCase()}`, `الكل عدا ${hidden.ar}`), plain && log.show !== "all", () => log.setShow(""))}
              {pill(t("Everything", "كل شيء"), plain && (!hidden || log.show === "all"), () => log.setShow(hidden ? "all" : ""))}
              {Object.entries(groups).map(([k, g]) => pill(t(g.en, g.ar), shown.includes(k), () => toggle(k)))}
            </div>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              log.apply();
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            {choices}
            <div>
              <label htmlFor={`${id}-action`} className={logLabel}>{t("One kind of line", "نوع واحد من الأسطر")}</label>
              <select id={`${id}-action`} className={field} value={draft.action} onChange={(e) => log.pick("action", e.target.value)}>
                <option value="">{t("Any", "أي نوع")}</option>
                {actions.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            {day("from", t("From", "من"))}
            {day("to", t("To", "إلى"))}
            <div className={`flex items-end gap-2 ${buttons}`}>
              <Btn type="submit">{t("Show", "عرض")}</Btn>
              <Btn type="button" kind="ghost" onClick={log.clear}>{t("Clear", "مسح")}</Btn>
            </div>
          </form>
        </FilterBar>
      </ListTop>

      <Loaded s={s} skeleton={<ActivitySkeleton />}>
        {(d) => (
          <>
            {/* one line each: time · diamond · «<who> · <what>». Nothing here can be edited or deleted. */}
            <Timeline empty={t("Nothing in the log matches yet.", "لا يوجد في السجل ما يطابق بعد.")} rows={d.rows.map((r) => ({ id: r.id, at: r.at, ...line(r) }))} />
            <LoadMore s={s} />
          </>
        )}
      </Loaded>
    </div>
  );
}
