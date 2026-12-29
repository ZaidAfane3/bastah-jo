"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PLAN_STATES, type FreeStart, type PlanId, type PlanState, type Renewal } from "@/components/plans";
import { PLAN_STATE_WORDS, timeLeftText } from "@/components/diwan/planBits";
import { ShopAndOwner } from "@/components/diwan/shopBits";
import { PlansBarSkeleton, PlansSkeleton } from "@/components/diwan/skeletons";
import { ListTop, Accent, Badge, chip, DataTable, ListBar, Loaded, LoadMore, PageHead, td, useFmt, useMore, useT, type Tone } from "@/components/diwan/ui";
import { oneOf, useListScroll, useListState } from "@/components/diwan/useListState";
import { SEARCH_BOX_MAX } from "@/components/limits";

/* The stores by plan (owner, 22 Dec 2026): on the free start, in their days to choose a plan, with their orders paused
   after them, on each plan, near their paid-until date, and closed after it (server/freeStart.ts, server/planRenewals.ts, components/plans.ts). A row opens the store's page,
   where its plan is given or changed, a payment recorded and its plan history shown. The plans' prices, limits and
   features are changed in one place only, the platform settings, linked at the top. No counts beside the tabs (owner). */

type Row = { id: string; name: string; owner: string; plan: PlanId | null; state: Exclude<PlanState, "ending">; free: FreeStart | null; renewal: Renewal | null; paidUntil: string | null; overdue: boolean };
type Data = { rows: Row[]; total: number; page: number; pages: number };

const LIST = { state: oneOf(["", ...PLAN_STATES]) };
const TONE: Record<Row["state"], Tone> = { free: "grey", choosing: "amber", paused: "red", basic: "primary", growth: "primary", pro: "primary", closed: "red" };

export default function PlansPage() {
  const t = useT();
  const f = useFmt();
  const [list, setList] = useListState(LIST);
  const [q, setQ] = useState("");
  const url = useMemo(() => {
    const p = new URLSearchParams();
    if (list.state) p.set("state", list.state);
    if (q.trim()) p.set("q", q.trim());
    return `/api/diwan/plans?${p}`;
  }, [list.state, q]);
  const s = useMore<Data>(url, (d, n) => (n < d.pages ? `page=${n + 1}` : null));
  useListScroll(s);

  const [used, setUsed] = useState(false);
  if (!used && (!!s.data?.rows.length || !!list.state || !!q.trim())) setUsed(true);

  return (
    <div>
      <PageHead
        title={t("Plans", "الباقات")}
        headline={
          <>
            {t("Each store's ", "باقة ")}
            <Accent>{t("plan", "كل متجر")}</Accent>
          </>
        }
        sub={t("Open a store to give or change its plan.", "افتح المتجر لتعطيه باقة أو تغيّرها.")}
        actions={
          <Link href="/diwan/settings#plans" className="dk-btn dk-btn--ghost">
            {t("Prices, limits and features", "الأسعار والحدود والمزايا")}
          </Link>
        }
      />
      {/* hidden while there is no store at all, only the empty state then; never once it was used or a store was seen: the
          last answer stays while the next one loads, and the box he types in must stay too */}
      <ListTop s={s} none={!used && s.data?.rows.length === 0} skeleton={<PlansBarSkeleton />}>
      <ListBar
        tabs={["" as const, ...PLAN_STATES].map((x) => (
          <button key={x || "all"} type="button" aria-pressed={list.state === x} onClick={() => setList({ state: x })} className={chip(list.state === x)}>
            {x ? t(PLAN_STATE_WORDS[x].en, PLAN_STATE_WORDS[x].ar) : t("All", "الكل")}
          </button>
        ))}
        filters={
          <input
            type="search"
            maxLength={SEARCH_BOX_MAX}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Store or its number", "المتجر أو رقمه")}
            aria-label={t("Search stores", "البحث في المتاجر")}
            className="w-full rounded-xl border border-control bg-white px-3 py-2 text-sm sm:w-56"
          />
        }
      />
      </ListTop>
      <Loaded s={s} skeleton={<PlansSkeleton />}>
        {(d) => (
          <>
            <DataTable
              head={[t("Store", "المتجر"), t("Plan", "الباقة"), t("Free orders used", "الطلبات المجانية المستخدمة"), t("Time to choose", "المدة لاختيار باقة"), t("Paid until", "مدفوعة حتى")]}
              empty={d.rows.length === 0 && t("No stores here.", "لا توجد متاجر هنا.")}
            >
              {d.rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>
                    <ShopAndOwner id={r.id} shop={r.name} owner={r.owner} truncate className="max-w-[16rem]" />
                  </td>
                  <td className={td}>
                    <Badge tone={TONE[r.state]}>{t(PLAN_STATE_WORDS[r.state].en, PLAN_STATE_WORDS[r.state].ar)}</Badge>
                  </td>
                  <td className={`${td} tabular-nums`}>{r.free ? t(`${f.num(r.free.used)} of ${f.num(r.free.total)}`, `${f.num(r.free.used)} من ${f.num(r.free.total)}`) : ""}</td>
                  <td className={td}>
                    {r.free?.done && (
                      <>
                        {r.free.paused ? t("Ended", "انتهت") : timeLeftText(t, r.free.endsAt)}
                        {r.free.endsAt && <p className="mt-0.5 text-xs text-muted">{f.dateTime(r.free.endsAt)}</p>}
                      </>
                    )}
                  </td>
                  <td className={td}>
                    {r.paidUntil && <span className={r.overdue ? "font-semibold text-dk-bad" : ""}>{f.date(r.paidUntil)}</span>}
                    {r.renewal && (
                      <p className={`mt-0.5 text-xs ${r.renewal.state === "closed" ? "text-dk-bad" : "text-muted"}`}>
                        {r.renewal.state === "ending"
                          ? r.renewal.left === 0
                            ? t("Last day", "آخر يوم")
                            : t("Ends soon", "تنتهي قريبًا")
                          : r.renewal.state === "held"
                            ? t("Open until its transfer is answered", "مفتوح حتى الرد على تحويله")
                            : t("Store closed", "المتجر مغلق")}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
            <LoadMore s={s} total={d.total} />
          </>
        )}
      </Loaded>
    </div>
  );
}
