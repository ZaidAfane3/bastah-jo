"use client";

import { useRef, useState } from "react";
import { latin } from "../digits";
import { dateText } from "../jordanTime";
import { STAFF_TEXT } from "../limits";
import { EXTRA_DAYS, EXTRA_DAYS_MAX, type MerchantPlan } from "../plans";
import { usePrefs } from "../Prefs";
import { visibleLength } from "../safe";
import { toast } from "../dash/Toast";
import { useSaveHold } from "../saveHold";
import { daysGivenText } from "../arCount";
import { OwnPasswordField, passwordAgainWords } from "./passwordAgain";
import { saveFail, saveFailWords } from "./saveFail";
import { area, Btn, card, field, send, useApi, useDiwanMsg, useT, type T } from "./ui";
import { useUnsaved } from "./useUnsaved";

/* «أيام إضافية» / "Extra days" on a store's page in Diwan (owner, 30 Dec 2026): free days for one store. 7, 14, 30 or a
   number typed, the new last day as the server works it out (app/api/diwan/shops/[id]/days, never counted here), a reason
   kept in the store's history, and the staff member's own password. When it was given some that are still to come, they can
   be taken back the same way (a slip: 90 typed for 9); the merchant is not told of that (owner, 30 Dec 2026). */

type Gives = { days: number; from: string; until: string; fromToday?: boolean; back?: "store" | "orders" | null; ends?: "store" | "orders" | null };

const pill = (on: boolean) =>
  `h-10 rounded-full px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? "bg-ink text-onink" : "bg-soft ring-1 ring-fg/10 hover:bg-fg/[0.06]"}`;

