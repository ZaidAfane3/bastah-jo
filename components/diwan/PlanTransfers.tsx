"use client";

import { useId, useState } from "react";
import { CopyButton } from "../CopyButton";
import { STAFF_TEXT } from "../limits";
import { PLAN_NAMES } from "../plans";
import { usePrefs } from "../Prefs";
import { Dialog } from "./dialogs";
import { OwnPasswordField, passwordAgainWords } from "./passwordAgain";
import { saveFail, saveFailWords } from "./saveFail";
import { ShopAndOwner, StoreNo } from "./shopBits";
import { useUnsaved } from "./useUnsaved";
import type { WaitingTransfer } from "./waitingTransfer";
import { area, Btn, DataTable, send, td, useApi, useFmt, useT } from "./ui";

/* The CliQ transfers merchants say they sent for a plan (components/planPay.ts), oldest first, at the top of Diwan's
   Payments page and only while some wait. Staff look for the money in Bastah's bank, then confirm (the payment is
   recorded and the plan starts) or refuse with a reason the merchant reads (app/api/diwan/plan-requests). */
export function PlanTransfers({ onRecorded }: { onRecorded: () => void }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const s = useApi<{ rows: WaitingTransfer[] }>("/api/diwan/plan-requests");
  const [open, setOpen] = useState<{ row: WaitingTransfer; how: "confirm" | "refuse" } | null>(null);
  const rows = s.data?.rows ?? [];
  /* the list is empty while the last one's dialog still says what happened */
  if (!rows.length && !open) return null;
  const close = () => setOpen(null);
  const done = () => {
    close();
    s.reload();
    onRecorded();
  };
  return (
    <section aria-labelledby="plan-transfers" className="mb-6 space-y-3">
      <div>
        <h2 id="plan-transfers" className="text-lg font-extrabold tracking-tight">{t("Plan transfers to confirm", "تحويلات باقات بانتظار التأكيد")}</h2>
        <p className="text-sm text-muted">{t("Merchants say they sent this money by CliQ. Check the bank before you confirm.", "يقول التجار إنهم حوّلوا هذه المبالغ عبر كليك. تحقق من البنك قبل التأكيد.")}</p>
      </div>
      <DataTable head={[t("Sent", "أُرسل"), t("Store", "المتجر"), t("Plan and amount", "الباقة والمبلغ"), t("Transfer number", "رقم التحويل"), t("Plan now", "الباقة الآن"), ""]}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={`${td} whitespace-nowrap`}>{f.dateTime(r.sentAt)}</td>
            <td className={`${td} min-w-[12rem] max-w-[18rem]`}>
              <ShopAndOwner id={r.shopId} shop={r.shop} owner={r.owner} number={r.storeNumber} truncate />
            </td>
            <td className={`${td} whitespace-nowrap font-medium`}>
              {PLAN_NAMES[r.plan][lang]}
              <span className="block tabular-nums">{f.jod(r.amount)}</span>
            </td>
            <td className={`${td} min-w-[12rem] max-w-[18rem]`}><Reference value={r.reference} /></td>
            <td className={`${td} whitespace-nowrap`}>
              {r.current.plan ? PLAN_NAMES[r.current.plan][lang] : t("None", "بدون")}
              {r.current.paidUntil && <span className="block text-xs text-muted">{t("Paid until", "مدفوعة حتى")} {f.date(r.current.paidUntil)}</span>}
            </td>
            <td className={`${td} whitespace-nowrap text-end`}>
              <span className="inline-flex gap-2">
                <Btn className="h-8 px-3 text-xs" onClick={() => setOpen({ row: r, how: "confirm" })}>{t("Confirm", "تأكيد")}</Btn>
                <Btn kind="ghost" className="h-8 px-3 text-xs" onClick={() => setOpen({ row: r, how: "refuse" })}>{t("Refuse", "رفض")}</Btn>
              </span>
            </td>
          </tr>
        ))}
      </DataTable>
      {open && <AnswerDialog key={`${open.row.id}-${open.how}`} row={open.row} how={open.how} onClose={close} onDone={done} />}
    </section>
  );
}

/* the number the merchant typed, whole, with its copy button (to look for it in the bank) */
function Reference({ value }: { value: string }) {
  const t = useT();
  return (
    <span className="flex items-center gap-1">
      <bdi dir="auto" className="min-w-0 break-all">{value}</bdi>
      <CopyButton size="icon" value={value} label={t("Copy the transfer number", "نسخ رقم التحويل")} className="-my-2" />
    </span>
  );
}

