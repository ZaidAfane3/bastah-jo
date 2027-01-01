"use client";

import { useNews } from "@/components/diwan/badges";
import { useRef, useState } from "react";
import { shaped, typedText, useListScroll, useListState } from "@/components/diwan/useListState";
import { creditsWords, MethodBadge, MethodSelect, ShopAndOwner, ShopOnly, useUrlParam } from "@/components/diwan/shopBits";
import { ListTop, Badge, Btn, card, DataTable, downloadCsv, field, Loaded, LoadMore, PageHead, send, td, useFmt, useMore, useT } from "@/components/diwan/ui";
import { tell } from "@/components/diwan/dialogs";
import { cutNote } from "@/components/diwan/exportCut";
import { askOwnPassword, passwordAgainWords } from "@/components/diwan/passwordAgain";
import { PaymentsBarSkeleton, PaymentsSkeleton } from "@/components/diwan/skeletons";
import { EditPaymentDialog } from "@/components/diwan/PaymentEdit";
import { PlanTransfers } from "@/components/diwan/PlanTransfers";
import { FilterBar } from "@/components/diwan/Filters";
import type { Bi } from "@/components/storefront/config";
import { findTheme } from "@/components/themes";
import { storeToday } from "@/components/jordanTime";
import { paymentNumber } from "@/components/paidToBastah";
import { PaymentMark } from "@/components/PaymentMethodIcon";
import { SEARCH_BOX_MAX } from "@/components/limits";

type Pay = {
  /* a payment staff recorded, or a theme bought in the theme store */
  kind: "payment" | "theme";
  /* false: a theme taken before themes were paid for, so nothing was charged and it is not money received */
  charged: boolean;
  id: string;
  shop_id: string;
  shop: string | null;
  /* the store number (server/storeNumber.ts): what the merchant writes in his transfer note */
  store_number: number | null;
  owner: string;
  /* only in the export's rows (behind the password), never in the list's (security F08) */
  email?: string;
  amount: string;
  /* empty for a theme taken before the checkout recorded the way to pay */
  method: string | null;
  reference: string;
  paid_on: string;
  note: string;
  marked_by: string | null;
  theme_id: string | null;
  /* the theme store's name for it (catalog_themes); empty for a code theme whose name Diwan never changed */
  theme_name: Bi | null;
  /* the photos of the pack it bought (photo credits) */
  credits: number | null;
};
/* a card with a little less room inside (a second padding class would lose to the card's own p-5) */
const tile = card.replace("p-5", "p-4");
/* the method the list is narrowed to: its card outlined in purple */
const tileOn = tile.replace("ring-1 ring-fg/[0.08]", "ring-2 ring-primary");

type Use = { count: number; total: string; stores: number };
type Data = {
  /* count: every row matching; paid and total: those that are money received (`charged`) */
  rows: Pay[]; count: number; paid: number; total: string; page: number; pages: number; methods: (Use & { method: string; on: boolean })[]; all: Use;
  /* how many of each kind match the other filters, for the tabs */
  kinds: { payment: number; theme: number };
  /* the store's name when the list is narrowed to one store */
  shopName: string | null;
  shopNumber: number | null;
};

/* The page's tabs, kept in the address (?tab=) so a tab can be linked: everything, the payments staff recorded
   (a plan's transfer confirmed), and the themes merchants bought in the theme store. A
   theme taken before themes were paid for is shown as not charged, and is not in the totals. */
const TABS = ["", "store", "themes"] as const;
type Tab = (typeof TABS)[number];
const KIND_OF: Record<Tab, string> = { "": "", store: "payment", themes: "theme" };

/* A theme's name in the language shown: the theme store's own name for it, else the code theme's (components/themes.ts),
   else its code name */
const themeLabel = (t: (en: string, ar: string) => string, r: Pay) => {
  const name = r.theme_name ?? findTheme(r.theme_id)?.name;
  return (name && t(name.en, name.ar)) || r.theme_id || "";
};

/* Payments stores made to Bastah: the themes merchants bought in the theme store (only those with a price) and the
   payments staff recorded (a transfer confirmed), together, newest first. At the top, how stores pay:
   for each method the payments, the JOD and how many stores used it, over the kind, dates and search chosen; a method's
   card also filters the list to it. A theme paid for is one row, its payment; one that was not charged counts as no money. */
/* the method, dates and search, kept in the address so Back from a store brings the list back as it was (the tab and
   the store are in it already: ?tab=, ?shop=) */
const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const LIST = { method: shaped(/^[a-z_-]{1,30}$/), from: shaped(DAY), to: shaped(DAY), q: typedText(100) };

