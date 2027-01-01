"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { arCount, countNum, spanText } from "./arCount";
import { type Lang } from "./content";
import { dkBtn, TextLink } from "./dash/Button";
import { PlanCardShape } from "./DashSkeleton";
import { Skeleton } from "./Skeleton";
import { PAYMENTS_PAGE } from "./paidToBastah";
import { payPlanHref } from "./planPay";
import { PLAN_NAMES, planPhrase, type MerchantPlan } from "./plans";
import { refreshPlan, usePlan, usePlanFailed } from "./planClient";
import { onServer } from "./merchantApi";
import { useDemo } from "./demoSandbox";
import { dateText } from "./jordanTime";
import { jodText } from "./moneyText";
import { Jod } from "./Jod";
import { PLAN_ICON, StatusGlyph } from "./payLook";

/* «باقتك» / "Your plan" (owner, 22 Dec 2026): in Settings, his plan, its price, how long it is paid and what he used of
   its limits; on the free start, how many of his free orders are used. "Renew" and "Upgrade"
   open the payment page with the plan picked (components/PayPlan.tsx). A first plan is picked on the plans page, whose
   buttons lead there too (owner, 28 Dec 2026: a plan is paid for, never asked for with a ticket). The same file has the home
   page's calm notice. */

const words = {
  en: {
    title: "Your plan",
    month: "/ month",
    since: "Since",
    until: "Paid until",
    noDate: "No date set yet",
    next: (plan: string, from: string, until: string) => `Your next plan is paid: ${plan} starts on ${from} and is paid until ${until}.`,
    ending: (last: string) => `It is paid until the end of ${last}. If it isn't renewed by then, your store closes: customers can't open it until you renew.`,
    closedTitle: "Your store is closed because your plan ended",
    closed: "Customers can't open it until you renew your plan. Your orders, products, design and reports stay open to you.",
    endingTitle: (left: number) => (left === 0 ? "Your plan ends today" : left === 1 ? "Your plan ends tomorrow" : `Your plan ends in ${left} days`),
    free: "Free period",
    freeUsed: (n: number, of: number) => `${countNum(n)} of ${countNum(of)} free ${of === 1 ? "order" : "orders"} used`,
    freeLine: (price: string) => `Your first orders are free. After that, plans start from ${price} a month.`,
    freeDone: (price: string, until: string) => `Choose a plan by ${until}, from ${price} a month. Your store keeps selling until then; after that, new orders pause.`,
    freePaused: (price: string) => `Your customers still see your store, but they can't place new orders. Choose a plan, from ${price} a month, and orders start again. Your orders, products, design and reports stay open to you.`,
    pausedTitle: "New orders are paused",
    products: "Products",
    pictures: "Pictures",
    emails: "Campaign emails this month",
    noEmails: "Not in your plan",
    over: "You have more than your plan holds. Nothing is deleted; you can't add more until there is room.",
    full: "You've reached your plan's limit.",
    renew: "Renew",
    upgrade: "Upgrade",
    see: "See the plans",
    payments: "Payments to Bastah",
    of: (a: string, b: string) => `${a} of ${b}`,
    freeTitle: "Your free orders are used",
    /* his transfer waits for staff: the words of the emails that say it (server/emailWords.ts pausedCheckingEmail,
       planClosedEmail), and what it means for his store meanwhile */
    checkingTitle: "We're checking your transfer",
    checking: "We received your payment and are checking it.",
    checkingOpen: "Your store stays open.",
    checkingFree: (until: string) => `If we haven't confirmed it by ${until}, new orders in your store pause until we do.`,
    checkingPaused: "New orders in your store are paused until it is confirmed, then they start again by themselves.",
    checkingHeld: "Your store stays open. Your plan's last paid day has passed, so if we can't confirm the payment, your store closes.",
    checkingClosed: "Your plan ended, so your store is closed to customers. It can open again as soon as the payment is confirmed.",
    noNeed: "There's no need to send the money again.",
    openPay: "Open the payment page",
    failed: "Your plan couldn't be loaded. Check your connection and try again.",
    retry: "Try again",
  },
  ar: {
    title: "باقتك",
    month: "/ شهريًا",
    since: "منذ",
    until: "مدفوعة حتى",
    noDate: "لم يُحدد تاريخ بعد",
    next: (plan: string, from: string, until: string) => `باقتك التالية مدفوعة: تبدأ ${plan} في ${from}، وهي مدفوعة حتى ${until}.`,
    ending: (last: string) => `مدفوعة حتى نهاية يوم ${last}. إن لم تُجدَّد قبل ذلك يُغلق متجرك، ولا يستطيع العملاء فتحه حتى تجدّدها.`,
    closedTitle: "متجرك مغلق لأن باقتك انتهت",
    closed: "لا يستطيع العملاء فتحه حتى تجدّد باقتك. تبقى طلباتك ومنتجاتك وتصميمك وتقاريرك مفتوحة لك.",
    endingTitle: (left: number) => (left === 0 ? "تنتهي باقتك اليوم" : left === 1 ? "تنتهي باقتك غدًا" : `تنتهي باقتك بعد ${spanText(left, "day", "ar")}`),
    free: "الفترة المجانية",
    freeUsed: (n: number, of: number) => `استخدمت ${countNum(n)} من ${arCount(of, { one: "طلب مجاني واحد", two: "طلبين مجانيين", few: "طلبات مجانية", many: "طلبًا مجانيًا" })}`,
    freeLine: (price: string) => `أول طلباتك مجانية. بعدها تبدأ الباقات من ${price} في الشهر.`,
    freeDone: (price: string, until: string) => `اختر باقة قبل ${until}، من ${price} في الشهر. يبيع متجرك كالمعتاد حتى ذلك الحين، ثم تتوقف الطلبات الجديدة مؤقتًا.`,
    freePaused: (price: string) => `ما زال عملاؤك يرون متجرك، لكن لا يمكنهم إرسال طلبات جديدة. اختر باقة، من ${price} في الشهر، لتعود الطلبات. تبقى طلباتك ومنتجاتك وتصميمك وتقاريرك متاحة لك.`,
    pausedTitle: "الطلبات الجديدة متوقفة مؤقتًا",
    products: "المنتجات",
    pictures: "الصور",
    emails: "رسائل الحملات هذا الشهر",
    noEmails: "ليست ضمن باقتك",
    over: "لديك أكثر مما تسعه باقتك. لا يُحذف شيء، لكن لا يمكنك إضافة المزيد حتى تتوفر مساحة.",
    full: "وصلت إلى حد باقتك.",
    renew: "جدّد",
    upgrade: "رقِّ باقتك",
    see: "شاهد الباقات",
    payments: "دفعاتك لبسطة",
    of: (a: string, b: string) => `${a} من ${b}`,
    freeTitle: "استخدمت طلباتك المجانية",
    checkingTitle: "نتحقق من تحويلك",
    checking: "وصلتنا دفعتك ونتحقق منها الآن.",
    checkingOpen: "يبقى متجرك مفتوحًا.",
    checkingFree: (until: string) => `إن لم نؤكدها قبل ${until}، تتوقف الطلبات الجديدة في متجرك مؤقتًا حتى نؤكدها.`,
    checkingPaused: "الطلبات الجديدة في متجرك متوقفة مؤقتًا حتى نؤكدها، ثم تعود وحدها.",
    checkingHeld: "يبقى متجرك مفتوحًا. انقضى آخر يوم مدفوع من باقتك، فإن لم نتمكن من تأكيد الدفعة يُغلق متجرك.",
    checkingClosed: "انتهت باقتك، فمتجرك مغلق أمام العملاء. يمكن أن يُفتح من جديد فور تأكيد الدفعة.",
    noNeed: "لا داعي لإرسال المبلغ مرة أخرى.",
    openPay: "افتح صفحة الدفع",
    failed: "تعذّر تحميل باقتك. تحقق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
  },
};