function AnswerDialog({ row, how, onClose, onDone }: { row: WaitingTransfer; how: "confirm" | "refuse"; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [myPassword, setMyPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /* the last paid day the staff member sees: what confirming sends, and is held to */
  const [until, setUntil] = useState(row.gives.until);
  const [moved, setMoved] = useState(false);
  /* he was told a payment with this number is recorded: confirming again records another */
  const [again, setAgain] = useState(false);
  /* answered or taken back meanwhile: nothing left to do here */
  const [gone, setGone] = useState(false);
  const confirm = how === "confirm";
  useUnsaved(reason.trim(), 0, busy, "plan-transfer");
  const ready = !gone && !busy && !!myPassword && (confirm || reason.trim().length >= STAFF_TEXT.reasonMin);

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError("");
    const r = await send(`/api/diwan/plan-requests/${row.id}`, "POST", confirm ? { confirm: true, until, myPassword, ...(again ? { again: true } : {}) } : { refuse: true, reason, myPassword });
    setBusy(false);
    if (r.ok) return onDone();
    const d = r.data;
    if (r.status === 409 && d?.result === "changed" && typeof d.until === "string") {
      setUntil(d.until);
      setMoved(true);
      return setError(t(`The date changed: the plan would now be paid until ${f.date(d.until)}. Press Confirm again if that is right.`, `تغيّر التاريخ: ستكون الباقة مدفوعة حتى ${f.date(d.until)}. اضغط «تأكيد» مرة أخرى إذا كان ذلك صحيحًا.`));
    }
    if (d?.result === "same-payment") {
      setAgain(true);
      if (d.other === true) return setError(t("A payment with this transfer number is already recorded for another store. Check the bank again. If this is really another transfer, press Confirm again.", "سُجلت لمتجر آخر من قبل دفعة برقم التحويل هذا. راجع البنك مرة أخرى. إذا كان هذا تحويلًا مختلفًا فعلًا، فاضغط «تأكيد» مرة أخرى."));
      return setError(t("A payment with this transfer number is already recorded for this store. If this is another payment, press Confirm again.", "سُجلت لهذا المتجر من قبل دفعة برقم التحويل هذا. إذا كانت هذه دفعة أخرى، فاضغط «تأكيد» مرة أخرى."));
    }
    if (d?.result === "decided" || r.status === 404) {
      setGone(true);
      return setError(
        d?.status === "received" ? t("Already confirmed: the payment is recorded.", "أُكّد هذا التحويل من قبل، والدفعة مسجّلة.")
        : d?.status === "refused" ? t("Already refused.", "رُفض هذا التحويل من قبل.")
        : t("The merchant took this request back.", "سحب التاجر هذا الطلب."),
      );
    }
    setError(passwordAgainWords(t, d) ?? saveFailWords(t, saveFail(r)));
  };

  const facts: [string, React.ReactNode][] = [
    [t("Store", "المتجر"), <span key="s"><bdi dir="auto">{row.shop || row.owner}</bdi> <StoreNo n={row.storeNumber} className="block text-xs font-normal text-muted" /></span>],
    [t("Amount", "المبلغ"), f.jod(row.amount)],
    [t("Transfer number", "رقم التحويل"), <Reference key="r" value={row.reference} />],
    [t("Plan", "الباقة"), PLAN_NAMES[row.plan][lang]],
    ...(confirm ? [[t("Paid until", "مدفوعة حتى"), f.date(until)] as [string, React.ReactNode]] : []),
  ];
  return (
    <Dialog
      title={confirm ? t("Confirm this transfer", "تأكيد هذا التحويل") : t("Refuse this transfer", "رفض هذا التحويل")}
      body={
        confirm
          ? t("Check the bank first: this exact amount arrived, with this transfer number. Confirming records the payment and starts the plan.", "تحقق من البنك أولًا: وصل هذا المبلغ بالضبط، وبرقم التحويل هذا. التأكيد يسجّل الدفعة ويبدأ الباقة.")
          : t("The plan doesn't start. The merchant is told in Bastah and by email, and can send the number again.", "لا تبدأ الباقة. يُبلَّغ التاجر في بسطة وبالبريد، ويستطيع إرسال الرقم مجددًا.")
      }
      tone={confirm ? "normal" : "danger"}
      onClose={gone ? onDone : onClose}
      onSubmit={submit}
      busy={busy}
      footer={
        gone ? (
          <Btn type="button" onClick={onDone}>{t("Close", "إغلاق")}</Btn>
        ) : (
          <>
            <Btn type="button" kind="ghost" onClick={onClose} disabled={busy}>{t("Cancel", "إلغاء")}</Btn>
            <Btn type="submit" kind={confirm ? "primary" : "danger"} disabled={!ready}>
              {busy ? t("Saving…", "جارٍ الحفظ…") : confirm ? t("Confirm", "تأكيد") : t("Refuse", "رفض")}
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
        {confirm && !moved && row.gives.credit > 0 && (
          <p className="text-xs text-muted">
            {t("This counts the paid days left of the old plan, turned into days of the new one: ", "يشمل ذلك الأيام المدفوعة الباقية من الباقة السابقة بعد تحويلها إلى أيام من الجديدة: ")}
            {f.count(row.gives.credit, ["day", "days"], { one: "يوم واحد", two: "يومان", few: "أيام", many: "يومًا" })}.
          </p>
        )}
        {!confirm && (
          <div>
            <label htmlFor={reasonId} className="mb-1.5 block text-sm font-medium">{t("Reason, shown to the merchant as you write it *", "السبب، ويظهر للتاجر كما تكتبه *")}</label>
            <textarea id={reasonId} data-autofocus rows={2} dir="auto" maxLength={STAFF_TEXT.reason} value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
          </div>
        )}
        {!gone && <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />}
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      </div>
    </Dialog>
  );
}
