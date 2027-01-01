"use client";

import { useNews } from "@/components/diwan/badges";
import { useEffect, useId, useState } from "react";
import { Select, statusOptions, storeLink } from "@/components/diwan/shopBits";
import { Accent, downloadCsv, Empty, Fresh, ListTop, Loaded, LoadMore, PageHelp, send, useFmt, useMore, useT } from "@/components/diwan/ui";
import { tell } from "@/components/diwan/dialogs";
import { cutNote } from "@/components/diwan/exportCut";
import { PLAN_STATES } from "@/components/plans";
import { PLAN_STATE_WORDS } from "@/components/diwan/planBits";
import { askOwnPassword, passwordAgainWords } from "@/components/diwan/passwordAgain";
import { FilterGlyph } from "@/components/diwan/Filters";
import { DkIcon } from "@/components/dash/Icon";
import { StoreRows, StoreRowsSkeleton, StoreTotals, StoreTotalsSkeleton, type StoreRow } from "@/components/diwan/StoresList";
import { oneOf, typedText, useListScroll, useListState } from "@/components/diwan/useListState";
import { storeToday } from "@/components/jordanTime";
import { SEARCH_BOX_MAX } from "@/components/limits";

/* a row of the list (StoresList.tsx StoreRow), and what only the export's rows hold (behind the password) */
type ExportRow = StoreRow & {
  owner: string;
  email?: string;
  phone?: string;
  /* opened to customers at least once: what the list's «منشور» filter and the export's "published" mean (server/shops.ts) */
  opened: boolean;
  ship_mode: string;
  hand_sales: string;
  plan_paid_until: string | null;
};
/* totals: how many stores have each status, never searched or filtered */
type List = { rows: StoreRow[]; total: number; page: number; pages: number; canExport: boolean; totals: Record<string, number> };

type FilterKey = "status" | "setup" | "published" | "ship" | "plan" | "sort";
type Filters = Record<FilterKey, string>;
/* the search, filters and sort, kept in the address so Back from a store brings the list back as it was */
const LIST = {
  q: typedText(100),
  status: oneOf(["", "open", "ready", "paused", "ended", "suspended"]),
  setup: oneOf(["", "done", "partial", "none"]),
  published: oneOf(["", "yes", "no"]),
  ship: oneOf(["", "yes", "no"]),
  plan: oneOf(["", ...PLAN_STATES]),
  sort: oneOf(["newest", "seen", "name", "products", "orders", "sales"]),
};

/* Every shop, searched and filtered by the server, in the owner's design SL1 (29 Dec 2026): the numbers of the stores by
   status are the filter, one line holds the search, the filters and the sort, and each row starts with the store's little
   front (components/diwan/StoresList.tsx, stores.css). Pressing anywhere on a row opens the store's page, which has the
   phone (behind the password) and the theme. */