/* the free start's line: the days left (their end in Jordan time), or that new orders are paused */
const freeText = (w: (typeof words)["en"], free: NonNullable<MerchantPlan["free"]>, from: number, lang: Lang) =>
  free.paused
    ? w.freePaused(jodText(from, lang))
    : free.done && free.endsAt
      ? w.freeDone(jodText(from, lang), dateText(free.endsAt, lang, "weekdayDayMonthTime"))
      : w.freeLine(jodText(from, lang));

type PlanText = { title: string; text: string; button: string; href: string };

/** His plan ends soon, or ended: a title, what happens next, and the button to pay. Said the same on the home page, in
    Settings, in the pop-up (PlanEndPopup.tsx) and wherever he would open his closed store (StoreStatus.tsx). Null: neither,
    or a transfer of his is being checked (checkingText). */
export function renewText(p: MerchantPlan | null, lang: Lang): PlanText | null {
  const r = p?.renewal;
  if (!p || !r || p.checking) return null;
  const w = words[lang];
  const pay = { button: w.renew, href: payPlanHref(p.plan) };
  if (r.state === "ending") return { ...pay, title: w.endingTitle(r.left), text: w.ending(dateText(p.paidUntil ?? "", lang, "weekdayDayMonth")) };
  return { ...pay, title: w.closedTitle, text: w.closed };
}

