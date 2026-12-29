"use client";

import { useState } from "react";
import { LIMITS, okLevels, okSupportEmail, wholeIn, okSupportNumber, type SettingKey, type SupportContact } from "@/components/diwan/platformSettings";
import { replyWithin, supportLinks } from "@/components/platformPublic";
import { latin } from "@/components/digits";
import { typedMoney } from "@/components/records";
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
import { LegalTemplates } from "./LegalTemplates";
import { CampaignLimitsCard } from "./marketingCards";
import { ArrivedReminderCard } from "./orderCards";
import { type Entry, Section, useBox, useSaver } from "./parts";
import { CampaignTracking, CartReminders, CustomDomains, GoogleAnalyticsSetting, InstagramImport, MetaPixelSetting, TwoStepPhone } from "./switchCards";

/* Platform settings (owners): the ways to pay, how merchants reach Bastah support, the policy templates (the text of every automated policy; locked: see LegalTemplates), the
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
};

export default function SettingsPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/settings");
  return (
    <div>
      <PageHead title={t("Platform settings", "إعدادات المنصة")} sub={t("What every store on Bastah starts with and can choose from.", "ما تبدأ به كل المتاجر في بسطة وما تستطيع الاختيار منه.")} />
      <Loaded s={s} skeleton={<SettingsSkeleton />}>
        {(d) => (
          <div className="grid gap-8">
            <FoldGroup title={t("Payments and plans", "الدفع والباقات")}>
              <Payments e={d.settings.payment_methods} />
              {/* the three plans: their prices and limits, the free start and what happens after "paid until" */}
              <PlansCard e={d.settings.plans} />
              {/* the CliQ name the plans and themes are paid to, changed only by an owner with his password */}
              <PlanCliqCard e={d.settings.plan_cliq} legal={d.legal} />
              {/* the sales tax rates merchants registered for sales tax choose for their products, and the standard one */}
              <SalesTaxCard e={d.settings.sales_tax} />
            </FoldGroup>
            <FoldGroup title={t("Stores", "المتاجر")}>
              <TemplateCard info={d.template} onChange={s.reload} />
              <InstagramImport e={d.settings.instagram_import} />
              <CustomDomains e={d.settings.custom_domains} />
              <GoogleAnalyticsSetting e={d.settings.google_analytics} />
              <MetaPixelSetting e={d.settings.meta_pixel} />
              {/* how long an order is out for delivery before the merchant is asked if it arrived */}
              <ArrivedReminderCard e={d.settings.arrived_reminder} />
              {/* the delivered orders each Bastah Card needs, the same for every store */}
              <BastahCards e={d.settings.bastah_card} />
            </FoldGroup>
            <FoldGroup title={t("Marketing", "التسويق")}>
              <CartReminders e={d.settings.cart_reminders} />
              {/* the days between two campaigns of the same store */}
              <CampaignLimitsCard e={d.settings.campaign_limits} />
              <CampaignTracking e={d.settings.campaign_tracking} />
            </FoldGroup>
            <FoldGroup title={t("Merchants' sign-in", "دخول التجار")}>
              <TwoStepPhone e={d.settings.two_step_phone} soon={!d.whatsapp} />
              <SmsDailyCap e={d.settings.sms_daily_cap} soon={!d.whatsapp} />
              <HeardAboutCard e={d.settings.heard_about} />
            </FoldGroup>
            {/* how merchants reach support and how soon it answers */}
            <FoldGroup title={t("Support", "الدعم")}>
              <Support e={d.settings.support_contact} />
              <ReplyTime e={d.settings.support_reply_hours} />
            </FoldGroup>
            <FoldGroup title={t("Legal", "الشؤون القانونية")}>
              <LegalTemplates e={d.settings.store_legal_templates} legal={d.legal} />
              {/* one store file taken down for good (an ID card uploaded by mistake): components/diwan/MediaTakedown.tsx */}
              <MediaTakedown />
            </FoldGroup>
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

/* How soon Bastah's support usually answers a ticket, in hours: the merchant Support page says "We usually reply within N
   hours." (components/platformPublic.ts replyWithin, previewed here with the same words). The server refuses anything
   but a whole number from 1 to 168. */
