"use client";

import { useId, useRef, useState } from "react";
import { STAFF_TEXT } from "../limits";
import { ADJUST_MAX, changeOf, photosText } from "../photoCredits";
import { toast } from "../dash/Toast";
import { typedCount } from "../records";
import { visibleLength } from "../safe";
import { Dialog } from "./dialogs";
import { OwnPasswordField, passwordAgainWords } from "./passwordAgain";
import { saveFail, saveFailWords } from "./saveFail";
import { StoreNo } from "./shopBits";
import { area, Btn, chip, field, send, useApi, useFmt, useDiwanMsg, useT } from "./ui";
import { useAskUnsaved, useUnsaved } from "./useUnsaved";

/* A store's photo credits added or removed by hand (owner, 30 Dec 2026; app/api/diwan/shops/[id]/credits), opened from the
   Photos page and from the store's page: how many, what he has now and after as the server works it out, a reason kept in
   the credit history, and the staff member's own password. */

type Asked = { balance: number; change: number; after: number | null };

export function CreditsChange({ shopId, name, number, onClose, onDone }: { shopId: string; name: string; number?: number | null; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const f = useFmt();
  const id = useId();
  const url = `/api/diwan/shops/${encodeURIComponent(shopId)}/credits`;
  const [remove, setRemove] = useState(false);
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [myPassword, setMyPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useDiwanMsg();
  /* a second press before the first answer is ignored at once (the busy state can arrive a frame late) */
  const sending = useRef(false);
  useUnsaved({ typed, reason: reason.trim() }, 0, busy, "credits");
  const ask = useAskUnsaved("credits");

  const change = changeOf(Number(typed) * (remove ? -1 : 1));
  const s = useApi<Asked>(change ? `${url}?change=${change}` : url);
  const now = s.error ? null : s.data;
  /* only the answer about the number in the box now */
  const gives = change && now?.change === change && !s.loading ? now : null;
  const ready = !busy && !!gives && gives.after !== null && visibleLength(reason) >= STAFF_TEXT.reasonMin && !!myPassword;

  const photos = (n: number) => t(photosText(n, "en"), photosText(n, "ar"));

  const save = async () => {
    if (sending.current || !ready || !gives) return;
    sending.current = true;
    setBusy(true);
    setError("");
    const r = await send(url, "POST", { change: gives.change, was: gives.balance, reason, myPassword });
    sending.current = false;
    setBusy(false);
    if (r.ok) {
      toast({ key: "credits-change", title: remove ? t("Credits removed", "خُصم الرصيد") : t("Credits added", "أُضيف الرصيد"), sub: gives.after === null ? undefined : `${t("Credits after", "الرصيد بعد التعديل")}: ${photos(gives.after)}` });
      return onDone();
    }
    const why = r.data?.result;
    if (why === "changed" || why === "too-few") s.reload();
    setError(
      (t) => why === "changed"
        ? t("This store's credits changed while this was open. Check the numbers above, then confirm again.", "تغيّر رصيد هذا المتجر أثناء فتح هذه النافذة. تحقق من الأرقام في الأعلى ثم أكّد من جديد.")
        : why === "too-few"
          ? t("The store doesn't have that many credits. Nothing was changed.", "رصيد المتجر أقل من هذا العدد. لم يتغيّر شيء.")
          : why === "reason-needed"
            ? t("Write a reason (at least 5 characters).", "اكتب السبب (5 أحرف على الأقل).")
            : (passwordAgainWords(t, r.data) ?? saveFailWords(t, saveFail(r))),
    );
  };

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-end font-semibold tabular-nums">{value}</dd>
    </div>
  );
  return (
    <Dialog
      title={t("Change photo credits", "تعديل رصيد الصور")}
      body={t(
        "No payment is recorded. The merchant is told in Bastah and by email how many were added or removed and what they have now, but not the reason.",
        "لا تُسجَّل أي دفعة. يُبلَّغ التاجر في بسطة وبالبريد بعدد ما أُضيف أو خُصم وبرصيده الآن، دون السبب.",
      )}
      onClose={() => ask(onClose)}
      onSubmit={() => void save()}
      busy={busy}
      footer={
        <>
          <Btn type="button" kind="ghost" onClick={() => ask(onClose)} disabled={busy}>{t("Cancel", "إلغاء")}</Btn>
          <Btn type="submit" kind={remove ? "danger" : "good"} disabled={!ready}>
            {busy ? t("Saving…", "جارٍ الحفظ…") : remove ? t("Remove credits", "اخصم من الرصيد") : t("Add credits", "أضف إلى الرصيد")}
          </Btn>
        </>
      }
    >
      <div className="space-y-4">
        <div role="group" aria-label={t("Add or remove", "إضافة أو خصم")} className="flex gap-2">
          <button type="button" aria-pressed={!remove} onClick={() => (setRemove(false), setError(""))} className={chip(!remove)}>{t("Add", "إضافة")}</button>
          <button type="button" aria-pressed={remove} onClick={() => (setRemove(true), setError(""))} className={chip(remove)}>{t("Remove", "خصم")}</button>
        </div>
        <div>
          <label htmlFor={`${id}-n`} className="mb-1.5 block text-sm font-medium">{t("How many photos *", "عدد الصور *")}</label>
          <input
            id={`${id}-n`}
            data-autofocus
            dir="ltr"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={typed}
            onChange={(e) => (setTyped(typedCount(e.target.value).slice(0, 6)), setError(""))}
            aria-invalid={(!!typed && !change) || undefined}
            aria-describedby={`${id}-max`}
            className={field}
          />
          <p id={`${id}-max`} role={typed && !change ? "alert" : undefined} className={`mt-1 text-xs ${typed && !change ? "text-red-600" : "text-muted"}`}>
            {t(`From 1 to ${f.num(ADJUST_MAX)} at a time.`, `من 1 إلى ${f.num(ADJUST_MAX)} في كل مرة.`)}
          </p>
        </div>
        {/* what he has now and after, before anything is saved */}
        <dl aria-live="polite" className="divide-y divide-dk-line rounded-xl bg-soft px-3 text-sm">
          {row(t("Store", "المتجر"), <><bdi dir="auto">{name || t("(no store name yet)", "(لا اسم للمتجر بعد)")}</bdi> <StoreNo n={number} className="block text-xs font-normal text-muted" /></>)}
          {row(t("Credits now", "الرصيد الآن"), now ? photos(now.balance) : "…")}
          {row(t("Credits after", "الرصيد بعد التعديل"), gives ? (gives.after === null ? <span className="text-red-600">{t("Not enough to remove", "الرصيد لا يكفي للخصم")}</span> : <span className={remove ? "text-dk-bad" : "text-success"}>{photos(gives.after)}</span>) : change && !s.error ? "…" : "-")}
        </dl>
        {s.error && !s.loading && (
          <p role="alert" className="text-sm text-red-600">
            {t("The store's credits couldn't be loaded.", "تعذّر تحميل رصيد المتجر.")}{" "}
            <button type="button" onClick={s.reload} className="font-semibold text-primary hover:underline">{t("Try again", "حاول مجددًا")}</button>
          </p>
        )}
        <div>
          <label htmlFor={`${id}-why`} className="mb-1.5 block text-sm font-medium">{t("Reason, the merchant doesn't see it *", "السبب، لا يراه التاجر *")}</label>
          <textarea id={`${id}-why`} rows={2} dir="auto" maxLength={STAFF_TEXT.reason} value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
        </div>
        <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      </div>
    </Dialog>
  );
}