/** His transfer waits for staff: said in place of everything that asks him to pay, or he could pay twice; with what it
    means for his store meanwhile (his days to choose a plan run on while it waits, server/freeStart.ts; nothing, of one
    customers can't open anyway: not opened yet, or closed by him), and the button to the transfer */
function checkingText(p: MerchantPlan, lang: Lang): PlanText | null {
  if (!p.checking) return null;
  const w = words[lang];
  const store = p.renewal?.state === "closed" ? w.checkingClosed : p.free?.paused ? w.checkingPaused : !p.live ? "" : p.renewal?.state === "held" ? w.checkingHeld
    : p.free?.done && p.free.endsAt ? w.checkingFree(dateText(p.free.endsAt, lang, "weekdayDayMonthTime")) : w.checkingOpen;
  return { title: w.checkingTitle, text: [w.checking, store, w.noNeed].filter(Boolean).join(" "), button: w.openPay, href: payPlanHref() };
}

/** What he is told about his plan now: his transfer is being checked, or it ends soon or ended. Null: nothing. */
const planText = (p: MerchantPlan | null, lang: Lang): PlanText | null => p && (checkingText(p, lang) ?? renewText(p, lang));

/** The same, only while his store is closed because its plan ended */
export const endedText = (p: MerchantPlan | null, lang: Lang) => (p?.renewal?.state === "closed" ? planText(p, lang) : null);

/** A size in MB, or GB from a thousand up (1 MB is a million bytes, as components/mediaRules.ts counts) */
const roomText = (bytes: number): string =>
  /* kept left to right inside an Arabic line, so "3 GB" never reads "GB 3" */
  `\u2066${bytes >= 1_000_000_000 ? `${countNum(Math.round(bytes / 100_000_000) / 10)} GB` : `${countNum(bytes > 0 && bytes < 1_000_000 ? 1 : Math.round(bytes / 1_000_000))} MB`}\u2069`;