export function ExtraDaysPanel({ shopId, plan, close, done }: { shopId: string; plan: MerchantPlan; close: () => void; done: () => void }) {
  const t = useT();
  const { lang } = usePrefs();
  const url = `/api/diwan/shops/${encodeURIComponent(shopId)}/days`;
  const [days, setDays] = useState("");
  const [reason, setReason] = useState("");
  const [myPassword, setMyPassword] = useState("");
  /* where its last day was as this form opened, sent as `was`: the page can load again under an open form, and what is
     typed here still goes by the older one, so a change made meanwhile is refused, not added to */
  const [was] = useState({ plan: plan.free ? null : plan.plan, last: plan.free ? plan.free.endsAt : plan.paidUntil });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useDiwanMsg();
  const hold = useSaveHold<HTMLElement>(busy);
  /* a second press before the first answer is ignored at once (the busy state can arrive a frame late) */
  const sending = useRef(false);
  useUnsaved({ days, reason }, 0, busy, "panel");

  const [back, setBack] = useState(false);
  /* the days given before that can still be taken back; none, or not known: only giving is offered */
  const given = useApi<{ most?: number }>(`${url}?back=1`);
  const most = given.data?.most ?? 0;
  const max = back ? most : EXTRA_DAYS_MAX;
  const n = /^\d{1,5}$/.test(days) && Number(days) >= 1 && Number(days) <= max ? Number(days) : 0;
  const asked = useApi<Gives>(n ? `${url}?days=${n}${back ? "&back=1" : ""}` : null);
  /* only the answer about the number in the box now */
  const gives = n && asked.data?.days === n && !asked.error && (asked.data.ends !== undefined) === back ? asked.data : null;
  const day = (d: string) => dateText(d, lang, "day");

  const errorsIn = (t: T): Record<string, string> => ({
    "reason-needed": t("Write a reason (at least 5 characters).", "اكتب السبب (5 أحرف على الأقل)."),
    invalid: t("Check the fields.", "تحقق من الحقول."),
    "not-allowed": t("Your role can't do this.", "صلاحياتك لا تسمح بذلك."),
    changed: t("Someone changed this store's plan or days meanwhile. Reload the page and try again.", "غيّر أحد باقة هذا المتجر أو أيامه في هذه الأثناء. أعد تحميل الصفحة وحاول مجددًا."),
    waiting: t("Its transfer for the renewal is still being checked. Answer it in Payments first, then give the days.", "ما زال تحويل تجديد الباقة قيد التحقق. أجب عنه في المدفوعات أولًا، ثم أعطِ الأيام."),
    "too-many": t("Fewer free days are left than that. Reload the page and try again.", "الأيام المجانية المتبقية أقل من ذلك. أعد تحميل الصفحة وحاول مجددًا."),
    date: t("The new last day has changed since. Check it above, then confirm again.", "تغيّر آخر يوم الجديد في هذه الأثناء. تحقق منه في الأعلى ثم أكّد من جديد."),
  });

  const give = async () => {
    if (sending.current || !gives) return;
    sending.current = true;
    setBusy(true);
    setError("");
    const r = await send(url, "POST", { days: gives.days, until: gives.until, reason, was, myPassword, ...(back ? { back: true } : {}) });
    sending.current = false;
    setBusy(false);
    if (r.ok) {
      toast({ key: "extra-days", title: back ? t("Days taken back", "استُرجعت الأيام") : t("Days given", "أُعطيت الأيام"), sub: <>{t("New last day: ", back ? "آخر يوم بعد الاسترجاع: " : "آخر يوم بعد الإضافة: ")}<bdi>{day(gives.until)}</bdi></> });
      return done();
    }
    if (r.data?.result === "date") asked.reload();
    setError((t) => passwordAgainWords(t, r.data) ?? errorsIn(t)[r.data?.result] ?? saveFailWords(t, saveFail(r)));
  };

  return (
    <section ref={hold} className={`${card} mb-6 space-y-4 ring-2 ring-primary/30`}>
      <h2 className="text-lg font-bold">{t("Extra days", "أيام إضافية")}</h2>
      <p className="text-sm text-muted">
        {back
          ? t(
              "Takes back free days given by mistake. Days the merchant paid for stay. The merchant is not told.",
              "تُسترجع الأيام المجانية التي أُعطيت بالخطأ. تبقى الأيام التي دفع التاجر ثمنها. لا يُبلَّغ التاجر.",
            )
          : t(
              "Free days for this store. No payment is recorded. The merchant is told in Bastah and by email how many days they got and the new last day.",
              "أيام مجانية لهذا المتجر. لا تُسجَّل أي دفعة. يُبلَّغ التاجر في بسطة وبالبريد بعدد الأيام وبآخر يوم بعد الإضافة.",
            )}
      </p>
      {most > 0 && (
        <div role="group" aria-label={t("Extra days", "أيام إضافية")} className="flex flex-wrap gap-2">
          {[false, true].map((x) => (
            <button
              key={String(x)}
              type="button"
              aria-pressed={back === x}
              disabled={busy}
              onClick={() => {
                setBack(x);
                setDays("");
                setError("");
              }}
              className={pill(back === x)}
            >
              {x ? t("Take days back", "استرجاع أيام") : t("Give days", "إعطاء أيام")}
            </button>
          ))}
        </div>
      )}
      <div>
        <p className="mb-1.5 text-sm font-medium">{t("How many days *", "عدد الأيام *")}</p>
        <div className="flex flex-wrap items-center gap-2">
          {(back ? [most] : EXTRA_DAYS).map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={n === x}
              onClick={() => setDays(String(x))}
              className={pill(n === x)}
            >
              {back ? t(`All ${daysGivenText(x, "en")}`, `كلها: ${daysGivenText(x, "ar")}`) : daysGivenText(x, lang)}
            </button>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <span>{t("or a number", "أو اكتب عددًا")}</span>
            <span className="block w-20">
              <input dir="ltr" type="text" inputMode="numeric" maxLength={back ? 5 : 3} value={days} onChange={(e) => setDays(latin(e.target.value).replace(/\D/g, ""))} className={`${field} text-center`} />
            </span>
          </label>
        </div>
        {days && !n && <p role="alert" className="mt-1.5 text-sm text-red-600">{back ? t(`At most ${daysGivenText(most, "en")}.`, `${daysGivenText(most, "ar")} على الأكثر.`) : t(`From 1 to ${EXTRA_DAYS_MAX} days.`, `من يوم واحد إلى ${EXTRA_DAYS_MAX} يومًا.`)}</p>}
      </div>

      {/* what it gives, before anything is saved */}
      {n > 0 && (
        <div aria-live="polite" className={`min-h-[4.5rem] rounded-xl px-4 py-3 text-sm transition-colors duration-300 ${gives ? (back ? "bg-dk-bad-tint" : "bg-success-tint") : "bg-soft"}`}>
          {gives ? (
            <>
              <p className={`text-base font-bold ${back ? "text-dk-bad" : "text-success"}`}>
                {t("New last day: ", back ? "آخر يوم بعد الاسترجاع: " : "آخر يوم بعد الإضافة: ")}
                <bdi>{day(gives.until)}</bdi>
              </p>
              <p className="mt-0.5 text-muted">
                {t("Last day now: ", "آخر يوم الآن: ")}
                <bdi>{day(gives.from)}</bdi>
                {gives.fromToday && ` ${t("(passed, so the days count from today)", "(انقضى، فتُحسب الأيام من اليوم)")}`}
              </p>
              {gives.ends && (
                <p className="mt-0.5 text-muted">
                  {gives.ends === "store" ? t("That is today: the store closes when it ends, unless its plan is renewed.", "وهو اليوم: يُغلق المتجر بانتهائه ما لم تُجدَّد باقته.") : t("That is today: new orders pause when it ends, unless a plan is chosen.", "وهو اليوم: تتوقف الطلبات الجديدة بانتهائه ما لم تُختر باقة.")}
                </p>
              )}
              {gives.back && (
                <p className="mt-0.5 text-muted">
                  {gives.back === "store" ? t("The store opens again.", "يُفتح المتجر من جديد.") : t("The store takes new orders again.", "يعود المتجر إلى استقبال الطلبات الجديدة.")}
                </p>
              )}
            </>
          ) : asked.error && !asked.loading ? (
            <p role="alert" className="text-red-600">
              {errorsIn(t)[asked.error] ?? t("The new last day couldn't be worked out.", "تعذّر حساب آخر يوم الجديد.")}{" "}
              <button type="button" onClick={asked.reload} className="font-semibold text-primary hover:underline">
                {t("Try again", "حاول مجددًا")}
              </button>
            </p>
          ) : (
            <p className="text-muted">{t("Working out the new last day…", "جارٍ حساب آخر يوم الجديد…")}</p>
          )}
        </div>
      )}

      <label className="block">
        <span className="mb-1 block text-sm font-medium">{t("Reason (the merchant doesn't see it) *", "السبب (لا يراه التاجر) *")}</span>
        <textarea rows={2} maxLength={STAFF_TEXT.reason} dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
      </label>
      <div className="max-w-sm">
        <OwnPasswordField t={t} value={myPassword} onChange={setMyPassword} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Btn kind={back ? "danger" : "good"} disabled={busy || !gives || visibleLength(reason) < STAFF_TEXT.reasonMin || !myPassword} onClick={give}>
          {busy ? t("Working…", "جارٍ التنفيذ…") : back ? t("Take the days back", "استرجع الأيام") : t("Give the days", "أعطِ الأيام")}
        </Btn>
        <Btn kind="ghost" onClick={close}>
          {t("Cancel", "إلغاء")}
        </Btn>
      </div>
    </section>
  );
}
