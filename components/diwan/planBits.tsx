"use client";

import { spanText } from "../arCount";
import { noExtraDays, PLAN_NAMES, type FreeStart, type MerchantPlan, type PlanId, type PlanState } from "../plans";
import { type useFmt, type useT } from "./ui";

/* What Diwan's pages say of a store's plan (components/plans.ts): the Plans page, the Stores list, a store's page. */

export const PLAN_STATE_WORDS: Record<PlanState, { en: string; ar: string }> = {
  free: { en: "Free start", ar: "بداية مجانية" },
  choosing: { en: "Choosing a plan", ar: "يختار باقة" },
  paused: { en: "Orders paused", ar: "الطلبات متوقفة" },
  ...PLAN_NAMES,
  ending: { en: "Ending soon", ar: "تنتهي قريبًا" },
  closed: { en: "Closed, plan ended", ar: "مغلقة، انتهت باقتها" },
};

type T = ReturnType<typeof useT>;

/** How long until a moment, short: "2 days left", «بقي يومان», "5 hours left" */
export function timeLeftText(t: T, iso: string | null): string {
  if (!iso) return t("Not started", "لم تبدأ");
  const hours = Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 3_600_000));
  const n = hours >= 24 ? Math.floor(hours / 24) : hours;
  const unit = hours >= 24 ? "day" : "hour";
  return t(`${spanText(n, unit, "en")} left`, `${unit === "hour" && n <= 2 ? "بقيت" : "بقي"} ${spanText(n, unit, "ar", { subject: true })}`);
}

/** Why a store can't be given free days, in a line under the action (components/plans.ts noExtraDays), or null when it can */
export function noDaysText(t: T, p: Pick<MerchantPlan, "free" | "paidUntil">): string | null {
  const why = noExtraDays({ given: !p.free, paidUntil: p.paidUntil, freeEndsAt: p.free?.endsAt ?? null });
  if (why === "no-date") return t("Its plan has no last day to move.", "لا يوجد آخر يوم لباقته لتأجيله.");
  if (why === "not-started") return t("It still has free orders. Its days to choose a plan haven't started.", "ما زالت لديه طلبات مجانية. لم تبدأ أيام اختيار الباقة بعد.");
  return null;
}

/** A store's plan in one line: its name, or where it is on the free start with the free orders it used */
export function planLine(t: T, f: ReturnType<typeof useFmt>, plan: PlanId | null, free: FreeStart | null): string {
  if (plan) return t(PLAN_NAMES[plan].en, PLAN_NAMES[plan].ar);
  const state = free?.paused ? PLAN_STATE_WORDS.paused : free?.done ? null : PLAN_STATE_WORDS.free;
  const where = state ? t(state.en, state.ar) : timeLeftText(t, free?.endsAt ?? null);
  if (!free) return where;
  return `${where}${t(", ", "، ")}${t(`${f.num(free.used)} of ${f.num(free.total)} free orders`, `${f.num(free.used)} من ${f.count(free.total, ["order", "orders"], { one: "طلب مجاني واحد", two: "طلبين مجانيين", few: "طلبات مجانية", many: "طلبًا مجانيًا" })}`)}`;
}