function Usage({ label, used, limit, text, note }: { label: string; used: number; limit: number; text: string; note?: string }) {
  const id = useId();
  const share = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
        <span id={id} className="font-semibold">{label}</span>
        <span className="tabular-nums text-muted">{text}</span>
      </div>
      {limit > 0 && (
        <div role="meter" aria-labelledby={id} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} aria-valuetext={text} className="h-2 overflow-hidden rounded-full bg-silver">
          <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${share}%`, minWidth: used > 0 ? 8 : 0 }} />
        </div>
      )}
      {note && <p className="mt-1.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

export { PLAN_ICON };

/* what his button pays for: renewing, or the next plan up; the transfer being checked, while one is; nothing on the free
   start, where he picks one on the plans page, or while the next plan he paid for waits */
function mainPay(p: MerchantPlan, lang: Lang): { button: string; href: string } | null {
  if (p.checking) return checkingText(p, lang);
  if (p.free || p.next) return null;
  if (p.renewal) return renewText(p, lang);
  const more = p.more.products ?? p.more.pictureMb ?? p.more.campaignEmails;
  return more ? { button: words[lang].upgrade, href: payPlanHref(more) } : null;
}

/** The page with the plans, where each one has its own button (components/site/pricing.tsx). It opens in this same tab: its
    buttons come back to the payment page, which in a new tab would say Bastah is open in another one (oneTab.ts). Something
    typed here and not saved is asked about first (leaveWatch.ts). `compare`: at its table that compares them. */
export function PlansLink({ lang, className, compare = false, children }: { lang: Lang; className: string; compare?: boolean; children: React.ReactNode }) {
  return (
    <a href={`${lang === "en" ? "/en/pricing" : "/pricing"}${compare ? "#compare" : ""}`} className={className}>
      {children}
    </a>
  );
}

const SeePlans = ({ lang, main }: { lang: Lang; main: boolean }) => (
  <PlansLink lang={lang} className={dkBtn(main ? "ink" : "ghost")}>
    {words[lang].see}
  </PlansLink>
);

export function PlanCard({ lang, className }: { lang: Lang; className: string }) {
  const w = words[lang];
  const p = usePlan(true);
  const failed = usePlanFailed();
  const [retrying, setRetrying] = useState(false);
  const demo = useDemo();
  /* without an account there is no plan to show */
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(demo || onServer()), [demo]);
  if (!shown) return null;
  const date = (d: string) => dateText(d, lang, "day");
  const pay = p ? mainPay(p, lang) : null;
  const said = planText(p, lang);
  const noteOf = (used: number, limit: number) => (used > limit ? w.over : used === limit ? w.full : undefined);
  return (
    <section id="plan" aria-labelledby="plan-title" className={`${className} scroll-mt-24`}>
      <h2 id="plan-title" className="mb-5 flex items-center gap-3 text-[17px] !font-bold">
        {PLAN_ICON}
        {w.title}
      </h2>
      {!p && failed ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted">{w.failed}</span>
          <button type="button" disabled={retrying} onClick={() => (setRetrying(true), void refreshPlan().finally(() => setRetrying(false)))} className={dkBtn("ghost")}>
            {w.retry}
          </button>
        </div>
      ) : !p ? (
        <>
          <Skeleton className="h-28 w-full rounded-[14px] max-md:hidden" />
          {/* on a phone: the shape of what comes, so the fields under it stay where they are */}
          <div className="md:hidden">
            <PlanCardShape />
          </div>
        </>
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-[22px] font-bold leading-tight">{p.free ? w.free : PLAN_NAMES[p.plan][lang]}</p>
              {p.free ? (
                <p className="mt-1 text-sm font-semibold tabular-nums">{w.freeUsed(p.free.used, p.free.total)}</p>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  <Jod n={p.price} lang={lang} curAs="span" numAs="span" numClass="font-semibold tabular-nums text-fg" /> {w.month}
                </p>
              )}
            </div>
            {!p.free && (
              <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-[13px]">
                {p.since && (
                  <>
                    <dt className="text-muted">{w.since}</dt>
                    <dd className="font-semibold">{date(p.since)}</dd>
                  </>
                )}
                <dt className="text-muted">{w.until}</dt>
                <dd className="font-semibold">{p.paidUntil ? date(p.paidUntil) : w.noDate}</dd>
              </dl>
            )}
          </div>
          {p.free && !p.checking ? (
            p.free.done ? (
              <p role="status" className="rounded-[14px] bg-dk-warn-tint px-3.5 py-3 text-[13px] leading-relaxed text-fg">
                {p.free.paused && <b className="block">{w.pausedTitle}</b>}
                {freeText(w, p.free, p.fromPrice, lang)}
              </p>
            ) : (
              <p className="text-[13px] leading-relaxed text-muted">{freeText(w, p.free, p.fromPrice, lang)}</p>
            )
          ) : (
            said && (
              <p role="status" className="flex gap-2.5 rounded-[14px] bg-dk-warn-tint px-3.5 py-3 text-[13px] leading-relaxed text-fg">
                {p.checking && <StatusGlyph is="waiting" size={18} className="mt-0.5 text-dk-warn" />}
                <span className="min-w-0">
                  <b className="block">{said.title}</b>
                  {said.text}
                </span>
              </p>
            )
          )}
          {p.next && <p className="text-[13px] leading-relaxed text-muted">{w.next(planPhrase(p.next.plan, lang), date(p.next.from), date(p.next.until))}</p>}
          <div className="grid gap-4">
            <Usage label={w.products} used={p.used.products} limit={p.limits.products} text={w.of(countNum(p.used.products), countNum(p.limits.products))} note={noteOf(p.used.products, p.limits.products)} />
            <Usage label={w.pictures} used={p.used.pictureBytes} limit={p.pictureBytes} text={w.of(roomText(p.used.pictureBytes), roomText(p.pictureBytes))} note={noteOf(p.used.pictureBytes, p.pictureBytes)} />
            <Usage
              label={w.emails}
              used={p.used.campaignEmails}
              limit={p.limits.campaignEmails}
              text={p.limits.campaignEmails ? w.of(countNum(p.used.campaignEmails), countNum(p.limits.campaignEmails)) : w.noEmails}
              note={p.limits.campaignEmails && p.used.campaignEmails >= p.limits.campaignEmails ? w.full : undefined}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {pay && (
              <Link href={pay.href} className={dkBtn("ink")}>
                {pay.button}
              </Link>
            )}
            <SeePlans lang={lang} main={!!p.free && !p.checking} />
            <TextLink href={PAYMENTS_PAGE}>{w.payments}</TextLink>
          </div>
        </div>
      )}
    </section>
  );
}

/** The home page's line about his plan: how many free orders he used; then, calmly, how long he has to choose a plan, that
    new orders are paused, or that his plan ends soon, or that it ended and his store is closed. It stays until a plan or a
    payment is recorded. While a transfer of his waits for staff it says that it is being checked, never to pay. */
export function PlanNotice({ lang }: { lang: Lang }) {
  const w = words[lang];
  const p = usePlan();
  if (!p || (!p.free && !p.renewal && !p.checking)) return null;
  const free = p.checking ? null : p.free;
  const said = planText(p, lang);
  if (free && !free.done)
    return (
      <Link href="/settings#plan" className="inline-flex items-center gap-2 rounded-full border border-dk-line bg-card px-3.5 py-2 max-md:min-h-[44px] text-[12.5px] font-semibold tabular-nums hover:border-fg/30">
        {PLAN_ICON}
        {w.freeUsed(free.used, free.total)}
      </Link>
    );
  return (
    <section role="status" aria-labelledby="plan-notice" className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-[18px] border border-dk-line bg-card p-5">
      <div className="flex min-w-0 flex-1 basis-[260px] items-start gap-3.5">
        <span className="mt-0.5">{PLAN_ICON}</span>
        <div className="min-w-0">
          <h2 id="plan-notice" className="text-base font-bold">{free ? (free.paused ? w.pausedTitle : w.freeTitle) : said?.title}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">{free ? freeText(w, free, p.fromPrice, lang) : said?.text}</p>
        </div>
      </div>
      {free ? (
        <SeePlans lang={lang} main />
      ) : (
        said && (
          <Link href={said.href} className={dkBtn("ink")}>
            {said.button}
          </Link>
        )
      )}
    </section>
  );
}
