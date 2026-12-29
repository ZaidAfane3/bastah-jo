/* The words beside a button to pay for a plan (PlanLock.tsx payKind): when the plan that has it is his own, and only its paid
   time ended (Diwan's "overdue" setting on "basic"), they say renew, as the button does, never upgrade */
import { readdirSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { whyOf } from "./campaignParts";
import { orPay, payKind, payWord, PlanLock, planLockWords } from "./PlanLock";
import { merchantPlan, PLANS_DEFAULT, type MerchantPlan } from "./plans";

const his = vi.hoisted(() => ({ plan: null as unknown }));
vi.mock("./planClient", async (real) => ({ ...(await real<object>()), usePlan: () => his.plan }));

const today = "2026-12-29";
const used = { products: 101, pictureBytes: 0, campaignEmails: 0 };
const planOf = (plan: "basic" | "growth" | "pro", paidUntil: string): MerchantPlan =>
  merchantPlan({ ...PLANS_DEFAULT, overdue: "basic" }, { plan, since: "2026-10-01", paidUntil, planDay: null } as unknown as Parameters<typeof merchantPlan>[1], today, 9, used);
const ended = planOf("growth", "2026-12-20");
const basic = planOf("basic", "2027-01-20");
const pro = planOf("pro", "2027-01-20");

beforeEach(() => void (his.plan = null));

describe("renew or upgrade", () => {
  it("is renew for his own plan, upgrade for a higher one, and nothing where no plan has more", () => {
    expect(ended.active).toBe("basic");
    expect(payKind(ended.more.products, ended.plan)).toBe("renew");
    expect(payKind(ended.from.cartReminders, ended.plan)).toBe("renew");
    expect(payKind(basic.more.products, basic.plan)).toBe("upgrade");
    expect(payKind(pro.more.products, pro.plan)).toBeNull();
    expect(payWord("en", "growth", "growth")).toBe("Renew");
    expect(payWord("ar", "growth", "basic")).toBe(planLockWords.ar.upgrade);
  });
  it("the end of a sentence says the same as the button", () => {
    expect([orPay("en", "renew"), orPay("en", "upgrade"), orPay("en", null)]).toEqual([" or renew your plan", " or upgrade", ""]);
    expect([orPay("ar", "renew"), orPay("ar", "upgrade"), orPay("ar", null)]).toEqual([" أو جدّد باقتك", " أو رقِّ باقتك", ""]);
  });
  it("the lock card says his paid time ended, with the words for it in place of the others", () => {
    const card = (lang: "ar" | "en") => renderToStaticMarkup(<PlanLock lang={lang} feature="cartReminders" plan="growth" text="WHEN-UPGRADED" renewText="KEPT." />);
    his.plan = ended;
    expect(card("en")).toContain(`KEPT. ${planLockWords.en.ended.replace("'", "&#x27;")}`);
    expect(card("ar")).toContain(`KEPT. ${planLockWords.ar.ended}`);
    expect(card("en")).not.toContain("WHEN-UPGRADED");
    expect(card("en")).toContain("Renew</a>");
    his.plan = basic;
    expect(card("en")).toContain("WHEN-UPGRADED");
    expect(card("en")).not.toContain("KEPT.");
    expect(card("en")).toContain("Upgrade</a>");
  });
  it("a campaign over the month's emails offers what the plan page would", () => {
    const over = { status: 409, data: { result: "plan-limit", asked: 60, left: 50, limit: 100 } };
    const say = (lang: "ar" | "en", pay?: "renew" | "upgrade" | null) => whyOf({ why: {} } as Parameters<typeof whyOf>[0], lang, over, pay);
    expect(say("en", "renew")).toContain("Pick fewer customers, wait for next month or renew your plan. Your draft is saved.");
    expect(say("en")).toContain("Pick fewer customers, wait for next month or upgrade. Your draft is saved.");
    expect(say("en", null)).toContain("Pick fewer customers or wait for next month. Your draft is saved.");
    expect(say("ar", "renew")).toContain("أو انتظر الشهر القادم، أو جدّد باقتك. مسودتك محفوظة.");
    expect(say("ar", "upgrade")).toContain("أو انتظر الشهر القادم، أو رقِّ باقتك. مسودتك محفوظة.");
    expect(say("ar", null)).toContain("أو انتظر الشهر القادم. مسودتك محفوظة.");
  });
  it("no page of his tells him to upgrade without the words for renewing beside it", () => {
    const pages = readdirSync("components").filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
    const lost = pages.filter((f) => {
      const code = readFileSync(`components/${f}`, "utf8");
      return /رقِّ باقتك|مع الترقية|Upgrade your plan|(or|you) upgrade/.test(code) && !/payKind|renewText/.test(code);
    });
    expect(lost).toEqual([]);
    /* the app's own page: "Your plan doesn't have this yet" is not true of his own plan */
    expect(readFileSync("components/ConnectApp.tsx", "utf8")).toMatch(/text=\{w\.lock\} renewText=\{w\.lockEnded\}/);
  });
});