function ReplyTime({ e }: { e: Entry<"support_reply_hours"> }) {
  const t = useT();
  const s = useSaver("support_reply_hours", e);
  /* the box keeps what is typed (even half written); the saved value changes only on Save */
  const [text, setText] = useBox(s, String);
  const typed = latin(text).trim();
  const n = /^\d{1,3}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= LIMITS.replyHoursMin && n <= LIMITS.replyHoursMax;
  return (
    <Section
      id="reply-time"
      title={t("Support reply time", "مدة الرد على الدعم")}
      sub={t("How soon Bastah's team usually answers a ticket. Merchants see it at the top of their Support page.", "المدة التي يرد خلالها فريق بسطة عادةً على التذكرة. يراها التاجر أعلى صفحة الدعم.")}
      s={s}
      /* a value that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save(ok ? n : NaN)}
    >
      <div>
        <label htmlFor="support-reply-hours" className="mb-1 block text-xs font-semibold text-muted">{t("Hours", "الساعات")}</label>
        <input
          id="support-reply-hours"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "support-reply-hours-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="support-reply-hours-bad" className="mt-1 text-xs text-red-600">{t("A whole number of hours from 1 to 168 (one week).", "عدد ساعات صحيح من 1 إلى 168 (أسبوع).")}</p>}
      </div>
      <div className="rounded-xl bg-soft/70 p-3">
        <p className="text-xs font-semibold text-muted">{t("Merchants see", "يرى التاجر")}</p>
        <p className="mt-1 text-sm" dir="ltr">{replyWithin(ok ? n : s.value, "en")}</p>
        <p className="mt-0.5 text-sm" dir="rtl">{replyWithin(ok ? n : s.value, "ar")}</p>
      </div>
    </Section>
  );
}

/* Sales tax (VAT) rates (owner, 19 Dec 2026; components/reportFacts.ts): the rates a merchant registered for sales tax
   can choose for a product, and the standard one a product has while he chose none. Each order line keeps its rate when
   it is sold, so a change here reaches only lines sold after it. Sample values: the owner confirms them with an
   accountant. */
function SalesTaxCard({ e }: { e: Entry<"sales_tax"> }) {
  const t = useT();
  const s = useSaver("sales_tax", e);
  /* rates are typed as percents ("16, 8, 0"), kept in hundredths of a percent */
  const pct = (bp: number) => String(bp / 100);
  const bpOf = (x: string): number | null => {
    const m = latin(x).trim();
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(m)) return null;
    const bp = Math.round(Number(m) * 100);
    return bp <= 10_000 ? bp : null;
  };
  const asText = (x: typeof s.value) => ({ rates: x.rates.map(pct).join(", "), standard: pct(x.standard) });
  const [typed, setTyped] = useBox(s, asText);
  const parts = typed.rates.split(/[,،]/).map((x) => x.trim()).filter(Boolean);
  const rates = parts.map(bpOf);
  const ratesBad = !parts.length || parts.length > LIMITS.taxRates || rates.some((r) => r === null) || new Set(rates).size !== rates.length;
  const standard = bpOf(typed.standard);
  const standardBad = standard === null || (!ratesBad && !rates.includes(standard));
  return (
    <Section
      id="sales-tax"
      title={t("Sales tax (VAT) rates", "نسب ضريبة المبيعات")}
      sub={t(
        "Only stores registered for sales tax (a tax number in their invoice settings) use these. Prices include the tax. Each product can have one of the rates; a product with none chosen has the standard rate. An order line keeps its rate when it is sold, so a change here only reaches what is sold after it.",
        "تستخدمها فقط المتاجر المسجّلة في ضريبة المبيعات (رقم ضريبي في إعدادات فواتيرها). الأسعار شاملة الضريبة. لكل منتج نسبة من هذه النسب، والمنتج الذي لم تُختر له نسبة يأخذ النسبة الأساسية. يحفظ كل سطر في الطلب نسبته عند البيع، فلا يصل التغيير هنا إلا إلى ما يُباع بعده.",
      )}
      s={s}
      /* a value that fails the rules is still sent, so the server refuses it and the card says so */
      onSave={() => void s.save({ rates: rates.map((r) => r ?? NaN), standard: standard ?? NaN })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sales-tax-rates" className="mb-1 block text-xs font-semibold text-muted">{t("Rates (%), separated by commas", "النسب (%)، تفصل بينها فواصل")}</label>
          <input
            id="sales-tax-rates"
            dir="ltr"
            type="text"
            inputMode="decimal"
            maxLength={80}
            className={`${field} w-full`}
            value={typed.rates}
            aria-invalid={ratesBad}
            aria-describedby={ratesBad ? "sales-tax-rates-bad" : undefined}
            onChange={(x) => setTyped((o) => ({ ...o, rates: latin(x.target.value) }))}
          />
          {ratesBad && <p id="sales-tax-rates-bad" className="mt-1 text-xs text-red-600">{t(`1 to ${LIMITS.taxRates} different percents from 0 to 100, up to two decimals.`, `من 1 إلى ${LIMITS.taxRates} نسبة مختلفة من 0 إلى 100، حتى منزلتين عشريتين.`)}</p>}
        </div>
        <div>
          <label htmlFor="sales-tax-standard" className="mb-1 block text-xs font-semibold text-muted">{t("Standard rate (%)", "النسبة الأساسية (%)")}</label>
          <input
            id="sales-tax-standard"
            dir="ltr"
            type="text"
            inputMode="decimal"
            className={`${field} w-32`}
            value={typed.standard}
            aria-invalid={standardBad}
            aria-describedby={standardBad ? "sales-tax-standard-bad" : undefined}
            onChange={(x) => setTyped((o) => ({ ...o, standard: typedMoney(x.target.value, 2) }))}
          />
          {standardBad && <p id="sales-tax-standard-bad" className="mt-1 text-xs text-red-600">{t("One of the rates above.", "إحدى النسب أعلاه.")}</p>}
        </div>
      </div>
      <p className="text-xs text-muted">{t("Sample rates (16% standard): confirm them with an accountant.", "نسب للتجربة (16% أساسية): تأكد منها مع محاسب.")}</p>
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

/* The «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" pop-up a new merchant gets once after he is signed in
   (components/HeardAbout.tsx, owner 15 Dec 2026): the choices he can tap (each keeps its id, so answers stay counted
   under it when its words change; a removed choice's answers still count on the Funnel page, by id). «أخرى» / "Other",
   with his own short line, is always last. The answers: Funnel page, and each store's page. */
function HeardAboutCard({ e }: { e: Entry<"heard_about"> }) {
  const t = useT();
  const s = useSaver("heard_about", e);
  const v = s.value;
  const name = t("“How did you hear about Bastah?”", "«كيف سمعت عن بسطة؟»");
  const set = (part: Partial<typeof v>) => s.setValue({ ...v, ...part });
  /* a new choice gets an id of its own now; empty rows are left out when saved */
  const add = () => set({ choices: [...v.choices, { id: `c-${Date.now().toString(36)}`, en: "", ar: "" }] });
  const save = () => void s.save({ ...v, choices: v.choices.filter((c) => c.en.trim() || c.ar.trim()) });
  return (
    <Section
      id="heard-about"
      title={name}
      sub={t(
        "A short question a new merchant gets once, right after signing in, before the 2-step sign-in ask. One tap answers, and he can skip it. Accounts made before it are never asked. The answers are on the Funnel page and each store's page.",
        "سؤال قصير يظهر للتاجر الجديد مرة واحدة بعد تسجيل دخوله، قبل طلب التحقق بخطوتين. يجيب بلمسة واحدة ويستطيع تخطيه. لا يُسأل أصحاب الحسابات الأقدم منه. الإجابات في صفحة مراحل البدء وفي صفحة كل متجر.",
      )}
      s={s}
      onSave={save}
    >
      <div>
        <p className="mb-1 text-xs text-muted">{t("The choices, in order (English, Arabic)", "الخيارات بالترتيب (إنجليزي، عربي)")}</p>
        <div className="space-y-2">
          {v.choices.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2">
              <input aria-label={`${t("Choice", "خيار")} ${i + 1} (${t("English", "إنجليزي")})`} dir="ltr" className={field} maxLength={LIMITS.heardChoice} value={c.en} onChange={(x) => set({ choices: v.choices.map((y, j) => (j === i ? { ...y, en: x.target.value } : y)) })} />
              <input aria-label={`${t("Choice", "خيار")} ${i + 1} (${t("Arabic", "عربي")})`} dir="rtl" className={field} maxLength={LIMITS.heardChoice} value={c.ar} onChange={(x) => set({ choices: v.choices.map((y, j) => (j === i ? { ...y, ar: x.target.value } : y)) })} />
              {v.choices.length > 1 && (
                <button type="button" onClick={() => set({ choices: v.choices.filter((_, j) => j !== i) })} className="shrink-0 text-sm text-red-600 hover:underline">
                  {t("Remove", "حذف")}
                </button>
              )}
            </div>
          ))}
          {v.choices.length < LIMITS.heardChoices && (
            <button type="button" onClick={add} className="text-sm font-semibold text-primary hover:underline">
              {t("+ Add a choice", "+ إضافة خيار")}
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted">{t("“Other” is always last in the list, with a line for the merchant's own words. What they write is on the Funnel page.", "«أخرى» دائمًا في آخر القائمة، مع سطر يكتب فيه التاجر ما يريد. ما يكتبونه في صفحة مراحل البدء.")}</p>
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

/* The delivered orders each Bastah Card needs, the same for every store
   (owner, 14 Dec 2026) */
function BastahCards({ e }: { e: Entry<"bastah_card"> }) {
  const t = useT();
  const s = useSaver("bastah_card", e);
  const asText = (v: typeof e.value) => ({ silver: String(v.silver), gold: String(v.gold), black: String(v.black) });
  const [text, setText] = useBox(s, asText);
  const silver = wholeIn(text.silver, 1, LIMITS.levelMax);
  const gold = wholeIn(text.gold, 1, LIMITS.levelMax);
  const black = wholeIn(text.black, 1, LIMITS.levelMax);
  const levelsOk = silver !== null && gold !== null && black !== null && okLevels(silver, gold, black);
  const box = (k: keyof typeof text, label: string, bad: boolean, hint: string) => (
    <div>
      <label htmlFor={`card-${k}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
      <input
        id={`card-${k}`}
        dir="ltr"
        type="text"
        inputMode="numeric"
        maxLength={6}
        className={`${field} w-32`}
        value={text[k]}
        aria-invalid={bad}
        onChange={(x) => setText((o) => ({ ...o, [k]: latin(x.target.value) }))}
      />
      {bad && <p className="mt-1 text-xs text-red-600">{hint}</p>}
    </div>
  );
  return (
    <Section
      id="bastah-cards"
      title={t("Bastah Cards", "بطاقات بسطة")}
      sub={t(
        "The delivered orders each Bastah Card needs, the same for every store.",
        "الطلبات المُسلَّمة التي تحتاجها كل بطاقة من بطاقات بسطة، وهي واحدة لكل المتاجر.",
      )}
      s={s}
      /* numbers that fail the rules are still sent (NaN goes as null), so the server refuses them and the card says so */
      onSave={() => void s.save(levelsOk ? { silver, gold, black } : { silver: NaN, gold: NaN, black: NaN })}
    >
      <div className="flex flex-wrap gap-4">
        {box("silver", t("Silver card at", "البطاقة الفضية عند"), silver === null || !levelsOk, t("Silver below Gold below Royal.", "الفضية قبل الذهبية قبل الملكية."))}
        {box("gold", t("Gold card at", "البطاقة الذهبية عند"), gold === null, t("A whole number of orders.", "عدد طلبات صحيح."))}
        {box("black", t("Royal card at", "البطاقة الملكية عند"), black === null, t("A whole number of orders.", "عدد طلبات صحيح."))}
      </div>
      <p className="text-xs text-muted">
        {t(
          "The Purple card is the start. Perks soon.",
          "البطاقة البنفسجية هي البداية. مزايا قريبًا.",
        )}
      </p>
    </Section>
  );
}
