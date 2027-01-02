"use client";

import { useEffect, useId, useRef, useState } from "react";
import { spanText } from "../arCount";
import { CopyButton } from "../CopyButton";
import { latin } from "../digits";
import { STAFF_TEXT } from "../limits";
import { photosText } from "../photoCredits";
import { isPlanId, PLAN_NAMES } from "../plans";
import { usePrefs } from "../Prefs";
import { toast } from "../dash/Toast";
import { BoughtIcon, StatusGlyph, StatusMark } from "../payLook";
import { ReceiptLink } from "../ReceiptLink";
import { visibleLength } from "../safe";
import { receiptWords } from "../TransferReceipt";
import { useNews } from "./badges";
import { Dialog } from "./dialogs";
import { dismissed, type FoundPayment, foundWords, whichPayment } from "./foundPayment";
import { OwnPasswordField, passwordAgainWords } from "./passwordAgain";
import { saveFail, saveFailWords } from "./saveFail";
import { creditsWords, ShopAndOwner, StatusBadge, StoreNo } from "./shopBits";
import { useAskUnsaved, useUnsaved } from "./useUnsaved";
import { REFUSE_REASONS, type WaitingTransfer, type WaitingTransfers } from "./waitingTransfer";
import { chip, area, Btn, Busy, card, LoadProblem, send, SkelBlock, useApi, useFmt, useDiwanMsg, useT } from "./ui";

/* The CliQ transfers merchants say they sent for a plan (components/planPay.ts), a theme (components/themePay.ts) or photo
   credits (components/photoCredits.ts), a plan that has ended first (its store stays open only for this answer, or is
   closed), then the oldest, at the top of Diwan's Payments page and only while some wait. Staff look at the receipt he
   uploaded and for the money in Bastah's bank, then confirm (the payment is recorded and the plan starts, or the theme or the
   credits are his) or refuse with a reason the merchant reads (app/api/diwan/plan-requests, theme-requests and
   photo-credit-requests). The list asks again by itself (useNews); an open answer keeps its own transfer and what was typed in it. */

/* A row of the table from 1280 px up, a card on anything narrower: the two buttons are never cut off or out of view. The
   widths leave the store and the number what the rest does not need. */
