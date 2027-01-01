"use client";

import { useState } from "react";
import { LIMITS, okSupportEmail, okSupportNumber, type SettingKey, type SupportContact } from "@/components/diwan/platformSettings";
import { supportLinks } from "@/components/platformPublic";
import { latin } from "@/components/digits";
import { askConfirm } from "@/components/diwan/dialogs";
import { countNum } from "@/components/arCount";
import { Btn, field, Loaded, PageHead, send, useApi, useFmt, useT } from "@/components/diwan/ui";
import { SettingsSkeleton } from "@/components/diwan/skeletons";
import { saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { Fold, FoldGroup } from "@/components/diwan/Fold";
import MediaTakedown from "@/components/diwan/MediaTakedown";
import { Payments } from "./Payments";
import { PlanCliqCard } from "./PlanCliqCard";
import { PlansCard } from "./PlansCard";
import { type Entry, Section, useBox, useSaver } from "./parts";
import { PhotoAiCard } from "./PhotoAiCard";
import { PhotoCreditsCard } from "./PhotoCreditsCard";
import { CustomDomains, GoogleAnalyticsSetting, InstagramImport, MetaPixelSetting, StaffClaudeSetting, TwoStepPhone } from "./switchCards";

/* Platform settings (owners): the ways to pay, how merchants reach Bastah support, the
   starter template (edited in the store designer) and the few features that can be switched off (owner, 29 Dec 2026: only
   the ten in platformSettings.ts DIWAN_SWITCHES). Each is a card that opens and closes from its header (Fold.tsx), with
   its own form and its own Save, checked again by the server, and every save is written to the activity log with what it
   was before. Bastah Ship has its own page
   (/diwan/ship); the free themes and the search engine defaults are set in the code (components/platformDefaults.ts).
   The merchant pages and the stores read them (components/platformPublic.ts; the server re-checks prices and ways to pay),
   so a save here reaches them: open pages pick it up within a minute or when their tab comes back into view. */

type Data = {
  settings: { [K in SettingKey]: Entry<K> };
  template: { updatedAt: string; by: string | null; version: string } | null;
  /* whether the signed-in staff member could unlock the locked settings: an owner, with a password of his own */
  legal: { owner: boolean; hasPassword: boolean };
  /* WhatsApp is set up on the server (server/whatsapp.ts) */
  whatsapp: boolean;
  /* the key of «حسّن الصورة»'s AI service is on the server (server/photoModel.ts) */
  photoKey: boolean;
};

/* the groups below, in their order, for the side menu */
const SETTING_GROUPS = [
  { id: "pay", en: "Payments and plans", ar: "الدفع والباقات" },
  { id: "stores", en: "Stores", ar: "المتاجر" },
  { id: "signin", en: "Merchants' sign-in", ar: "دخول التجار" },
  { id: "support", en: "Support", ar: "الدعم" },
  { id: "team", en: "Diwan's team", ar: "فريق Diwan" },
  { id: "legal", en: "Legal", ar: "الشؤون القانونية" },
];

export default function SettingsPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/settings");
  return (
    <div>
      <PageHead title={t("Platform settings", "إعدادات المنصة")} sub={t("What every store on Bastah starts with and can choose from.", "ما تبدأ به كل المتاجر في بسطة وما تستطيع الاختيار منه.")} />
      <Loaded s={s} skeleton={<SettingsSkeleton />}>
        {(d) => (
          /* the groups as a side menu on a wide screen (a row of links on a narrow one), so a setting is one click away
             and not a long scroll through 17 cards */
          <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
            <nav aria-label={t("Settings groups", "مجموعات الإعدادات")} className="lg:sticky lg:top-24 lg:self-start">
              <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
                {SETTING_GROUPS.map((g) => (
                  <li key={g.id}>
                    <a href={`#set-${g.id}`} className="inline-flex min-h-10 items-center rounded-xl px-3 text-sm text-dk-ink-2 transition-colors hover:bg-dk-soft hover:text-dk-ink lg:flex">
                      {t(g.en, g.ar)}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          <div className="grid min-w-0 gap-8">
            <FoldGroup id="set-pay" title={t("Payments and plans", "الدفع والباقات")}>
              <Payments e={d.settings.payment_methods} />
              {/* the three plans: their prices and limits, the free start and what happens after "paid until" */}
              <PlansCard e={d.settings.plans} />
              {/* the CliQ name the plans and themes are paid to, changed only by an owner with his password */}
              <PlanCliqCard e={d.settings.plan_cliq} legal={d.legal} />
            </FoldGroup>
            <FoldGroup id="set-stores" title={t("Stores", "المتاجر")}>
              <TemplateCard info={d.template} onChange={s.reload} />
              <InstagramImport e={d.settings.instagram_import} />
              <PhotoAiCard e={d.settings.photo_ai} ready={d.photoKey} />
              <PhotoCreditsCard e={d.settings.photo_credits} />
              <CustomDomains e={d.settings.custom_domains} />
              <GoogleAnalyticsSetting e={d.settings.google_analytics} />
              <MetaPixelSetting e={d.settings.meta_pixel} />
            </FoldGroup>
            <FoldGroup id="set-signin" title={t("Merchants' sign-in", "دخول التجار")}>
              <TwoStepPhone e={d.settings.two_step_phone} soon={!d.whatsapp} />
              <SmsDailyCap e={d.settings.sms_daily_cap} soon={!d.whatsapp} />
            </FoldGroup>
            {/* how merchants reach support */}
            <FoldGroup id="set-support" title={t("Support", "الدعم")}>
              <Support e={d.settings.support_contact} />
            </FoldGroup>
            <FoldGroup id="set-team" title={t("Diwan's team", "فريق Diwan")}>
              <StaffClaudeSetting e={d.settings.staff_claude} />
            </FoldGroup>
            <FoldGroup id="set-legal" title={t("Legal", "الشؤون القانونية")}>
              {/* one store file taken down for good (an ID card uploaded by mistake): components/diwan/MediaTakedown.tsx */}
              <MediaTakedown />
            </FoldGroup>
          </div>
          </div>
        )}
      </Loaded>
    </div>
  );
}

/* Bastah support's phone, WhatsApp and email: the one copy the suspended-store page and the website's contact lines show
   (they read it from /api/platform/settings on each visit). An empty field hides that way everywhere; the preview below
   is what a suspended merchant sees with what is typed now. */
function Support({ e }: { e: Entry<"support_contact"> }) {
  const t = useT();
  const s = useSaver("support_contact", e);
  const set = (part: Partial<SupportContact>) => s.setValue({ ...s.value, ...part });
  const bad = { phone: !okSupportNumber(s.value.phone), whatsapp: !okSupportNumber(s.value.whatsapp), email: !okSupportEmail(s.value.email) };
  /* only what would pass the server's check is previewed */
  const v = s.value;
  const shown = supportLinks({ support_contact: { phone: bad.phone ? "" : v.phone, whatsapp: bad.whatsapp ? "" : v.whatsapp, email: bad.email ? "" : v.email.trim() } });
  const fields = [
    ["phone", t("Phone", "الهاتف"), "+962 6 500 0000", t("8 to 15 digits; spaces and + are fine.", "من 8 إلى 15 رقمًا؛ يمكن استخدام المسافات و+.")],
    ["whatsapp", t("WhatsApp", "واتساب"), "+962 79 000 0000", t("8 to 15 digits; spaces and + are fine.", "من 8 إلى 15 رقمًا؛ يمكن استخدام المسافات و+.")],
    ["email", t("Email", "البريد الإلكتروني"), "support@example.com", t("That is not an email address.", "هذا ليس عنوان بريد إلكتروني.")],
  ] as const;
  const chip = "inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold";
  return (
    <Section
      id="support"
      needs={s.fill.value.phone || s.fill.value.whatsapp || s.fill.value.email ? undefined : t("No way to reach support is saved, so a suspended merchant sees none. Write at least one.", "لا توجد طريقة محفوظة للتواصل مع الدعم، فلا يرى التاجر الموقوف متجره أيًّا منها. اكتب واحدة على الأقل.")}
      title={t("Support contact", "التواصل مع الدعم")}
      sub={t("How merchants reach Bastah's team: on the suspended-store page and in the website's contact lines. Leave one empty to hide it.", "كيف يصل التجار إلى فريق بسطة: في صفحة المتجر الموقوف وفي بيانات التواصل على الموقع. اترك أيًّا منها فارغًا لإخفائه.")}
      s={s}
      onSave={() => s.save()}
    >
      {fields.map(([k, label, example, problem]) => (
        <div key={k}>
          <label htmlFor={`support-${k}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
          <input
            id={`support-${k}`}
            dir="ltr"
            type={k === "email" ? "email" : "tel"}
            inputMode={k === "email" ? "email" : "tel"}
            className={field}
            maxLength={k === "email" ? LIMITS.supportEmail : LIMITS.supportNumber}
            placeholder={example}
            value={s.value[k]}
            aria-invalid={bad[k]}
            aria-describedby={bad[k] ? `support-${k}-bad` : undefined}
            onChange={(x) => set({ [k]: x.target.value })}
          />
          {bad[k] && <p id={`support-${k}-bad`} className="mt-1 text-xs text-red-600">{problem}</p>}
        </div>
      ))}
      {/* what the suspended-store page shows with these values */}
      <div className="rounded-xl bg-soft/70 p-3">
        <p className="text-xs font-semibold text-muted">{t("A suspended merchant sees", "يرى التاجر الموقوف متجره")}</p>
        {shown.tel || shown.whatsapp || shown.mailto ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {shown.tel && <span className={`${chip} bg-ink text-onink`}>{t("Call", "اتصال")}&nbsp;<span dir="ltr">{shown.phone}</span></span>}
            {/* WhatsApp's own green #25D366 (a third-party colour, owner 16 Dec 2026) with Dark words: 8.5:1, where white would be 2:1 */}
            {shown.whatsapp && <span className={`${chip} bg-[#25D366] text-fg`}>{t("WhatsApp", "واتساب")}</span>}
            {shown.mailto && <span className={`${chip} ring-1 ring-fg/15`} dir="ltr">{shown.email}</span>}
          </div>
        ) : (
          <p className="mt-1 text-sm">{t("No way to reach support: only “To sort this out, contact Bastah's support team.”", "لا توجد طريقة للتواصل مع الدعم: تظهر فقط عبارة «لحلّ الأمر تواصل مع فريق دعم بسطة.»")}</p>
        )}
      </div>
    </Section>
  );
}

/* The most WhatsApp messages Bastah sends in a day, all stores and accounts together (server/whatsapp.ts counts every
   one), so nobody can spend the WhatsApp credit by asking for code after code. Its setting keeps its first key,
   sms_daily_cap. Past it, a 2-step code goes to the account's email
   instead (server/twoStep.ts). A sample number, not decided. */
function SmsDailyCap({ e, soon }: { e: Entry<"sms_daily_cap">; soon: boolean }) {
  const t = useT();
  const s = useSaver("sms_daily_cap", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [text, setText] = useBox(s, (x) => String(x.perDay));
  const typed = latin(text).trim();
  const n = /^\d{1,6}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= 1 && n <= LIMITS.smsPerDayMax;
  return (
    <Section
      id="whatsapp-messages"
      title={t("WhatsApp messages a day", "رسائل واتساب في اليوم")}
      sub={t(
        "The most WhatsApp messages Bastah sends in a day, for all stores together, so nobody can run up the WhatsApp bill by asking for code after code. Past it, no WhatsApp message goes out that day: a 2-step code goes to the merchant's email instead.",
        "أكثر عدد من رسائل واتساب ترسله بسطة في اليوم لكل المتاجر معًا، حتى لا يستطيع أحد رفع تكلفة واتساب بطلب رمز بعد رمز. بعده لا تُرسل أي رسالة واتساب في ذلك اليوم: يصل رمز التحقق بخطوتين إلى البريد الإلكتروني للتاجر بدلها.",
      )}
      s={s}
      soon={soon}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ perDay: ok ? n : NaN })}
    >
      <div>
        <label htmlFor="sms-per-day" className="mb-1 block text-xs font-semibold text-muted">{t("Most WhatsApp messages in a day", "أكثر عدد من رسائل واتساب في اليوم")}</label>
        <input
          id="sms-per-day"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={6}
          className={`${field} w-32 disabled:cursor-not-allowed disabled:opacity-50`}
          disabled={soon}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "sms-per-day-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="sms-per-day-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${countNum(LIMITS.smsPerDayMax)}.`, `عدد صحيح من 1 إلى ${countNum(LIMITS.smsPerDayMax)}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("A sample value, not decided yet.", "قيمة مبدئية، لم تُحسم بعد.")}</p>
      </div>
    </Section>
  );
}

function TemplateCard({ info, onChange }: { info: Data["template"]; onChange: () => void }) {
  const t = useT();
  const f = useFmt();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reset = async () => {
    const yes = await askConfirm({
      title: t("Back to the original design", "العودة إلى التصميم الأصلي"),
      body: t("New stores will start from Bastah's original design again. Continue?", "ستبدأ المتاجر الجديدة من تصميم بسطة الأصلي مجددًا. متابعة؟"),
    });
    if (!yes) return;
    setBusy(true);
    setErr("");
    const r = await send("/api/diwan/settings/template", "DELETE", { was: info?.version });
    setBusy(false);
    if (!r.ok)
      setErr(
        r.data?.result === "changed"
          ? t("Not done: another staff member saved a newer starter template meanwhile.", "لم يتم ذلك: حفظ أحد أعضاء الفريق قالبًا أساسيًا أحدث في هذه الأثناء.")
          : saveFailWords(t, saveFail(r)),
      );
    onChange();
  };
  return (
    <Fold
      id="starter-template"
      title={t("Starter template", "القالب الأساسي")}
      sub={t("The design every new store begins with. It opens in the store designer, with sample products.", "التصميم الذي يبدأ به كل متجر جديد. يُفتح في مصمّم المتجر مع منتجات تجريبية.")}
      problem={!!err}
    >
      <p className="text-sm">
        {info ? t(`Saved ${f.dateTime(info.updatedAt)}${info.by ? ` by ${info.by}` : ""}.`, `حُفظ ${f.dateTime(info.updatedAt)}${info.by ? ` بواسطة ${info.by}` : ""}.`) : t("Not made yet: new stores start from the original design.", "لم يُعدّ بعد: تبدأ المتاجر الجديدة من التصميم الأصلي.")}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <a href="/design?template=1" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-onink transition hover:bg-deep">
          {t("Edit the starter template", "تعديل القالب الأساسي")}
        </a>
        {info && <Btn kind="ghost" disabled={busy} onClick={reset}>{t("Back to the original design", "العودة إلى التصميم الأصلي")}</Btn>}
        {err && <p role="alert" className="w-full text-sm text-red-600">{err}</p>}
      </div>
    </Fold>
  );
}
