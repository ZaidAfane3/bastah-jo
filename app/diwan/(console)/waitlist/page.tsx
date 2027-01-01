"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { askConfirm, tell } from "@/components/diwan/dialogs";
import { SigninsSkeleton } from "@/components/diwan/skeletons";
import { Accent, Badge, Btn, DataTable, downloadCsv, Empty, field, chip, Loaded, PageHead, refusedWords, send, td, useApi, useFmt, useT } from "@/components/diwan/ui";
import { SEARCH_BOX_MAX } from "@/components/limits";

/* Diwan > Waitlist (owner, 1 Jan 2027: "so we can see who is interested and we can tell them when we're live"): who joined
   from the sign-up page while Waitlist mode is on (server/waitlist.ts, GET /api/diwan/waitlist). Search, export as CSV
   (to email them at the launch), mark who was told, and remove someone who asks. */

type Row = { id: string; name: string; email: string; phone: string; sells: string; lang: "ar" | "en"; joinedAt: string; updatedAt: string; toldAt: string | null };
type Data = { on: boolean; rows: Row[]; total: number; told: number };
const TOLD = ["", "no", "yes"] as const;

export default function WaitlistPage() {
  const t = useT();
  const f = useFmt();
  const [q, setQ] = useState("");
  const [told, setTold] = useState<(typeof TOLD)[number]>("");
  const url = useMemo(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (told) p.set("told", told);
    return `/api/diwan/waitlist?${p}`;
  }, [q, told]);
  const s = useApi<Data>(url);
  const [busy, setBusy] = useState("");

  async function mark(r: Row) {
    setBusy(r.id);
    const a = await send("/api/diwan/waitlist", "POST", { id: r.id, told: !r.toldAt });
    setBusy("");
    if (!a.ok) await tell({ title: t("It wasn't saved", "لم يُحفظ"), body: refusedWords(t, a) ?? t("Try again in a moment.", "حاول مجددًا بعد قليل.") });
    s.reload();
  }
  async function remove(r: Row) {
    const sure = await askConfirm({
      title: t(`Remove ${r.name} from the waitlist?`, `حذف ${r.name} من قائمة الانتظار؟`),
      body: t("Their name, email, mobile and what they sell are deleted for good. Do this when they ask to be removed.", "يُحذف الاسم والبريد والجوال وما يبيعه نهائيًا. افعل ذلك عندما يطلب الشخص حذفه."),
      confirm: t("Remove", "حذف"),
      danger: true,
    });
    if (!sure) return;
    setBusy(r.id);
    const a = await send("/api/diwan/waitlist", "DELETE", { id: r.id });
    setBusy("");
    if (!a.ok && a.data?.result !== "gone") await tell({ title: t("It wasn't removed", "لم يُحذف"), body: refusedWords(t, a) ?? t("Try again in a moment.", "حاول مجددًا بعد قليل.") });
    s.reload();
  }
  const exportCsv = (rows: Row[]) =>
    downloadCsv(`bastah-waitlist-${new Date().toISOString().slice(0, 10)}.csv`, [
      [t("Name", "الاسم"), t("Email", "البريد الإلكتروني"), t("Mobile", "الجوال"), t("Sells", "يبيع"), t("Language", "اللغة"), t("Joined", "انضم"), t("Told", "أُخبر")],
      ...rows.map((r) => [r.name, r.email, r.phone, r.sells, r.lang === "en" ? "English" : "العربية", f.dateTime(r.joinedAt), r.toldAt ? f.dateTime(r.toldAt) : ""]),
    ]);

  return (
    <div>
      <PageHead
        title={t("Waitlist", "قائمة الانتظار")}
        headline={
          <>
            {t("Waiting for ", "بانتظار ")}
            <Accent>{t("the launch", "الافتتاح")}</Accent>
          </>
        }
        sub={t("Who asked to be told when Bastah opens.", "من طلب أن نخبره عند افتتاح بسطة.")}
        actions={
          s.data && s.data.rows.length > 0 ? (
            <Btn kind="ghost" onClick={() => s.data && exportCsv(s.data.rows)}>
              {t("Export CSV", "تصدير CSV")}
            </Btn>
          ) : undefined
        }
      />
      <Loaded s={s} skeleton={<SigninsSkeleton />}>
        {(d) => (
          <>
            <p className="mb-4 text-sm text-muted">
              {d.on ? (
                <>
                  <Badge tone="green">{t("Waitlist mode is on", "وضع قائمة الانتظار مفعّل")}</Badge>{" "}
                  {t("New accounts can't be opened; the sign-up page adds people here.", "لا يمكن فتح حسابات جديدة، وصفحة التسجيل تضيف الناس هنا.")}
                </>
              ) : (
                <>
                  <Badge tone="grey">{t("Waitlist mode is off", "وضع قائمة الانتظار متوقف")}</Badge>{" "}
                  {t("Anyone can open an account; nobody new joins this list.", "يستطيع أي شخص فتح حساب، ولا ينضم أحد جديد إلى هذه القائمة.")}
                </>
              )}{" "}
              <Link href="/diwan/settings#waitlist" className="font-semibold text-primary hover:underline">
                {t("Change it in Platform settings", "غيّره من إعدادات المنصة")}
              </Link>
            </p>
            <p className="mb-4 text-sm">
              {t(`${f.num(d.total)} people in all, ${f.num(d.told)} told.`, `${f.num(d.total)} شخصًا في المجموع، أُخبر منهم ${f.num(d.told)}.`)}
            </p>
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <div role="group" aria-label={t("Told or not", "أُخبر أم لا")} className="flex flex-wrap gap-2">
                {TOLD.map((x) => (
                  <button key={x || "all"} type="button" aria-pressed={told === x} onClick={() => setTold(x)} className={chip(told === x)}>
                    {x === "yes" ? t("Told", "أُخبروا") : x === "no" ? t("Not told yet", "لم يُخبروا بعد") : t("All", "الكل")}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={q}
                maxLength={SEARCH_BOX_MAX}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("Name, email, mobile or what they sell", "الاسم أو البريد أو الجوال أو ما يبيعه")}
                aria-label={t("Search the waitlist", "البحث في قائمة الانتظار")}
                className={`${field} max-w-xs`}
              />
            </div>
            {d.total === 0 ? (
              <Empty title={t("Nobody has joined yet.", "لم ينضم أحد بعد.")} sub={t("People who join from the sign-up page show here.", "يظهر هنا من ينضم من صفحة التسجيل.")} />
            ) : (
              <DataTable
                head={[t("Name", "الاسم"), t("Email and mobile", "البريد والجوال"), t("Sells", "يبيع"), t("Joined", "انضم"), t("Told", "أُخبر"), ""]}
                empty={d.rows.length === 0 && t("Nobody here matches.", "لا أحد هنا يطابق البحث.")}
              >
                {d.rows.map((r) => (
                  <tr key={r.id}>
                    <td className={`${td} max-w-[12rem]`}>
                      <bdi className="block truncate font-semibold">{r.name}</bdi>
                      <span className="text-xs text-muted">{r.lang === "en" ? "English" : "العربية"}</span>
                    </td>
                    <td className={td}>
                      <a href={`mailto:${r.email}`} dir="ltr" className="block text-primary hover:underline">
                        {r.email}
                      </a>
                      {r.phone && (
                        <span dir="ltr" className="block text-xs text-muted">
                          {r.phone}
                        </span>
                      )}
                    </td>
                    <td className={`${td} max-w-[16rem]`}>
                      <bdi className="line-clamp-2">{r.sells}</bdi>
                    </td>
                    <td className={`${td} whitespace-nowrap text-muted`}>{f.dateTime(r.joinedAt)}</td>
                    <td className={td}>
                      <label className="inline-flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={!!r.toldAt} disabled={busy === r.id} onChange={() => void mark(r)} className="h-4 w-4 accent-[rgb(var(--brand))]" />
                        {r.toldAt ? f.day(r.toldAt) : t("Not yet", "ليس بعد")}
                      </label>
                    </td>
                    <td className={`${td} text-end`}>
                      <Btn kind="ghost" className="dk-btn--sm" disabled={busy === r.id} onClick={() => void remove(r)} aria-label={t(`Remove ${r.name}`, `حذف ${r.name}`)}>
                        {t("Remove", "حذف")}
                      </Btn>
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </>
        )}
      </Loaded>
    </div>
  );
}
