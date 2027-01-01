"use client";

import { ActivityBarSkeleton } from "@/components/diwan/skeletons";
import { useEffect, useState } from "react";
import type { ActivityRow } from "@/server/activityDetail";
import { ActivityText } from "@/components/diwan/ActivityLine";
import { actionWords } from "@/components/diwan/activityWords";
import { STAFF_GROUPS } from "@/components/diwan/logGroups";
import { LOG_FIELDS, logLabel, LogPage, useLog } from "@/components/diwan/LogPage";
import { ShopLink } from "@/components/diwan/shopBits";
import { field, useFmt, useT } from "@/components/diwan/ui";
import { shaped } from "@/components/diwan/useListState";

/* The activity log: Diwan's own staff, when they signed in and what they changed, newest first. What they only opened is
   not kept, and a line says what happened in plain words, nothing deeper. It can only be added to (the database refuses
   changes and deletions), so this page only reads it; "Load more" adds the older lines below. */

type Data = { rows: ActivityRow[]; next: string | null; staff: { id: string; name: string; active: boolean }[]; actions: string[]; shopName: string | null };
const LIST = { staff: shaped(/^[0-9]{1,12}$/), ...LOG_FIELDS };

export default function ActivityPage() {
  const t = useT();
  const f = useFmt();
  const log = useLog<Data, "staff">("/api/diwan/activity", LIST);
  const { s, draft, setDraft } = log;
  /* the choices stay while new lines load */
  const [choices, setChoices] = useState<Pick<Data, "staff" | "actions"> | null>(null);
  useEffect(() => {
    if (s.data) setChoices({ staff: s.data.staff, actions: s.data.actions });
  }, [s.data]);

  return (
    <LogPage
      bar={<ActivityBarSkeleton />}
      title={t("Staff log", "سجل الفريق")}
      searchHint={t("Staff name, reason, or a kind of line", "اسم عضو الفريق أو السبب أو نوع السطر")}
      csv={{
        name: "bastah-staff-log",
        head: [t("When", "الوقت"), t("Team member", "العضو"), t("What", "ماذا"), t("Store", "المتجر"), t("Reason", "السبب")],
        row: (r) => [f.dateTime(r.at), r.staffName ?? "", actionWords(t, r.action), r.shop?.name ?? "", r.reason ?? ""],
      }}
      href="/diwan/activity"
      id="ac"
      log={log}
      buttons="sm:col-span-2"
      groups={STAFF_GROUPS}
      actions={(choices?.actions ?? []).map((a) => ({ value: a, label: actionWords(t, a) }))}
      choices={
        <div>
          <label htmlFor="ac-staff" className={logLabel}>{t("Team member", "العضو")}</label>
          <select id="ac-staff" className={field} value={draft.staff} onChange={(e) => setDraft({ ...draft, staff: e.target.value })}>
            <option value="">{t("Everyone", "الجميع")}</option>
            {choices?.staff.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? "" : ` (${t("no access", "بلا دخول")})`}</option>)}
          </select>
        </div>
      }
      line={(r) => ({
        who: r.staffName ? <bdi>{r.staffName}</bdi> : <span className="font-normal text-muted">{t("Not signed in", "غير مسجّل")}</span>,
        what: <ActivityText row={r} />,
        more:
          r.shop || r.reason ? (
            <>
              {/* the store the line is about (the store itself, or its ticket, report, document or payment) */}
              {r.shop && <ShopLink id={r.shop.id}>{r.shop.name}</ShopLink>}
              {r.shop && r.reason && " · "}
              {r.reason && <span>{t("Reason: ", "السبب: ")}<bdi>{r.reason}</bdi></span>}
            </>
          ) : undefined,
      })}
    />
  );
}