const WIDTHS = ["9rem", "", "8.5rem", "", "9.5rem", "13.75rem"];
/* a plan's, a theme's and photo credits' requests are numbered apart */
const kindOf = (r: WaitingTransfer) => ("theme" in r ? "theme" : "credits" in r ? "photo-credit" : "plan");
const keyOf = (r: WaitingTransfer) => `${kindOf(r)}-${r.id}`;
const endedOf = (r: WaitingTransfer) => "ended" in r && r.ended === true;
const cell = "min-w-0 xl:table-cell xl:px-4 xl:py-4 xl:align-top xl:first:ps-5 xl:last:pe-5";
export function PlanTransfers({ onRecorded }: { onRecorded: () => void }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const s = useApi<WaitingTransfers>("/api/diwan/plan-requests");
  const [open, setOpen] = useState<{ row: WaitingTransfer; how: "confirm" | "refuse" } | null>(null);
  useNews("payments", s.follow);
  /* how long each has waited, and whose plan ended at midnight, stay true on a page left open */
  const follow = useRef(s.follow);
  follow.current = s.follow;
  const some = !!s.data && s.data.rows.length + (s.data.themes?.length ?? 0) + (s.data.credits?.length ?? 0) > 0;
  useEffect(() => {
    if (!some) return;
    const every = setInterval(() => document.visibilityState === "visible" && follow.current(), 60_000);
    return () => clearInterval(every);
  }, [some]);
  const rows: WaitingTransfer[] = [...(s.data?.rows ?? []), ...(s.data?.themes ?? []), ...(s.data?.credits ?? [])].sort((a, b) => Number(endedOf(b)) - Number(endedOf(a)) || Date.parse(a.sentAt) - Date.parse(b.sentAt));
  /* a list that did not load is not an empty one; and it is empty while the last one's dialog still says what happened */
  if (!rows.length && !open && !s.error) return null;
  const close = () => setOpen(null);
  const done = () => {
    close();
    s.reload();
    onRecorded();
  };
  const heads = [t("Sent", "أُرسل"), t("Store", "المتجر"), t("What for and amount", "البيان والمبلغ"), t("Transfer number", "رقم التحويل"), t("Plan now", "الباقة الآن"), ""];
  return (
    <section aria-labelledby="plan-transfers" className="mb-6 space-y-3">
      <div>
        <h2 id="plan-transfers" className="text-lg font-extrabold tracking-tight">{t("Transfers to confirm", "تحويلات بانتظار التأكيد")}</h2>
        <p className="text-sm text-muted">{t("Merchants say they sent this money by CliQ. A receipt isn't proof: check the bank before you confirm.", "يقول التجار إنهم حوّلوا هذه المبالغ عبر كليك. الإيصال وحده لا يكفي: تحقق من البنك قبل التأكيد.")}</p>
      </div>
      {/* asked again: the click shows it did something */}
      {s.error && (s.loading ? <Busy><SkelBlock /></Busy> : <LoadProblem error={s.error} reload={s.reload} />)}
      {rows.length > 0 && (
        <div className={`${card} p-0`}>
          <table className="block w-full text-sm xl:table xl:table-fixed">
            <colgroup>{WIDTHS.map((w, i) => <col key={i} style={w ? { width: w } : undefined} />)}</colgroup>
            <thead className="hidden xl:table-header-group">
              <tr className="border-b border-dk-line text-[12px] text-dk-muted">
                {heads.map((h, i) => <th key={i} className="px-4 py-3.5 text-start font-medium first:ps-5 last:pe-5">{h}</th>)}
              </tr>
            </thead>
            <tbody className="block divide-y divide-dk-line xl:table-row-group">
              {rows.map((r, i) => (
                <tr key={keyOf(r)} className="pl-rise grid grid-cols-2 gap-x-4 gap-y-3 p-4 transition-colors hover:bg-dk-soft xl:table-row xl:p-0" style={{ "--i": Math.min(i, 8) } as React.CSSProperties}>
                  <td className={`${cell} order-2`}><Label>{heads[0]}</Label>{f.dateTime(r.sentAt)}<span className={`mt-0.5 flex items-center gap-1 text-xs font-semibold ${endedOf(r) ? "text-dk-bad" : "text-dk-warn"}`}><StatusGlyph is="waiting" size={13} />{waitedText(t, r.sentAt)}</span></td>
                  <td className={`${cell} order-1 col-span-2`}>
                    <ShopAndOwner id={r.shopId} shop={r.shop} owner={r.owner} number={r.storeNumber} truncate />
                    {r.suspended && <span className="mt-1 block"><StatusBadge status="suspended" /></span>}
                  </td>
                  <td className={`${cell} order-4 font-medium`}>
                    <Label>{heads[2]}</Label>
                    <span className="flex items-start gap-2">
                      <BoughtIcon of={"theme" in r ? "theme" : "credits" in r ? "credits" : "plan"} />
                      <span className="min-w-0">
                        {whatOf(t, r)}
                        <span className="block tabular-nums">{f.jod(r.amount)}</span>
                      </span>
                    </span>
                  </td>
                  <td className={`${cell} order-5`}><Label>{heads[3]}</Label><Reference value={r.reference} />{r.receipt && <ReceiptLink lang={lang} receipt={r.receipt} href={receiptUrl(r.receipt)} className="mt-1 text-xs" />}</td>
                  <td className={`${cell} order-3`}>
                    <Label>{heads[4]}</Label>
                    {r.current.plan ? PLAN_NAMES[r.current.plan][lang] : t("None", "بدون")}
                    {r.current.paidUntil && <span className={`block text-xs ${endedOf(r) ? "font-semibold text-dk-bad" : "text-muted"}`}>{endedOf(r) ? t("Ended", "انتهت") : t("Paid until", "مدفوعة حتى")} {f.date(r.current.paidUntil)}</span>}
                  </td>
                  <td className={`${cell} order-6 col-span-2 xl:text-end`}>
                    <span className="flex gap-2 xl:inline-flex">
                      <Btn kind="good" className="h-8 !gap-1 !px-3 text-xs" onClick={() => setOpen({ row: r, how: "confirm" })}><StatusGlyph is="received" />{t("Confirm", "تأكيد")}</Btn>
                      <Btn kind="danger" className="h-8 !gap-1 !px-3 text-xs" onClick={() => setOpen({ row: r, how: "refuse" })}><StatusGlyph is="refused" />{t("Refuse", "رفض")}</Btn>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <AnswerDialog key={`${keyOf(open.row)}-${open.how}`} row={open.row} how={open.how} onClose={close} onDone={done} />}
    </section>
  );
}

/* how long the merchant has waited for the answer */
function waitedText(t: ReturnType<typeof useT>, sentAt: string): string {
  const m = Math.max(1, Math.floor((Date.now() - Date.parse(sentAt)) / 60_000));
  const [n, unit] = m < 60 ? ([m, "minute"] as const) : m < 24 * 60 ? ([Math.floor(m / 60), "hour"] as const) : ([Math.floor(m / 1440), "day"] as const);
  return t(`Waiting ${spanText(n, unit, "en")}`, `ينتظر منذ ${spanText(n, unit, "ar")}`);
}

/* what the money is for: the plan's name, the theme's and that it is a theme, or how many photos */
const whatOf = (t: ReturnType<typeof useT>, r: WaitingTransfer): string =>
  "theme" in r ? t(`Theme: ${r.themeName.en}`, `ثيم: ${r.themeName.ar}`) : "credits" in r ? creditsWords(t, r.credits) : t(PLAN_NAMES[r.plan].en, PLAN_NAMES[r.plan].ar);

/* what a card's value is; the table's head says it on a wide screen */
const Label = ({ children }: { children: React.ReactNode }) => <span className="mb-0.5 block text-xs font-normal text-muted xl:hidden">{children}</span>;

/* the number the merchant typed, whole, with its copy button (to look for it in the bank). Its digits as the bank writes
   them: groups of Arabic digits change places when they are read from the left. */
function Reference({ value: typed }: { value: string }) {
  const t = useT();
  const value = latin(typed);
  return (
    <span className="flex items-center gap-1">
      <bdi dir="auto" className="min-w-0 break-all">{value}</bdi>
      <CopyButton size="icon" value={value} label={t("Copy the transfer number", "نسخ رقم التحويل")} className="-my-2" />
    </span>
  );
}

/* for staff only (app/api/diwan/receipts) */
const receiptUrl = (r: { id: string }) => `/api/diwan/receipts/${r.id}`;

function AnswerDialog({ row, how, onClose, onDone }: { row: WaitingTransfer; how: "confirm" | "refuse"; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [myPassword, setMyPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useDiwanMsg();
  /* the last paid day the staff member sees: what confirming sends, and is held to */
  const theme = "theme" in row ? row : null;
  const pack = "credits" in row ? row : null;
  const forPlan = "plan" in row ? row : null;
  const [until, setUntil] = useState(forPlan?.gives.until ?? "");
  const [moved, setMoved] = useState(false);
  /* the payments that may be this same money (the server's "same-payment"): he says whether it is, or records another */
  const [found, setFound] = useState<FoundPayment[]>([]);
  /* every payment he was shown here: confirming says this money is none of them, and only of them */
  const [others, setOthers] = useState<string[]>([]);
  /* answered, or replaced by another request, meanwhile: nothing left to do here */
  const [gone, setGone] = useState(false);
  const confirm = how === "confirm";
  useUnsaved(gone ? null : reason.trim(), 0, busy, "plan-transfer");
  const ask = useAskUnsaved("plan-transfer");
  const leave = () => (gone ? onDone() : ask(onClose));
  const ready = !gone && !busy && !!myPassword && (confirm || visibleLength(reason) >= STAFF_TEXT.reasonMin);

  /* this store's own payment: it can be the same money. One that gave no plan gives it now, or he would have paid for a
     plan that never started. One that bought a theme or photo credits is spent, and only one that gave nothing yet can buy
     this theme or these credits. */
  const owns = found.filter((p) => !p.other && !p.spent && (forPlan || p.months === 0));
  const own = owns[0];
  const gives = own?.months === 0;
  /* the plan ended and only this transfer keeps the store open: a payment that already gave its month is not this one's
     (the server's "spent") */
  const [held, setHeld] = useState(forPlan?.held === true);
  const closes = held && forPlan?.live === true;
  const spent = held && !!own && !gives;
  const mayBe = spent ? undefined : own;

  /* `same`: the payment found is this transfer, so no other is recorded */
  const answerIt = async (same = false) => {
    if (!ready) return;
    setBusy(true);
    setError("");
    const r = await send(`/api/diwan/${kindOf(row)}-requests/${row.id}`, "POST", confirm ? (same && own ? { confirm: true, same: true, payment: own.id, ...(gives && forPlan ? { until } : {}), myPassword } : { confirm: true, ...(forPlan ? { until } : {}), myPassword, ...(others.length ? { others } : {}) }) : { refuse: true, reason, ...(forPlan ? { held } : {}), myPassword });
    setBusy(false);
    if (r.ok) {
      toast({ key: "transfer", icon: <StatusMark is={confirm ? "received" : "refused"} size={28} />, title: confirm ? t("Transfer confirmed", "أُكّد التحويل") : t("Transfer refused", "رُفض التحويل"), sub: `${whatOf(t, row)}${t(", ", "، ")}${f.jod(row.amount)}` });
      return onDone();
    }
    const d = r.data;
    if (r.status === 409 && d?.result === "changed" && typeof d.until === "string") {
      setUntil(d.until);
      setMoved(true);
      return setError((t, f) => t(`The date changed: the plan would now be paid until ${f.date(d.until)}. Confirm again if that is right.`, `تغيّر التاريخ: ستكون الباقة مدفوعة حتى ${f.date(d.until)}. أكّد مرة أخرى إذا كان ذلك صحيحًا.`));
    }
    if (d?.result === "same-payment" && d.payments?.length) {
      setOthers(dismissed({ about: "", ids: others }, "", d.payments).ids);
      return setFound(d.payments);
    }
    if (d?.result === "closes") {
      setHeld(true);
      return setError((t) => t("The store's plan ended meanwhile, so refusing now closes the store. Refuse again if that is right.", "انتهت باقة المتجر في هذه الأثناء، فرفض التحويل الآن يُغلق المتجر. ارفض مرة أخرى إذا كان ذلك صحيحًا."));
    }
    if (d?.result === "spent") {
      setHeld(true);
      return setError((t) => t("Not closed: that payment already paid for an earlier month.", "لم يُغلق الطلب: سبق أن دُفع بتلك الدفعة عن شهر سابق."));
    }
    if (d?.result === "no-payment") {
      /* he said it is one of them, not that it is none: asked about them all again */
      setFound([]);
      setOthers([]);
      return setError((t) => t("That payment changed meanwhile. Press Confirm to check again.", "تغيّرت تلك الدفعة في هذه الأثناء. اضغط «تأكيد» للتحقق مجددًا."));
    }
    if (d?.result === "owned") return setError((t) => t("This store bought this theme with another payment already. Refuse this transfer with the reason, and return the money if it arrived.", "سبق أن اشترى هذا المتجر الثيم بدفعة أخرى. ارفض هذا التحويل مع كتابة السبب، وأعد المبلغ إن كان قد وصل."));
    if (d?.result === "decided" || r.status === 404) {
      setGone(true);
      return setError(
        (t) => d?.status === "received" ? t("Already confirmed: the payment is recorded.", "أُكّد هذا التحويل من قبل، والدفعة مسجّلة.")
        : d?.status === "refused" ? t("Already refused.", "رُفض هذا التحويل من قبل.")
        : t("This request changed: the merchant sent another one in its place. Close this to see it in the list.", "تغيّر هذا الطلب: أرسل التاجر طلبًا آخر مكانه. أغلق هذه النافذة لتراه في القائمة."),
      );
    }
    setError((t) => passwordAgainWords(t, d) ?? saveFailWords(t, saveFail(r)));
  };

  const plan = forPlan ? PLAN_NAMES[forPlan.plan][lang] : "";
  const ownPlan = own && forPlan && isPlanId(own.plan) && own.plan !== forPlan.plan ? PLAN_NAMES[own.plan][lang] : null;
  /* he presses the button himself: Enter answers nothing */
  const facts: [string, React.ReactNode][] = [
    [t("Store", "المتجر"), <span key="s"><bdi dir="auto">{row.shop || row.owner}</bdi> <StoreNo n={row.storeNumber} className="block text-xs font-normal text-muted" />{row.suspended && <span className="mt-1 block"><StatusBadge status="suspended" /></span>}</span>],
    [t("Amount", "المبلغ"), f.jod(row.amount)],
    [t("Transfer number", "رقم التحويل"), <Reference key="r" value={row.reference} />],
    [receiptWords[lang].title, row.receipt ? <ReceiptLink key="f" lang={lang} receipt={row.receipt} href={receiptUrl(row.receipt)} /> : t("None", "بدون")],
    theme ? [t("Theme", "الثيم"), t(theme.themeName.en, theme.themeName.ar)] : pack ? [t("Photo credits", "رصيد الصور"), t(photosText(pack.credits, "en"), photosText(pack.credits, "ar"))] : [t("Plan", "الباقة"), plan],
    ...(confirm && forPlan ? [[t("Paid until", "مدفوعة حتى"), f.date(until)] as [string, React.ReactNode]] : []),
  ];
  return (
    <Dialog
      title={confirm ? t("Confirm this transfer", "تأكيد هذا التحويل") : t("Refuse this transfer", "رفض هذا التحويل")}
      body={
        confirm
          ? theme
            ? t("Check the bank first: this exact amount arrived, with this transfer number. Confirming records the payment and gives the store the theme.", "تحقق من البنك أولًا: وصل هذا المبلغ بالضبط، وبرقم التحويل هذا. التأكيد يسجّل الدفعة ويمنح المتجر الثيم.")
            : pack
              ? t("Check the bank first: this exact amount arrived, with this transfer number. Confirming records the payment and adds the credits to the store.", "تحقق من البنك أولًا: وصل هذا المبلغ بالضبط، وبرقم التحويل هذا. التأكيد يسجّل الدفعة ويضيف الرصيد إلى المتجر.")
            : t("Check the bank first: this exact amount arrived, with this transfer number. Confirming records the payment and gives the store the plan.", "تحقق من البنك أولًا: وصل هذا المبلغ بالضبط، وبرقم التحويل هذا. التأكيد يسجّل الدفعة ويمنح المتجر الباقة.")
          : theme
            ? t("The store doesn't get the theme. The merchant is told in Bastah and by email, and can send the request again.", "لا يحصل المتجر على الثيم. يُبلَّغ التاجر في بسطة وبالبريد، ويستطيع إرسال الطلب مجددًا.")
            : pack
              ? t("No credits are added. The merchant is told in Bastah and by email, and can send the request again.", "لا يُضاف أي رصيد. يُبلَّغ التاجر في بسطة وبالبريد، ويستطيع إرسال الطلب مجددًا.")
            : `${closes ? t("This store is open only while this transfer waits. Refusing it closes the store to customers now.", "هذا المتجر مفتوح فقط لأن هذا التحويل بانتظار الرد. رفضه يُغلق المتجر أمام العملاء الآن.") : forPlan?.gives.kind === "renew" ? t("The plan isn't renewed.", "لا تُجدَّد الباقة.") : t("The plan doesn't start.", "لا تبدأ الباقة.")} ${t("The merchant is told in Bastah and by email, and can send the request again.", "يُبلَّغ التاجر في بسطة وبالبريد، ويستطيع إرسال الطلب مجددًا.")}`
      }
      tone={confirm ? "normal" : "danger"}
      onClose={leave}
      /* once a payment is found he chooses with a button, never with Enter: recorded, the money may be counted twice; closed
         as that payment, a merchant who paid twice stays without what he paid for */
      onSubmit={() => void (found.length || answerIt())}
      busy={busy}
      footer={
        gone ? (
          <Btn type="button" onClick={onDone}>{t("Close", "إغلاق")}</Btn>
        ) : (
          <>
            <Btn type="button" kind="ghost" onClick={leave} disabled={busy}>{t("Cancel", "إلغاء")}</Btn>
            {mayBe && <Btn type="button" kind="ghost" onClick={() => answerIt()} disabled={!ready}>{t("Another payment, confirm", "دفعة أخرى، تأكيد")}</Btn>}
            <Btn type={found.length ? "button" : "submit"} onClick={found.length ? () => answerIt(!!mayBe) : undefined} kind={confirm ? "good" : "danger"} disabled={!ready}>
              {busy ? t("Saving…", "جارٍ الحفظ…") : mayBe ? (theme ? t("It is this payment, give the theme", "هي الدفعة نفسها، امنح الثيم") : pack ? t("It is this payment, add the credits", "هي الدفعة نفسها، أضف الرصيد") : gives ? t("It is this payment, give the plan", "هي الدفعة نفسها، فعّل الباقة") : t("It is this payment, close the request", "هي الدفعة نفسها، أغلق الطلب")) : found.length ? t("Another transfer, confirm", "تحويل آخر، تأكيد") : confirm ? t("Confirm", "تأكيد") : t("Refuse", "رفض")}
            </Btn>
          </>
        )
      }
    >
      <div className="space-y-4">
        <dl className="divide-y divide-dk-line rounded-xl bg-soft px-3 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-2">
              <dt className="shrink-0 text-muted">{k}</dt>
              <dd className="min-w-0 text-end font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {row.receipt?.picture && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={receiptUrl(row.receipt)} alt={t("The merchant's transfer receipt", "إيصال تحويل التاجر")} className="max-h-80 w-full rounded-xl bg-soft object-contain" />
        )}
        {confirm && !moved && forPlan?.gives.starts && (
          <p className="text-xs text-muted">
            {t("The store's plan now runs to its last paid day. This one starts by itself on ", "تستمر باقة المتجر الحالية حتى آخر يوم مدفوع، ثم تبدأ هذه الباقة وحدها في ")}
            {f.date(forPlan.gives.starts)}.
          </p>
        )}
        {!confirm && (
          <div>
            <label htmlFor={reasonId} className="mb-1.5 block text-sm font-medium">{t("Reason, shown to the merchant as you write it *", "السبب، ويظهر للتاجر كما تكتبه *")}</label>
            {/* the ready ones: written in the merchant's own language, shown here in the staff member's */}
            <div role="group" aria-label={t("Ready reasons", "أسباب جاهزة")} className="mb-2 flex flex-wrap gap-1.5">
              {REFUSE_REASONS.map((r) => (
                <button key={r.en} type="button" aria-pressed={reason === r[row.lang]} onClick={() => setReason(r[row.lang])} className={`${chip(reason === r[row.lang])} max-w-full !whitespace-normal text-start`}>
                  {t(r.en, r.ar)}
                </button>
              ))}
            </div>
            <textarea id={reasonId} data-autofocus rows={2} dir="auto" maxLength={STAFF_TEXT.reason} value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
          </div>
        )}
        {found.length > 0 && !gone && (
          <div role="alert" className="space-y-1 rounded-xl bg-amber-500/10 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-500/30">
            {found.map((p) => <p key={p.id} className="font-semibold">{foundWords(t, f, p)}</p>)}
            {mayBe && owns.length > 1 && <p>{t(`“It is this payment” is about this one only: ${whichPayment(t, f, own)}.`, `«هي الدفعة نفسها» تعني هذه الدفعة وحدها: ${whichPayment(t, f, own)}.`)}</p>}
            <p>
              {!own
                ? t("Check the bank again. Confirm only if this is really another transfer.", "راجع البنك مرة أخرى. أكّد فقط إذا كان هذا تحويلًا مختلفًا فعلًا.")
                : theme
                  ? t("This store's payment gave nothing yet. If it is the same money, nothing is recorded again, and the store gets the theme now. If the store paid twice, confirm this one too.", "دفعة هذا المتجر لم تُعطِه شيئًا بعد. إذا كان المبلغ نفسه، فلا تُسجّل دفعة ثانية، ويحصل المتجر على الثيم الآن. وإذا دفع المتجر مرتين، فأكّد هذه أيضًا.")
                : pack
                  ? t("This store's payment gave nothing yet. If it is the same money, nothing is recorded again, and the credits are added now. If the store paid twice, confirm this one too.", "دفعة هذا المتجر لم تُعطِه شيئًا بعد. إذا كان المبلغ نفسه، فلا تُسجّل دفعة ثانية، ويُضاف الرصيد الآن. وإذا دفع المتجر مرتين، فأكّد هذه أيضًا.")
                : spent
                  ? `${t("That payment already paid for an earlier month.", "سبق أن دُفع بتلك الدفعة عن شهر سابق.")} ${closes ? t("If this is the same money, cancel and refuse the request with that reason: the store then closes.", "إذا كان المبلغ نفسه، فألغِ وارفض الطلب بهذا السبب، وعندها يُغلق المتجر.") : t("If this is the same money, cancel and refuse the request with that reason.", "إذا كان المبلغ نفسه، فألغِ وارفض الطلب بهذا السبب.")} ${t("If the store paid again, confirm this one.", "وإذا دفع المتجر مرة أخرى، فأكّد هذه.")}`
                : gives
                  ? t(`That payment gave no plan. If it is the same money, nothing is recorded again, and ${plan} is given now, paid until ${f.date(until)}. If the store paid twice, confirm this one too.`, `تلك الدفعة لم تفعّل أي باقة. إذا كان المبلغ نفسه، فلا تُسجّل دفعة ثانية، وتُفعّل الآن باقة ${plan}، مدفوعة حتى ${f.date(until)}. وإذا دفع المتجر مرتين، فأكّد هذه أيضًا.`)
                  : t("If it is the same money, close the request: nothing is recorded again and the plan stays as it is now. If the store paid twice, confirm this one too.", "إذا كان المبلغ نفسه، فأغلق الطلب: لا تُسجّل دفعة ثانية وتبقى الباقة كما هي الآن. وإذا دفع المتجر مرتين، فأكّد هذه أيضًا.")}
              {ownPlan && ` ${t(`That payment was for ${ownPlan}, not ${plan}.`, `كانت تلك الدفعة عن باقة ${ownPlan}، لا ${plan}.`)}`}
            </p>
          </div>
        )}
        {!gone && <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />}
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      </div>
    </Dialog>
  );
}
