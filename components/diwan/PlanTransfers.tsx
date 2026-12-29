"use client";

import { useId, useState } from "react";
import { CopyButton } from "../CopyButton";
import { latin } from "../digits";
import { STAFF_TEXT } from "../limits";
import { isPlanId, PLAN_NAMES } from "../plans";
import { usePrefs } from "../Prefs";
import { visibleLength } from "../safe";
import { useNews } from "./badges";
import { Dialog } from "./dialogs";
import { creditWords, dismissed, type FoundPayment, foundWords, whichPayment } from "./foundPayment";
import { OwnPasswordField, passwordAgainWords } from "./passwordAgain";
import { saveFail, saveFailWords } from "./saveFail";
import { ShopAndOwner, StatusBadge, StoreNo } from "./shopBits";
import { useAskUnsaved, useUnsaved } from "./useUnsaved";
import type { WaitingTransfer } from "./waitingTransfer";
import { area, Btn, Busy, card, LoadProblem, send, SkelBlock, useApi, useFmt, useT } from "./ui";

/* The CliQ transfers merchants say they sent for a plan (components/planPay.ts), oldest first, at the top of Diwan's
   Payments page and only while some wait. Staff look for the money in Bastah's bank, then confirm (the payment is
   recorded and the plan starts) or refuse with a reason the merchant reads (app/api/diwan/plan-requests). The list asks
   again by itself (useNews); an open answer keeps its own transfer and what was typed in it. */

/* A row of the table from 1280 px up, a card on anything narrower: the two buttons are never cut off or out of view. The
   widths leave the store and the number what the rest does not need. */