export default function PaymentsPage() {
  const t = useT();
  const f = useFmt();
  const [tabParam, setTab] = useUrlParam("tab");
  const tab: Tab = (TABS as readonly string[]).includes(tabParam) ? (tabParam as Tab) : "";
  const kind = KIND_OF[tab];
  /* one store only, from its page's "See all" (?shop=) */
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const [list, setList] = useListState(LIST);
  const { method, from, to, q } = list;
  const setMethod = (x: string) => setList({ method: x });
  const setFrom = (x: string) => setList({ from: x });
  const setTo = (x: string) => setList({ to: x });
  const setQ = (x: string) => setList({ q: x });
  const params = new URLSearchParams({ ...(kind ? { kind } : {}), ...(shop ? { shop } : {}), ...(method ? { method } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(q.trim() ? { q: q.trim() } : {}) });
  const s = useMore<Data>(`/api/diwan/payments?${params}`, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  /* a payment recorded by someone else raises the sidebar's number: the ledger and its totals show it */
  useNews("payments", s.follow);
  useListScroll(s);
  const pickMethod = (m: string) => setMethod(m);
  /* no payment and no theme at all (kinds counts both, for the same store), not "none match": the tabs, search and
     filters hide until there is one (owner, 16 Dec 2026: nothing to filter, only the empty state) */
  const nothingAtAll = !!s.data && s.data.kinds.payment + s.data.kinds.theme === 0 && !method && !from && !to && !q.trim();
  /* the counts are taken after the search and the dates, so an empty list is "none match" while any filter is set */
  const narrowed = !!(method || from || to || q.trim());
  const whatFor = (r: Pay) =>
    r.kind === "theme"
      ? t(`Theme: ${themeLabel(t, r)}`, `ثيم: ${themeLabel(t, r)}`)
      : r.credits ? creditsWords(t, r.credits) : t("Payment", "دفعة");
  /* a theme taken before themes were paid for: the price it had, and that nothing was charged */
  const notCharged = (r: Pay) => r.kind === "theme" && !r.charged;
  /* the number the merchant reads on his receipt, under the day */
  const payNo = (r: Pay) => !notCharged(r) && <span className="block text-xs text-muted">{t("Payment number", "رقم الدفعة")} <bdi dir="ltr" className="tabular-nums">{paymentNumber(r.id)}</bdi></span>;
  /* the two are numbered apart */
  const keyOf = (r: Pay) => `${r.kind}-${notCharged(r) ? "free-" : ""}${r.id}`;

  /* The file holds the owners' names and emails: the staff member's own password first, as for the store list
     (server/staffConfirm.ts passwordAgain). One file per click: the button waits while the file is made, and a failure
     says so. */
  const [exporting, setExporting] = useState(false);
  /* the payment being corrected (testing D-5): a theme that was not charged has no payment to correct */
  const [editing, setEditing] = useState<string | null>(null);
  const exportBusy = useRef(false);
  const exportCsv = async () => {
    if (exportBusy.current) return;
    exportBusy.current = true;
    try {
      const ask = t("The file holds the owners' names and emails. Type your own password to confirm.", "يحوي الملف أسماء أصحاب المتاجر وبريدهم. اكتب كلمة مرورك للتأكيد.");
      let wrong = "";
      let r: Awaited<ReturnType<typeof send>>;
      let j: any;
      /* a wrong password asks again in the same dialog (with why), instead of closing it */
      for (;;) {
        const myPassword = await askOwnPassword(t, {
          title: t("Export the payments", "تصدير المدفوعات"),
          body: wrong ? `${wrong} ${ask}` : ask,
          confirm: t("Export", "تصدير"),
        });
        if (myPassword === null) return;
        setExporting(true);
        r = await send(`/api/diwan/payments?${params}`, "POST", { myPassword });
        j = r.data;
        setExporting(false);
        if (j?.result === "password" && j?.why === "wrong") {
          wrong = passwordAgainWords(t, j, { exporting: true }) ?? "";
          continue;
        }
        break;
      }
      if (!r.ok || !Array.isArray(j?.rows)) {
        if (r.status !== 401)
          await tell({
            title: t("Not exported", "لم يتم التصدير"),
            body:
              passwordAgainWords(t, j, { exporting: true }) ??
              (r.status === 0
                ? t("Diwan can't be reached right now. Check the connection and try again.", "تعذّر الوصول إلى Diwan الآن. تحقّق من الاتصال وحاول مجددًا.")
                : t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا.")),
          });
        return;
      }
      saveCsv(j.rows as Pay[]);
      const cut = cutNote(t, j.rows.length, j.count);
      if (cut) await tell(cut);
    } finally {
      exportBusy.current = false;
      setExporting(false);
    }
  };
  const saveCsv = (rows: Pay[]) =>
    downloadCsv(`bastah-payments-${storeToday()}.csv`, [
      ["kind", "id", "payment number", "store id", "store number", "store", "owner", "email", "paid on", "amount JOD", "listed price JOD (not charged)", "method", "what for", "theme", "reference", "marked by", "note"],
      ...rows.map((r) => [
        r.kind !== "theme" ? "marked payment" : notCharged(r) ? "theme chosen (not charged)" : "theme purchase",
        r.id,
        notCharged(r) ? "" : paymentNumber(r.id),
        r.shop_id,
        r.store_number ?? "",
        r.shop ?? "",
        r.owner,
        r.email,
        String(r.paid_on).slice(0, 10),
        notCharged(r) ? "0" : r.amount,
        notCharged(r) ? r.amount : "",
        r.method ?? "",
        whatFor(r),
        r.kind === "theme" ? themeLabel(t, r) : "",
        r.reference,
        r.marked_by ?? "",
        r.note,
      ]),
    ]);

  return (
    <>
      <PageHead
        title={t("Payments", "المدفوعات")}
        sub={t("What stores paid Bastah, and how they paid it.", "ما دفعته المتاجر لبسطة، وكيف دفعته.")}
        fresh={s}
        actions={
          <Btn kind="ghost" onClick={exportCsv} disabled={exporting || !s.data?.count} aria-busy={exporting}>
            {exporting ? t("Preparing…", "جارٍ التجهيز…") : t("Export CSV", "تصدير CSV")}
          </Btn>
        }
      />

      {/* the plan and theme transfers waiting for staff to see the money, only while there are some */}
      <PlanTransfers onRecorded={s.reload} />

      {/* the tabs (everything, the payments staff marked, the themes bought) at the start of the row, the search and the
          filters at its end, on one line (FilterBar, as on Diwan's other lists); the method is one of the filters, and the
          "How stores paid" cards below pick it too */}
      <ListTop s={s} none={nothingAtAll} skeleton={<PaymentsBarSkeleton />}>
      <FilterBar
        tabs={
          <div role="tablist" aria-label={t("Kind of payment", "نوع الدفعة")} className="flex flex-wrap gap-2">
            {TABS.map((x) => (
              <button
                key={x || "all"}
                type="button"
                role="tab"
                aria-selected={tab === x}
                onClick={() => setTab(x)}
                className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${tab === x ? "bg-ink text-onink" : "bg-card ring-1 ring-fg/10 hover:bg-soft"}`}
              >
                {x === "" ? t("All", "الكل") : x === "store" ? t("Store payments", "دفعات المتاجر") : t("Theme purchases", "شراء الثيمات")}
              </button>
            ))}
          </div>
        }
        count={(method ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0)}
        onClear={() => setList({ method: "", from: "", to: "" })}
        searchIcon={{ label: t("Search payments", "البحث في المدفوعات"), typed: !!q }}
        search={
          <input
            type="search"
            maxLength={SEARCH_BOX_MAX}
            value={q}
            onChange={(e) => (setQ(e.target.value))}
            placeholder={t("Store or its number, payment number, reference, or the full email or mobile", "المتجر أو رقمه، رقم الدفعة، المرجع، أو البريد أو الهاتف كاملًا")}
            aria-label={t("Search payments", "البحث في المدفوعات")}
            className={field}
          />
        }
      >
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="mb-1 block text-muted">{t("Method", "الطريقة")}</span>
            <MethodSelect value={method} onChange={pickMethod} all={t("Every method", "كل الطرق")} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">{t("Paid from", "مدفوعة من")}</span>
            <input type="date" value={from} onChange={(e) => (setFrom(e.target.value))} className={field} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">{t("Paid until", "حتى")}</span>
            <input type="date" value={to} onChange={(e) => (setTo(e.target.value))} className={field} />
          </label>
        </div>
      </FilterBar>
      </ListTop>

      <ShopOnly id={shop} name={s.data?.shopName} number={s.data?.shopNumber} onClear={() => setShop("")} />

      <Loaded s={s} skeleton={<PaymentsSkeleton />}>
        {(d) => (
          <div className="space-y-6">
            {tab === "themes" && d.count > d.paid && (
              <p role="note" className="rounded-xl bg-amber-500/10 p-3 text-sm ring-1 ring-amber-500/30">
                {t(
                  "Themes marked “Not charged” were taken before themes were paid for, and are shown with the price they had. Nothing was charged, so they are not counted as money received.",
                  "الثيمات المكتوب عندها «دون تحصيل» أُخذت قبل أن يُدفع ثمن الثيمات، وتظهر بالسعر الذي كان لها. لم يُحصَّل أي مبلغ، لذلك لا تُحسب مالًا مستلمًا.",
                )}
              </p>
            )}
              <section aria-labelledby="pay-methods">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="pay-methods" className="text-lg font-extrabold tracking-tight">
                    {t("How stores paid", "كيف دفعت المتاجر")}
                  </h2>
                  <p className="text-sm text-muted">
                    {t("All methods", "كل الطرق")}: <b className="text-fg">{f.jod(d.all.total)}</b> · {f.count(d.all.count, ["payment", "payments"], { one: "دفعة واحدة", two: "دفعتان", few: "دفعات", many: "دفعة" })} ·{" "}
                    {f.count(d.all.stores, ["store", "stores"], { one: "متجر واحد", two: "متجران", few: "متاجر", many: "متجرًا" })}
                  </p>
                </div>
                {/* the cards fill the row whatever the number of methods: two by two on narrow screens, then one row of
                    equal columns (wrapping when they would get too narrow) */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
                  {d.methods.map((m) => {
                    const on = method === m.method;
                    return (
                      <button
                        key={m.method}
                        type="button"
                        aria-pressed={on}
                        title={on ? t("Show every method", "عرض كل الطرق") : t("Show only this method", "عرض هذه الطريقة فقط")}
                        onClick={() => pickMethod(on ? "" : m.method)}
                        className={`${on ? tileOn : tile} ${m.on ? "" : "opacity-50 grayscale"} text-start transition hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                      >
                        <span className="flex min-h-9 items-center justify-between gap-2">
                          <MethodBadge method={m.method} size={26} className="text-sm" />
                          {/* a way to pay that is off in the platform settings: the whole card is greyed */}
                          {!m.on && <Badge>{t("Off", "متوقفة")}</Badge>}
                        </span>
                        <span className="mt-3 block text-2xl font-extrabold tabular-nums tracking-tight">{f.jod(m.total)}</span>
                        <span className="mt-1 block text-xs text-muted">
                          {f.count(m.count, ["payment", "payments"], { one: "دفعة واحدة", two: "دفعتان", few: "دفعات", many: "دفعة" })} · {f.count(m.stores, ["store", "stores"], { one: "متجر واحد", two: "متجران", few: "متاجر", many: "متجرًا" })}
                        </span>
                      </button>
                    );
                  })}
                  {/* Apple Pay can't be paid with yet: greyed, with nothing to press */}
                  <div className={`${tile} opacity-50 grayscale`}>
                    <span className="flex min-h-9 items-center justify-between gap-2">
                      <PaymentMark method="apple" name="Apple Pay" size={26} />
                      <Badge>{t("Soon", "قريبًا")}</Badge>
                    </span>
                    <span className="mt-3 block text-2xl font-extrabold tabular-nums tracking-tight">{f.jod(0)}</span>
                    <span className="mt-1 block text-xs text-muted">{t("Not available yet", "غير متاحة بعد")}</span>
                  </div>
                </div>
              </section>

            <section className="space-y-3">
              {/* how many and how much, on the end side above the table (shown only when there is something to say) */}
              {(tab !== "themes" || d.paid > 0 || d.count > d.paid) && (
                <div className="flex justify-end">
                  <p className="text-sm text-muted">
                    {(tab !== "themes" || d.paid > 0) && (
                      <>
                        {f.count(d.paid, ["payment", "payments"], { one: "دفعة واحدة", two: "دفعتان", few: "دفعات", many: "دفعة" })} · {t("total", "المجموع")} <b className="text-fg">{f.jod(d.total)}</b>
                      </>
                    )}
                    {d.count > d.paid && (
                      <>
                        {tab !== "themes" || d.paid > 0 ? " · " : ""}
                        {f.count(d.count - d.paid, ["theme chosen, not charged", "themes chosen, not charged"], { one: "ثيم واحد مختار، دون تحصيل", two: "ثيمان مختاران، دون تحصيل", few: "ثيمات مختارة، دون تحصيل", many: "ثيمًا مختارًا، دون تحصيل" })}
                      </>
                    )}
                  </p>
                </div>
              )}
              {tab === "themes" ? (
                /* a theme bought: which theme, by which store, for how much, how it was paid and the transfer's number */
                <DataTable
                  head={[
                    t("Bought on", "تاريخ الشراء"), t("Store", "المتجر"), t("Theme", "الثيم"),
                    t("Amount", "المبلغ"), t("Method", "الطريقة"), t("Reference", "المرجع"), "",
                  ]}
                  empty={!d.rows.length && (narrowed || d.kinds.theme ? t("No theme purchases match.", "لا توجد مشتريات ثيمات مطابقة.") : t("No themes bought yet.", "لم تُشترَ أي ثيمات بعد."))}
                >
                  {d.rows.map((r) => (
                    <tr key={keyOf(r)}>
                      <td className={`${td} whitespace-nowrap`}>{f.date(r.paid_on)}{payNo(r)}</td>
                      {/* the store gets the room it needs: a long name or owner ends in "…" (full on hover) instead of wrapping */}
                      <td className={`${td} min-w-[12rem] max-w-[18rem]`}>
                        <ShopAndOwner id={r.shop_id} shop={r.shop} owner={r.owner} number={r.store_number} truncate />
                      </td>
                      <td className={`${td} min-w-[10rem] font-medium`}>{themeLabel(t, r)}</td>
                      <td className={`${td} whitespace-nowrap tabular-nums`}>{notCharged(r) ? <span className="text-muted">{t("Not charged", "دون تحصيل")} ({f.jod(r.amount)})</span> : f.jod(r.amount)}</td>
                      <td className={td}>
                        {notCharged(r) ? <span className="text-muted">-</span> : <MethodBadge method={r.method} />}
                      </td>
                      <td className={`${td} whitespace-nowrap`} dir="ltr">{r.reference || "-"}</td>
                      <td className={`${td} text-end`}>{!notCharged(r) && <Btn kind="ghost" className="h-8 px-3 text-xs" onClick={() => setEditing(r.id)}>{t("Correct", "تصحيح")}</Btn>}</td>
                    </tr>
                  ))}
                </DataTable>
              ) : (
                <DataTable
                  head={[
                    t("Paid on", "تاريخ الدفع"),
                    t("Store", "المتجر"),
                    t("What for", "البيان"),
                    t("Amount", "المبلغ"),
                    t("Method", "الطريقة"),
                    t("Reference", "المرجع"),
                    t("Marked by", "سجّلها"),
                    t("Note", "ملاحظة"),
                    "",
                  ]}
                  empty={!d.rows.length && (narrowed || d.all.count ? t("No payments match.", "لا توجد مدفوعات مطابقة.") : t("No payments yet.", "لا توجد مدفوعات بعد."))}
                >
                  {d.rows.map((r) => (
                    <tr key={keyOf(r)}>
                      <td className={`${td} whitespace-nowrap`}>{f.date(r.paid_on)}{payNo(r)}</td>
                      {/* the store gets the room it needs: a long name or owner ends in "…" (full on hover) instead of wrapping */}
                      <td className={`${td} min-w-[12rem] max-w-[18rem]`}>
                        <ShopAndOwner id={r.shop_id} shop={r.shop} owner={r.owner} number={r.store_number} truncate />
                      </td>
                      <td className={td}>{whatFor(r)}</td>
                      <td className={`${td} whitespace-nowrap tabular-nums`}>
                        {notCharged(r) ? (
                          <span className="text-muted" title={t("The price the theme had. It was taken before themes were paid for.", "السعر الذي كان للثيم. أُخذ قبل أن يُدفع ثمن الثيمات.")}>
                            {t("Not charged", "دون تحصيل")} ({f.jod(r.amount)})
                          </span>
                        ) : (
                          f.jod(r.amount)
                        )}
                      </td>
                      <td className={td}>
                        {notCharged(r) ? <span className="text-muted">-</span> : <MethodBadge method={r.method} />}
                      </td>
                      <td className={`${td} whitespace-nowrap`} dir="ltr">
                        {r.reference || "-"}
                      </td>
                      <td className={`${td} whitespace-nowrap`}>{r.marked_by ?? (r.kind === "theme" ? t("Theme store", "متجر الثيمات") : "-")}</td>
                      <td className={`${td} min-w-[10rem] max-w-[18rem] break-words ltr:text-left rtl:text-right`} dir="auto">{r.note || "-"}</td>
                      <td className={`${td} text-end`}>
                        {!notCharged(r) && (
                          <Btn kind="ghost" className="h-8 px-3 text-xs" onClick={() => setEditing(r.id)}>
                            {t("Correct", "تصحيح")}
                          </Btn>
                        )}
                      </td>
                    </tr>
                  ))}
                </DataTable>
              )}
              <LoadMore s={s} total={d.count} />
              {editing && (
                <EditPaymentDialog
                  id={editing}
                  onClose={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    s.reload();
                  }}
                />
              )}
            </section>
          </div>
        )}
      </Loaded>
    </>
  );
}