export default function ShopsPage() {
  const t = useT();
  const f = useFmt();
  const [list, setList] = useListState(LIST);
  const typed = list.q;
  const setTyped = (q: string) => setList({ q });
  const [q, setQ] = useState(typed.trim());
  const filters: Filters = { status: list.status, setup: list.setup, published: list.published, ship: list.ship, plan: list.plan, sort: list.sort };
  const [exporting, setExporting] = useState(false);
  /* the filters open and close under the search line */
  const [open, setOpen] = useState(false);
  const panel = useId();

  /* the search runs a moment after typing stops */
  useEffect(() => {
    const h = setTimeout(() => {
      setQ(typed.trim());
    }, 350);
    return () => clearTimeout(h);
  }, [typed]);

  const params = new URLSearchParams({ ...(q ? { q } : {}), ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
  const s = useMore<List>(`/api/diwan/shops?${params}`, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  /* a new store raises the sidebar's number: the list shows it (components/diwan/badges.tsx) */
  useNews("shops", s.follow);
  useListScroll(s);
  const setFilter = (k: keyof Filters) => (v: string) => setList({ [k]: v });

  /* the file holds every merchant's contacts: the staff member's own password first (server/staffConfirm.ts passwordAgain) */
  const exportCsv = async () => {
    const myPassword = await askOwnPassword(t, {
      title: t("Export the store list", "تصدير قائمة المتاجر"),
      body: t("The file holds the merchants' names, emails and mobiles. Type your own password to confirm.", "يحوي الملف أسماء التجار وبريدهم وجوالاتهم. اكتب كلمة مرورك للتأكيد."),
      confirm: t("Export", "تصدير"),
    });
    if (myPassword === null) return;
    setExporting(true);
    const r = await send(`/api/diwan/shops/export?${params}`, "POST", { myPassword });
    const j = r.data;
    setExporting(false);
    if (!r.ok || !j?.rows) {
      if (r.status !== 401) await tell({ title: t("Not exported", "لم يتم التصدير"), body: passwordAgainWords(t, j, { exporting: true }) ?? t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا.") });
      return;
    }
    downloadCsv(`bastah-stores-${storeToday()}.csv`, [
      ["id", "store number", "store", "link", "owner", "email", "phone", "status", "plan", "paid until", "setup", "published", "bastah ship", "products", "store page orders", "store page sales JOD", "orders added by merchant", "sales added by merchant JOD", "last seen", "signed up"],
      ...(j.rows as ExportRow[]).map((r) => [
        r.id,
        r.store_number ?? "",
        r.name,
        storeLink(r.slug),
        r.owner,
        r.email,
        r.phone,
        r.status,
        r.plan ?? "free start",
        r.plan_paid_until ?? "",
        `${r.setup_done}/6`,
        r.opened ? "yes" : "no",
        r.ship_mode === "seen" ? "yes" : "no",
        r.product_count,
        r.store_orders,
        r.store_sales,
        r.hand_orders,
        r.hand_sales,
        r.last_seen_at ?? "",
        r.created_at,
      ]),
    ]);
    const cut = cutNote(t, j.rows.length, j.total);
    if (cut) await tell(cut);
  };

  const all = t("All", "الكل");
  /* no store has signed up at all (not "none match"): the chips, the search, the filters and the sort hide until there
     is one (owner, 16 Dec 2026: nothing to filter, only the empty state) */
  /* by the counts, which no search or filter changes: the search box and the counts stay while he clears a search */
  const nothingAtAll = !!s.data && !Object.values(s.data.totals).some(Boolean);
  /* what "Clear" clears, and what the matches line follows: the chosen status has its own number above */
  const chosen = (["status", "setup", "published", "ship", "plan"] as const).filter((k) => filters[k]).length;
  const narrowed = !!q || chosen > (filters.status ? 1 : 0);
  return (
    <div className="stores">
      <div className="stores__top">
        <div>
          <div className="relative flex items-center gap-2.5">
            <h1>
              {t("Every ", "كل ")}
              <Accent>{t("store", "متجر")}</Accent>
              {t(" in one place", " في مكان واحد")}
            </h1>
            <PageHelp />
          </div>
          <p>{t("Click a store to see its history and notes.", "انقر على متجر لترى سجله وملاحظاته.")}</p>
          <div className="mt-1">
            <Fresh s={s} />
          </div>
        </div>
        {(!s.data || s.data.canExport) && (
          <button type="button" className="plain" onClick={exportCsv} disabled={exporting || !s.data?.total}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
            </svg>
            {exporting ? t("Preparing…", "جارٍ التجهيز…") : t("Export CSV", "تصدير CSV")}
          </button>
        )}
      </div>

      <ListTop s={s} none={nothingAtAll} skeleton={<StoreTotalsSkeleton />}>
      {s.data && <StoreTotals totals={s.data.totals} value={filters.status} onPick={setFilter("status")} />}
      <div className="find">
        <label className="find__box">
          <DkIcon name="search" size={21} />
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={SEARCH_BOX_MAX}
            placeholder={t("Store name, link or number, owner's name, or the full email or mobile", "اسم المتجر أو رابطه أو رقمه، اسم المالك، أو البريد أو الجوال كاملًا")}
            aria-label={t("Search stores", "البحث في المتاجر")}
          />
        </label>
        <button type="button" className="plain" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
          <FilterGlyph size={19} />
          {t("Filters", "التصفية")}
          {chosen > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-[11px] font-bold tabular-nums text-onink">{chosen}</span>}
        </button>
        {chosen > 0 && (
          <button type="button" className="plain" onClick={() => setList({ status: "", setup: "", published: "", ship: "", plan: "" })}>
            {t("Clear", "مسح")}
          </button>
        )}
        <label className="sort">
          {t("Sort by", "الترتيب حسب")}
          <select aria-label={t("Sort by", "الترتيب حسب")} value={filters.sort} onChange={(e) => setFilter("sort")(e.target.value)}>
            {[
              { value: "newest", label: t("Newest", "الأحدث") },
              { value: "seen", label: t("Last seen", "آخر ظهور") },
              { value: "name", label: t("Name", "الاسم") },
              { value: "products", label: t("Products", "المنتجات") },
              { value: "orders", label: t("Orders through the store page", "الطلبات عبر صفحة المتجر") },
              { value: "sales", label: t("Sales through the store page", "المبيعات عبر صفحة المتجر") },
            ].map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <DkIcon name="chev" size={18} />
        </label>
      </div>
      <div id={panel} hidden={!open} className="mb-2 mt-1 rounded-2xl bg-page p-4">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <Select label={t("Status", "الحالة")} value={filters.status} onChange={setFilter("status")} options={[{ value: "", label: `${t("Status", "الحالة")}: ${all}` }, ...statusOptions(t)]} />
        <Select
          label={t("Setup", "الإعداد")}
          value={filters.setup}
          onChange={setFilter("setup")}
          options={[
            { value: "", label: `${t("Setup", "الإعداد")}: ${all}` },
            { value: "done", label: t("Setup finished (6/6)", "اكتمل الإعداد (6/6)") },
            { value: "partial", label: t("Setup started", "بدأ الإعداد") },
            { value: "none", label: t("Setup not started", "لم يبدأ الإعداد") },
          ]}
        />
        <Select
          label={t("Published", "منشور")}
          value={filters.published}
          onChange={setFilter("published")}
          options={[
            { value: "", label: `${t("Published", "النشر")}: ${all}` },
            { value: "yes", label: t("Published", "منشور") },
            { value: "no", label: t("Not published", "غير منشور") },
          ]}
        />
        <Select
          label={t("Bastah Ship", "شحن بسطة")}
          value={filters.ship}
          onChange={setFilter("ship")}
          options={[
            { value: "", label: `${t("Bastah Ship", "شحن بسطة")}: ${all}` },
            { value: "yes", label: t("Uses Bastah Ship", "يستخدم شحن بسطة") },
            { value: "no", label: t("Own delivery", "توصيل خاص") },
          ]}
        />
        <Select
          label={t("Plan", "الباقة")}
          value={filters.plan}
          onChange={setFilter("plan")}
          options={[
            { value: "", label: `${t("Plan", "الباقة")}: ${all}` },
            ...PLAN_STATES.map((x) => ({ value: x, label: t(PLAN_STATE_WORDS[x].en, PLAN_STATE_WORDS[x].ar) })),
          ]}
        />
      </div>
      </div>
      </ListTop>

      <Loaded s={s} skeleton={<StoreRowsSkeleton />}>
        {(d) => (
          <>
            {narrowed && d.rows.length > 0 && (
              <p role="status" className="matches">
                {f.count(d.total, ["store matches", "stores match"], { one: "متجر واحد مطابق", two: "متجران مطابقان", few: "متاجر مطابقة", many: "متجرًا مطابقًا" })}
              </p>
            )}
            {d.rows.length ? (
              <StoreRows rows={d.rows} />
            ) : (
              <Empty
                title={
                  q || Object.entries(filters).some(([k, v]) => k !== "sort" && v)
                    ? q
                      ? t(
                          "No stores found. You can search by store name, link, the owner's name (full words), the full email, or the full mobile number.",
                          "لا توجد متاجر. يمكنك البحث باسم المتجر أو الرابط أو اسم المالك (كلمات كاملة) أو البريد الإلكتروني كاملًا أو رقم الجوال كاملًا.",
                        )
                      : t("No stores match these filters.", "لا توجد متاجر مطابقة لهذه الفلاتر.")
                    : t("No stores have signed up yet.", "لم يسجّل أي متجر بعد.")
                }
              />
            )}
            <LoadMore s={s} total={d.total} />
          </>
        )}
      </Loaded>
    </div>
  );
}
