"use client";

import { latin } from "@/components/digits";
import { cleanPlanCliq, CLIQ_MAX, CLIQ_NAME_MAX } from "@/components/planPay";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { NotSaved } from "@/components/diwan/saveFail";
import { Btn, SaveBtn, card, field, useFmt, useT } from "@/components/diwan/ui";
import { LockIcon, lockedWords, type LockProblem, UnlockDialog, useLockedSaver } from "./locked";
import type { Entry } from "./parts";

/* Where merchants send the money for their plans and themes (platform setting "plan_cliq", components/planPay.ts): Bastah's CliQ name
   and the account holder's, shown on every merchant's payment page (/settings/plan) and in the theme store's checkout. Whoever changes it decides where
   that money goes, so it is locked like the stores' legal pages (./locked.tsx). Both empty: paying is not open. */
export function PlanCliqCard({ e, legal }: { e: Entry<"plan_cliq">; legal: { owner: boolean; hasPassword: boolean } }) {
  const t = useT();
  const f = useFmt();
  const { s, kept, unlocked, asking, setAsking, problem, state, button, save, ask, unlock, lock } = useLockedSaver("plan_cliq", e);
  const ok = !!cleanPlanCliq(s.value);
  const busy = state === "busy" || button.state === "success";

  const problemText = (p: LockProblem) =>
    ({
      wrong: t("That password is not right.", "كلمة المرور غير صحيحة."),
      "no-password": t("This account has no password, so it can't unlock this. Sign in with an owner account that has a password.", "هذا الحساب بلا كلمة مرور، لذلك لا يستطيع فتح القفل. سجّل الدخول بحساب مالك له كلمة مرور."),
      "slow-down": t("Too many tries. Wait 15 minutes, then try again.", "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مجددًا."),
      "owner-only": t("Only an owner can change this.", "يستطيع المالك فقط تغيير هذا."),
      "no-session": t("Your sign-in can't hold the unlock. Sign out, sign in again and try once more.", "جلستك لا تحتفظ بفتح القفل. سجّل الخروج ثم الدخول وحاول مرة أخرى."),
      locked: lockedWords(t, false),
      kept: lockedWords(t, true),
      failed: t("Couldn't unlock. Try again.", "تعذّر فتح القفل. حاول مجددًا."),
    })[p];

  const boxes = [
    { k: "cliq", label: t("Bastah's CliQ name", "اسم كليك لبسطة"), dir: "ltr", max: CLIQ_MAX },
    { k: "name", label: t("Account holder's name", "اسم صاحب الحساب"), dir: "auto", max: CLIQ_NAME_MAX },
  ] as const;

  return (
    <section className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <span className={unlocked ? "text-amber-700" : "text-muted"}><LockIcon open={unlocked} /></span>
            {t("Where merchants pay for plans and themes", "أين يدفع التجار ثمن الباقات والثيمات")}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {t("Every merchant's payment page and the theme store show this CliQ name, and the money for plans and themes goes to it.", "يظهر اسم كليك هذا في صفحة الدفع لكل تاجر وفي متجر الثيمات، وإليه يذهب ثمن الباقات والثيمات.")}
          </p>
        </div>
        {!unlocked && legal.owner && (
          <Btn kind="ghost" onClick={ask}>
            <LockIcon open />
            {t("Unlock to edit", "فتح القفل للتعديل")}
          </Btn>
        )}
      </div>
      {!legal.owner && <p className="mt-3 text-sm font-semibold">{problemText("owner-only")}</p>}
      {problem && !asking && <p role="alert" className="mt-3 text-sm text-red-600">{problemText(problem)}</p>}

      {unlocked ? (
        <fieldset disabled={busy} className="mt-4 grid gap-3 sm:grid-cols-2">
          {boxes.map((b) => (
            <div key={b.k}>
              <label htmlFor={`plan-cliq-${b.k}`} className="mb-1 block text-sm font-medium">{b.label}</label>
              <input
                id={`plan-cliq-${b.k}`}
                dir={b.dir}
                autoComplete="off"
                maxLength={b.max}
                className={field}
                value={s.value[b.k]}
                onChange={(x) => s.setValue({ ...s.value, [b.k]: b.k === "cliq" ? latin(x.target.value) : x.target.value })}
              />
            </div>
          ))}
          <p className={`text-xs sm:col-span-2 ${ok ? "text-muted" : "text-red-600"}`} role={ok ? undefined : "alert"}>
            {ok
              ? t("Check it letter by letter before saving. Leave both boxes empty to close paying.", "راجعه حرفًا حرفًا قبل الحفظ. اترك الخانتين فارغتين لإغلاق الدفع.")
              : t("Fill both boxes. A CliQ name is English letters, numbers, dots or hyphens, with no spaces.", "املأ الخانتين. اسم كليك أحرف إنجليزية وأرقام ونقاط أو شرطات، دون مسافات.")}
          </p>
        </fieldset>
      ) : kept.cliq ? (
        <dl className="mt-4 grid gap-3 rounded-xl bg-soft px-3 py-2.5 text-sm sm:grid-cols-2">
          {boxes.map((b) => (
            <div key={b.k} className="min-w-0">
              <dt className="text-xs text-muted">{b.label}</dt>
              <dd className="break-words font-semibold"><bdi dir={b.dir}>{kept[b.k]}</bdi></dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-4 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-500/30">
          {t("Not set yet, so merchants can't pay for a plan or a theme themselves.", "لم يُحدَّد بعد، فلا يستطيع التجار دفع ثمن باقة أو ثيم بأنفسهم.")}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {unlocked && (
          <>
            <SaveBtn onClick={save} state={button.state} disabled={!ok} successText={t("Saved and locked", "حُفظ وقُفل")}>{t("Save and lock", "حفظ وقفل")}</SaveBtn>
            <Btn kind="ghost" onClick={lock} disabled={busy}>{t("Lock without saving", "قفل دون حفظ")}</Btn>
          </>
        )}
        <NotSaved state={state} />
        {s.state === "changed" && <ChangedMeanwhile onLoad={s.load} />}
        <span className="ms-auto text-xs text-muted">
          {s.info.updatedAt
            ? t(`Changed ${f.dateTime(s.info.updatedAt)}${s.info.by ? ` by ${s.info.by}` : ""}`, `عُدّل ${f.dateTime(s.info.updatedAt)}${s.info.by ? ` بواسطة ${s.info.by}` : ""}`)
            : t("Never changed: the starting value", "لم يُعدّل: القيمة الأولى")}
        </span>
      </div>

      {asking && (
        <UnlockDialog
          what="plan_cliq"
          title={t("Unlock where merchants pay", "فتح قفل وجهة الدفع")}
          body={problem === "kept" ? problemText("kept") : t("Type your own Diwan password. It stays unlocked for 10 minutes or until you save.", "اكتب كلمة مرورك في الديوان. يبقى مفتوحًا 10 دقائق أو حتى تحفظ.")}
          hasPassword={legal.hasPassword}
          problemText={problemText}
          onClose={() => setAsking(false)}
          onUnlocked={unlock}
        />
      )}
    </section>
  );
}
