/* The words beside a button to pay for a higher plan (PlanLock.tsx) */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { whyOf } from "./campaignParts";
import { PlanLock } from "./PlanLock";
import { merchantPlan, PLANS_DEFAULT } from "./plans";

const used = { products: 101, pictureBytes: 0, campaignEmails: 0 };

describe("upgrade", () => {
  it("his own plan is never the one to pay for, also once its paid days ended", () => {
    const ended = merchantPlan(PLANS_DEFAULT, { plan: "growth", since: "2026-10-01", paidUntil: "2026-12-20" }, "2026-12-29", 9, used);
    expect([ended.limits, ended.more.products, ended.features.cartReminders]).toEqual([PLANS_DEFAULT.plans.growth, "pro", true]);
  });
  it("the lock card leads to paying for the plan that has it", () => {
    const card = (lang: "ar" | "en") => renderToStaticMarkup(<PlanLock lang={lang} feature="cartReminders" plan="growth" text="KEPT." />);
    expect(card("en")).toMatch(/KEPT\..*plan=growth.*Upgrade<\/a>/);
    expect(card("ar")).toMatch(/KEPT\..*رقِّ باقتك<\/a>/);
  });
  it("a campaign over the month's emails offers what the plan page would", () => {
    const over = { status: 409, data: { result: "plan-limit", asked: 60, left: 50, limit: 100 } };
    const say = (lang: "ar" | "en", pay?: boolean) => whyOf({ why: {} } as Parameters<typeof whyOf>[0], lang, over, pay);
    expect(say("en")).toContain("Pick fewer customers, wait for next month or upgrade. Your draft is saved.");
    expect(say("en", false)).toContain("Pick fewer customers or wait for next month. Your draft is saved.");
    expect(say("ar")).toContain("أو انتظر الشهر القادم، أو رقِّ باقتك. مسودتك محفوظة.");
    expect(say("ar", false)).toContain("أو انتظر الشهر القادم. مسودتك محفوظة.");
  });
});