const WIDTHS = ["8.5rem", "", "8.5rem", "", "9.5rem", "12.5rem"];
const cell = "min-w-0 xl:table-cell xl:px-4 xl:py-4 xl:align-top xl:first:ps-5 xl:last:pe-5";
export function PlanTransfers({ onRecorded }: { onRecorded: () => void }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const s = useApi<{ rows: WaitingTransfer[] }>("/api/diwan/plan-requests");
  const [open, setOpen] = useState<{ row: WaitingTransfer; how: "confirm" | "refuse" } | null>(null);
  useNews("payments", s.follow);
  const rows = s.data?.rows ?? [];
  /* a list that did not load is not an empty one; and it is empty while the last one's dialog still says what happened */
  if (!rows.length && !open && !s.error) return null;
  const close = () => setOpen(null);
  const done = () => {
    close();
    s.reload();
    onRecorded();
  };
  const heads = [t("Sent", "أُرسل"), t("Store", "المتجر"), t("Plan and amount", "الباقة والمبلغ"), t("Transfer number", "رقم التحويل"), t("Plan now", "الباقة الآن"), ""];
  return (
    <section aria-labelledby="plan-transfers" className="mb-6 space-y-3">
      <div>
        <h2 id="plan-transfers" className="text-lg font-extrabold tracking-tight">{t("Plan transfers to confirm", "تحويلات باقات بانتظار التأكيد")}</h2>
        <p className="text-sm text-muted">{t("Merchants say they sent this money by CliQ. Check the bank before you confirm.", "يقول التجار إنهم حوّلوا هذه المبالغ عبر كليك. تحقق من البنك قبل التأكيد.")}</p>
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
              {rows.map((r) => (
                <tr key={r.id} className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 transition-colors hover:bg-dk-soft xl:table-row xl:p-0">
                  <td className={`${cell} order-2`}><Label>{heads[0]}</Label>{f.dateTime(r.sentAt)}</td>
                  <td className={`${cell} order-1 col-span-2`}>
                    <ShopAndOwner id={r.shopId} shop={r.shop} owner={r.owner} number={r.storeNumber} truncate />
                    {r.suspended && <span className="mt-1 block"><StatusBadge status="suspended" /></span>}
                  </td>
                  <td className={`${cell} order-4 font-medium`}>
                    <Label>{heads[2]}</Label>
                    {PLAN_NAMES[r.plan][lang]}
                    <span className="block tabular-nums">{f.jod(r.amount)}</span>
                  </td>
                  <td className={`${cell} order-5`}><Label>{heads[3]}</Label><Reference value={r.reference} /></td>
                  <td className={`${cell} order-3`}>
                    <Label>{heads[4]}</Label>
                    {r.current.plan ? PLAN_NAMES[r.current.plan][lang] : t("None", "بدون")}
                    {r.current.paidUntil && <span className="block text-xs text-muted">{t("Paid until", "مدفوعة حتى")} {f.date(r.current.paidUntil)}</span>}
                  </td>
                  <td className={`${cell} order-6 col-span-2 xl:text-end`}>
                    <span className="flex gap-2 xl:inline-flex">
                      <Btn className="h-8 px-3 text-xs" onClick={() => setOpen({ row: r, how: "confirm" })}>{t("Confirm", "تأكيد")}</Btn>
                      <Btn kind="ghost" className="h-8 px-3 text-xs" onClick={() => setOpen({ row: r, how: "refuse" })}>{t("Refuse", "رفض")}</Btn>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <AnswerDialog key={`${open.row.id}-${open.how}`} row={open.row} how={open.how} onClose={close} onDone={done} />}
    </section>
  );
}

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
     plan that never started. */
  const owns = found.filter((p) => !p.other);
  const own = owns[0];
  const gives = own?.months === 0;

  /* `same`: the payment found is this transfer, so no other is recorded */
  const answerIt = async (same = false) => {
    if (!ready) return;
    setBusy(true);
    setError("");
    const r = await send(`/api/diwan/plan-requests/${row.id}`, "POST", confirm ? (same && own ? { confirm: true, same: true, payment: own.id, ...(gives ? { until } : {}), myPassword } : { confirm: true, until, myPassword, ...(others.length ? { others } : {}) }) : { refuse: true, reason, myPassword });
    setBusy(false);
    if (r.ok) return onDone();
    const d = r.data;
    if (r.status === 409 && d?.result === "changed" && typeof d.until === "string") {
      setUntil(d.until);
      setMoved(true);
      return setError(t(`The date changed: the plan would now be paid until ${f.date(d.until)}. Confirm again if that is right.`, `تغيّر التاريخ: ستكون الباقة مدفوعة حتى ${f.date(d.until)}. أكّد مرة أخرى إذا كان ذلك صحيحًا.`));
    }
    if (d?.result === "same-payment" && d.payments?.length) {
      setOthers(dismissed({ about: "", ids: others }, "", d.payments).ids);
      return setFound(d.payments);
    }
    if (d?.result === "no-payment") {
      /* he said it is one of them, not that it is none: asked about them all again */
      setFound([]);
      setOthers([]);
      return setError(t("That payment changed meanwhile. Press Confirm to check again.", "تغيّرت تلك الدفعة في هذه الأثناء. اضغط «تأكيد» للتحقق مجددًا."));
    }
    if (d?.result === "decided" || r.status === 404) {
      setGone(true);
      return setError(
        d?.status === "received" ? t("Already confirmed: the payment is recorded.", "أُكّد هذا التحويل من قبل، والدفعة مسجّلة.")
        : d?.status === "refused" ? t("Already refused.", "رُفض هذا التحويل من قبل.")
        : t("This request changed: the merchant sent another one in its place. Close this to see it in the list.", "تغيّر هذا الطلب: أرسل التاجر طلبًا آخر مكانه. أغلق هذه النافذة لتراه في القائمة."),
      );
    }
    setError(passwordAgainWords(t, d) ?? saveFailWords(t, saveFail(r)));
  };

  const plan = PLAN_NAMES[row.plan][lang];
  const ownPlan = own && isPlanId(own.plan) && own.plan !== row.plan ? PLAN_NAMES[own.plan][lang] : null;
  const facts: [string, React.ReactNode][] = [
    [t("Store", "المتجر"), <span key="s"><bdi dir="auto">{row.shop || row.owner}</bdi> <StoreNo n={row.storeNumber} className="block text-xs font-normal text-muted" />{row.suspended && <span className="mt-1 block"><StatusBadge status="suspended" /></span>}</span>],
    [t("Amount", "المبلغ"), f.jod(row.amount)],
    [t("Transfer number", "رقم التحويل"), <Reference key="r" value={row.reference} />],
    [t("Plan", "الباقة"), plan],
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
            {own && <Btn type="button" kind="ghost" onClick={() => answerIt()} disabled={!ready}>{t("Another payment, confirm", "دفعة أخرى، تأكيد")}</Btn>}
            <Btn type={found.length ? "button" : "submit"} onClick={found.length ? () => answerIt(!!own) : undefined} kind={confirm ? "primary" : "danger"} disabled={!ready}>
              {busy ? t("Saving…", "جارٍ الحفظ…") : own ? (gives ? t("It is this payment, give the plan", "هي الدفعة نفسها، فعّل الباقة") : t("It is this payment, close the request", "هي الدفعة نفسها، أغلق الطلب")) : found.length ? t("Another transfer, confirm", "تحويل آخر، تأكيد") : confirm ? t("Confirm", "تأكيد") : t("Refuse", "رفض")}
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
            {creditWords(t, f, row.gives.credit)}
          </p>
        )}
        {!confirm && (
          <div>
            <label htmlFor={reasonId} className="mb-1.5 block text-sm font-medium">{t("Reason, shown to the merchant as you write it *", "السبب، ويظهر للتاجر كما تكتبه *")}</label>
            <textarea id={reasonId} data-autofocus rows={2} dir="auto" maxLength={STAFF_TEXT.reason} value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
          </div>
        )}
        {found.length > 0 && !gone && (
          <div role="alert" className="space-y-1 rounded-xl bg-amber-500/10 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-500/30">
            {found.map((p) => <p key={p.id} className="font-semibold">{foundWords(t, f, p)}</p>)}
            {own && owns.length > 1 && <p>{t(`“It is this payment” is about this one only: ${whichPayment(t, f, own)}.`, `«هي الدفعة نفسها» تعني هذه الدفعة وحدها: ${whichPayment(t, f, own)}.`)}</p>}
            <p>
              {!own
                ? t("Check the bank again. Confirm only if this is really another transfer.", "راجع البنك مرة أخرى. أكّد فقط إذا كان هذا تحويلًا مختلفًا فعلًا.")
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
