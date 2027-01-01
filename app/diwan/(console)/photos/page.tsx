"use client";

import { useState } from "react";
import { countNum } from "@/components/arCount";
import { DkIcon } from "@/components/dash/Icon";
import { CreditsChange } from "@/components/diwan/CreditsChange";
import { FilterBar } from "@/components/diwan/Filters";
import { PhotosSkeleton } from "@/components/diwan/skeletons";
import { ShopAndOwner, ShopOnly, useUrlParam } from "@/components/diwan/shopBits";
import { Badge, Btn, card, chip, DataTable, Empty, field, Figures, Loaded, LoadMore, PageHead, td, useApi, useFmt, useMore, useT, type Tone } from "@/components/diwan/ui";
import { oneOf, shaped, useListScroll, useListState } from "@/components/diwan/useListState";
import { PHOTO_FATES, PHOTO_STYLES, photoJod, type PhotoCreditRow, type PhotoFate, type PhotoOverview, type PhotoRow, type PhotoStoreRow } from "@/components/photoAi";
import { CREDIT_KINDS, type CreditKind } from "@/components/photoCredits";
import { PHOTO_STYLE_WORDS } from "@/components/photoWords";
import { Jod } from "@/components/Jod";
import { CREDIT_ICON, creditTone } from "@/components/payLook";
import { usePrefs } from "@/components/Prefs";

/* The photos «حسّن الصورة» / "Improve photo" made (owner, 30 Dec 2026; server/photoAi.ts): the month so far, every photo
   beside the one it was made from with what was sent and what it cost, each store's use, and every photo credit bought, used,
   returned or changed by hand (server/photoCredits.ts). Only a store's credits are changed from here (CreditsChange.tsx),
   by a new line, never by touching an old one. The pictures come
   through Diwan's own route, for signed-in staff: no store's public address is on this page. */

type Data<Row> = { rows: Row[]; next: string | null; shop: { name: string; number: number | null } | null };
const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const TABS = ["photos", "stores", "credits"] as const;
const LIST = { view: oneOf(TABS), style: oneOf(["", ...PHOTO_STYLES]), status: oneOf(["", ...PHOTO_FATES]), kind: oneOf(["", ...CREDIT_KINDS]), from: shaped(DAY), to: shaped(DAY) };
const TONE: Record<PhotoFate, Tone> = { used: "green", unused: "grey", failed: "red", running: "amber" };

export default function PhotosPage() {
  const t = useT();
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  const [list, setList] = useListState(LIST);
  const { style, status, kind, from, to } = list;
  const [changing, setChanging] = useState<CreditsOf | null>(null);
  /* a change by hand: the stores and the history are read again */
  const [round, setRound] = useState(0);
  /* one store: its photos or its credits, never the list of stores */
  const view = shop && list.view === "stores" ? "photos" : list.view;
  const credits = view === "credits";
  const filters = { ...(credits ? { view } : {}), ...(shop ? { shop } : {}), ...(style && !credits ? { style } : {}), ...(status && !credits ? { status } : {}), ...(kind && credits ? { kind } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const s = useMore<Data<PhotoRow | PhotoCreditRow>>(view !== "stores" ? `/api/diwan/photos?${new URLSearchParams(filters)}` : null, (d) => (d.next ? `before=${d.next}` : null));
  useListScroll(s);
  const on = [...(credits ? [kind] : [style, status]), from, to].filter(Boolean).length;
  const fate = useFateWords();
  const kinds = useKindWords();
  const tabs = TABS.map((x) => (
    <button key={x} type="button" aria-pressed={view === x} onClick={() => (x === "stores" && setShop(""), setList({ view: x }))} className={chip(view === x)}>
      {x === "photos" ? t("Photos made", "الصور المُنشأة") : x === "stores" ? t("Stores", "المتاجر") : t("Credit history", "سجل الرصيد")}
    </button>
  ));
  return (
    <>
      <PageHead
        title={t("Photos", "الصور")}
        sub={t("The photos merchants improved with AI: what was made, what it cost and which stores use it.", "الصور التي حسّنها التجار بالذكاء الاصطناعي: ما أُنشئ منها، وكم كلّفت، وأي المتاجر تستخدمها.")}
      />
      <Overview />
      {view === "stores" ? (
        <div className="my-5 flex flex-wrap items-center gap-2">
          {tabs}
          <p className="text-sm text-muted">{t("The stores that used it most this month come first.", "المتاجر الأكثر استخدامًا هذا الشهر أولًا.")}</p>
        </div>
      ) : (
        <FilterBar
          className="my-5"
          count={on}
          onClear={() => setList({ style: "", status: "", kind: "", from: "", to: "" })}
          tabs={tabs}
        >
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {!credits && <select className={field} value={style} onChange={(e) => setList({ style: e.target.value })} aria-label={t("Style", "النمط")}>
              <option value="">{t("Every style", "كل الأنماط")}</option>
              {PHOTO_STYLES.map((x) => <option key={x} value={x}>{t(PHOTO_STYLE_WORDS[x].name.en, PHOTO_STYLE_WORDS[x].name.ar)}</option>)}
            </select>}
            {!credits && <select className={field} value={status} onChange={(e) => setList({ status: e.target.value })} aria-label={t("Status", "الحالة")}>
              <option value="">{t("Every status", "كل الحالات")}</option>
              {PHOTO_FATES.map((x) => <option key={x} value={x}>{fate(x)}</option>)}
            </select>}
            {credits && <select className={field} value={kind} onChange={(e) => setList({ kind: e.target.value })} aria-label={t("Reason", "السبب")}>
              <option value="">{t("Every reason", "كل الأسباب")}</option>
              {CREDIT_KINDS.map((x) => <option key={x} value={x}>{kinds[x]}</option>)}
            </select>}
            <label className="flex items-center gap-2 text-sm"><span className="shrink-0 text-muted">{t("From", "من")}</span><input type="date" className={field} value={from} onChange={(e) => setList({ from: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm"><span className="shrink-0 text-muted">{t("To", "إلى")}</span><input type="date" className={field} value={to} onChange={(e) => setList({ to: e.target.value })} /></label>
          </div>
        </FilterBar>
      )}
      <ShopOnly id={shop} name={s.data?.shop?.name} number={s.data?.shop?.number} onClear={() => setShop("")} />
      {shop && credits && s.data?.shop && (
        <div className="mb-4">
          <Btn type="button" onClick={() => setChanging({ id: shop, name: s.data?.shop?.name ?? "", number: s.data?.shop?.number ?? null })}>{t("Add or remove credits", "إضافة رصيد أو خصمه")}</Btn>
        </div>
      )}
      {view === "stores" ? (
        <Stores key={round} onPick={(id) => setShop(id)} onChange={setChanging} />
      ) : (
        <Loaded s={s} skeleton={<PhotosSkeleton table={credits ? 6 : 0} />}>
          {(d) =>
            credits ? (
              <>
                <CreditTable rows={d.rows as PhotoCreditRow[]} none={on || shop ? t("No credits match.", "لا رصيد مطابق.") : t("No store has had credits yet.", "لم يحصل أي متجر على رصيد بعد.")} />
                <LoadMore s={s} />
              </>
            ) : d.rows.length === 0 ? (
              <Empty icon="image" title={on || shop ? t("No photos match.", "لا توجد صور مطابقة.") : t("No photos made yet.", "لم تُنشأ أي صورة بعد.")} />
            ) : (
              <>
                <ul className="grid gap-4 2xl:grid-cols-2">{(d.rows as PhotoRow[]).map((r) => <PhotoCard key={r.id} r={r} />)}</ul>
                <LoadMore s={s} />
              </>
            )
          }
        </Loaded>
      )}
      {changing && (
        <CreditsChange
          shopId={changing.id}
          name={changing.name}
          number={changing.number}
          onClose={() => setChanging(null)}
          onDone={() => {
            setChanging(null);
            if (view === "stores") setRound((n) => n + 1);
            else s.reload();
          }}
        />
      )}
    </>
  );
}

type CreditsOf = { id: string; name: string; number: number | null };

function useKindWords(): Record<CreditKind, string> {
  const t = useT();
  return { added: t("Bought", "اشتُري"), used: t("Used by a photo", "استُخدم لصورة"), returned: t("Returned: the photo failed", "أُعيد: فشلت الصورة"), adjusted: t("Changed by hand", "تعديل يدوي") };
}

function useFateWords() {
  const t = useT();
  return (x: PhotoFate) => ({ used: t("Used", "استُخدمت"), unused: t("Not used", "لم تُستخدم"), failed: t("Failed", "فشلت"), running: t("Being made", "قيد الإنشاء") })[x];
}

/* what the service charges is in dollars, about a cent a photo */
const usdText = (usd: number) => `$${countNum(usd)}`;

/* the month so far */
function Overview() {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const s = useApi<PhotoOverview>("/api/diwan/photos?view=overview");
  /* on one line, however narrow its column */
  const money = (n: number) => <Jod n={n} lang={lang} className="whitespace-nowrap" curClass="text-[0.45em] font-semibold tracking-normal" />;
  return (
    <Loaded s={s} skeleton={<div aria-hidden className="h-[118px] rounded-[18px] bg-fg/[0.06]" />}>
      {(d) => (
        <>
          {(!d.on || !d.ready) && (
            <p role="note" className="mb-4 rounded-xl bg-dk-warn-tint px-4 py-3 text-sm text-dk-warn">
              {!d.on
                ? t("“Improve photo” is off, so merchants don't see it. Turn it on in Platform settings.", "«حسّن الصورة» متوقفة، فلا يراها التجار. فعّلها من إعدادات المنصة.")
                : t("The AI service's key isn't on the server yet, so merchants don't see “Improve photo”.", "مفتاح خدمة الذكاء الاصطناعي غير موجود على الخادم بعد، فلا يرى التجار «حسّن الصورة».")}
            </p>
          )}
          <Figures
            items={[
              { label: t("Free photos this month", "الصور المجانية هذا الشهر"), value: f.num(d.made), note: t(`of ${f.num(d.total)} for all of Bastah`, `من ${f.num(d.total)} لكل بسطة`), attention: d.made >= d.total },
              { label: t("Paid photos this month", "الصور المدفوعة هذا الشهر"), value: f.num(d.paid), note: t("made with credits", "من رصيد التجار") },
              { label: t("Income from credits", "دخل رصيد الصور"), value: money(d.incomeJod), note: t("payments confirmed this month", "دفعات أُكّدت هذا الشهر") },
              { label: t("Failed", "فشلت"), value: f.num(d.failed), note: t("not counted for the merchant", "لا تُحسب على التاجر") },
              { label: t("AI cost, about", "تكلفة الذكاء الاصطناعي تقريبًا"), value: money(photoJod(d.costUsd)), note: t(`this month (${usdText(d.costUsd)} plus the service's fee)`, `هذا الشهر (${usdText(d.costUsd)} إضافة إلى رسوم الخدمة)`) },
              { label: t("Unused photos are kept", "تُحفظ الصور غير المستخدمة"), value: f.num(d.keepDays), note: t("days, then only the record stays", "يومًا، ثم يبقى السجل فقط") },
            ]}
          />
        </>
      )}
    </Loaded>
  );
}

/* one side of the pair: the picture (opens large), or why it isn't there */
function Side({ r, which }: { r: PhotoRow; which: "original" | "result" }) {
  const t = useT();
  const [gone, setGone] = useState(false);
  const src = `/api/diwan/photos/${r.id}/picture?which=${which}`;
  const name = which === "original" ? t("Original", "الأصلية") : t("Result", "النتيجة");
  const missing =
    which === "original" ? (gone ? t("The store deleted it", "حذفها المتجر") : null)
    : r.fate === "running" ? t("Being made", "قيد الإنشاء")
    : r.fate === "failed" ? t("No photo", "لا صورة")
    : !r.kept || gone ? (r.fate === "used" ? t("The store deleted it", "حذفها المتجر") : t("Its days are over", "انتهت مدة حفظها")) : null;
  return (
    <figure className="min-w-0">
      {missing ? (
        <div className="grid aspect-square place-items-center rounded-xl bg-dk-soft p-3 text-center text-xs text-dk-muted">{missing}</div>
      ) : (
        <a href={src} target="_blank" rel="noopener" className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={t(`Open large: ${name}`, `فتح بحجم كبير: ${name}`)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" loading="lazy" onError={() => setGone(true)} className="aspect-square w-full rounded-xl bg-dk-soft object-contain" />
        </a>
      )}
      <figcaption className="mt-1.5 text-center text-xs text-dk-muted">{name}</figcaption>
    </figure>
  );
}

function PhotoCard({ r }: { r: PhotoRow }) {
  const t = useT();
  const f = useFmt();
  const fate = useFateWords();
  const line = (label: string, value: React.ReactNode) => (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-dk-muted">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{value}</dd>
    </div>
  );
  return (
    <li className={`${card} grid gap-4 sm:grid-cols-[minmax(0,300px)_minmax(0,1fr)]`}>
      <div className="grid grid-cols-2 gap-2">
        <Side r={r} which="original" />
        <Side r={r} which="result" />
      </div>
      <div className="min-w-0 text-[13px]">
        <div className="mb-3 flex items-start justify-between gap-3">
          <ShopAndOwner id={r.shopId} shop={r.shop} owner={r.owner} number={r.storeNumber} className="min-w-0 text-sm" />
          <Badge tone={TONE[r.fate]}>{fate(r.fate)}</Badge>
        </div>
        <dl className="grid gap-1.5">
          {line(t("Product", "المنتج"), r.product ? <bdi dir="auto">{r.product}</bdi> : t("(no name yet)", "(لا اسم بعد)"))}
          {line(t("Style", "النمط"), t(PHOTO_STYLE_WORDS[r.style].name.en, PHOTO_STYLE_WORDS[r.style].name.ar))}
          {line(t("When", "الوقت"), f.dateTime(r.at))}
          {line(t("Counted as", "احتُسبت"), r.fate === "failed" ? t("Not counted", "لم تُحتسب") : r.paid ? t("Paid: 1 credit", "مدفوعة: رصيد واحد") : t("Free", "مجانية"))}
          {line(t("Cost", "التكلفة"), r.costUsd === null ? (r.fate === "failed" || r.fate === "running" ? "-" : t("Not told by the service", "لم تذكرها الخدمة")) : <bdi dir="ltr">{usdText(r.costUsd)}</bdi>)}
          {line(t("Model", "النموذج"), <bdi dir="ltr">{r.model}</bdi>)}
          {r.problem && line(t("Error", "الخطأ"), <bdi dir="ltr" className="text-dk-bad">{r.problem}</bdi>)}
        </dl>
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-semibold text-primary">{t("What was sent to the model", "ما أُرسل إلى النموذج")}</summary>
          <p dir="ltr" className="mt-2 whitespace-pre-wrap rounded-xl bg-dk-soft p-3 text-left text-xs leading-relaxed">{r.prompt}</p>
        </details>
      </div>
    </li>
  );
}

/* each store's use, most this month first */
function Stores({ onPick, onChange }: { onPick: (id: string) => void; onChange: (of: CreditsOf) => void }) {
  const t = useT();
  const f = useFmt();
  const s = useApi<{ rows: PhotoStoreRow[] }>("/api/diwan/photos?view=stores");
  return (
    <Loaded s={s} skeleton={<PhotosSkeleton table={7} />}>
      {(d) => (
        <DataTable
          empty={!d.rows.length && t("No store has used it yet.", "لم يستخدمها أي متجر بعد.")}
          head={[t("Store", "المتجر"), t("Free photos this month", "الصور المجانية هذا الشهر"), t("Credits left", "الرصيد المتبقي"), t("Credits bought", "الرصيد المشترى"), t("Photos since the start", "الصور منذ البداية"), t("Last use", "آخر استخدام"), ""]}
        >
          {d.rows.map((r) => (
            <tr key={r.id}>
              <td className={td}><ShopAndOwner id={r.id} shop={r.shop} owner={r.owner} number={r.storeNumber} /></td>
              <td className={`${td} tabular-nums`}>{t(`${f.num(r.used)} of ${f.num(r.limit)}`, `${f.num(r.used)} من ${f.num(r.limit)}`)}</td>
              <td className={`${td} tabular-nums`}>
                {f.num(r.credits)}
                <button type="button" onClick={() => onChange({ id: r.id, name: r.shop || r.owner, number: r.storeNumber })} className="mt-0.5 block whitespace-nowrap text-sm font-semibold text-primary hover:underline">{t("Add or remove", "إضافة أو خصم")}</button>
              </td>
              <td className={`${td} tabular-nums`}>{f.num(r.bought)}</td>
              <td className={`${td} tabular-nums`}>{f.num(r.all)}</td>
              <td className={td}>{r.last ? f.dateTime(r.last) : "-"}</td>
              <td className={td}><button type="button" onClick={() => onPick(r.id)} className="whitespace-nowrap text-sm font-semibold text-primary hover:underline">{t("See its photos", "عرض صوره")}</button></td>
            </tr>
          ))}
        </DataTable>
      )}
    </Loaded>
  );
}

/* every credit added, used, returned or changed by hand, newest first. Nothing here changes a line: the database refuses it too. */
function CreditTable({ rows, none }: { rows: PhotoCreditRow[]; none: string }) {
  const t = useT();
  const f = useFmt();
  const kind = useKindWords();
  return (
    <DataTable empty={!rows.length && none} head={[t("Store", "المتجر"), t("Credits", "الرصيد"), t("Balance after", "المتبقي بعدها"), t("Reason", "السبب"), t("Who", "بواسطة"), t("When", "الوقت")]}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td className={td}><ShopAndOwner id={r.shopId} shop={r.shop} owner={r.owner} number={r.storeNumber} /></td>
          <td className={`${td} font-semibold tabular-nums ${creditTone(r)}`}><bdi dir="ltr">{r.amount > 0 ? `+${f.num(r.amount)}` : f.num(r.amount)}</bdi></td>
          <td className={`${td} tabular-nums`}>{f.num(r.balance)}</td>
          <td className={td}>
            <span className="flex items-center gap-2"><DkIcon name={CREDIT_ICON[r.kind]} size={18} />{kind[r.kind]}</span>
            {r.paid && <span className="block text-xs text-dk-muted">{f.jod(r.paid.jod)} · <bdi className="break-all">{r.paid.reference}</bdi></span>}
            {r.reason && <bdi dir="auto" className="block max-w-xs break-words text-xs text-dk-muted">{r.reason}</bdi>}
            {r.product && <span className="block text-xs text-dk-muted"><bdi dir="auto">{r.product}</bdi></span>}
          </td>
          <td className={td}>{r.kind === "added" || r.kind === "adjusted" ? r.by : r.kind === "used" ? t("The merchant", "التاجر") : t("Automatic", "تلقائيًا")}</td>
          <td className={td}>{f.dateTime(r.at)}</td>
        </tr>
      ))}
    </DataTable>
  );
}
