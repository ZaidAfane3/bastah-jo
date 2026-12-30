/* What a merchant pays Bastah and what happens when his plan ends, said the same way wherever he reads it before he signs
   up: the FAQ and pricing pages, the terms, and the facts AI apps read (public/llms.txt). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCS } from "./legalContent";
import { planClosed } from "./plans";
import { SKILL_GUIDE } from "./skillGuide";
import { FAQ_ITEMS } from "./site/faqContent";
import { PRICING_FAQ } from "./site/pricingContent";
import { PLAN_END_Q, PLAN_PAY_Q } from "./site/questions";

const all = (kind: "terms" | "privacy", lang: "en" | "ar") => JSON.stringify(LEGAL_DOCS[kind].sections.map((s) => [s.title[lang], s.body.map((b) => ("list" in b ? b.list.map((x) => x[lang]) : b[lang]))]));

describe("what a merchant pays Bastah", () => {
  it("a plan that ends closes the store, and the FAQ, the pricing page, the terms and llms.txt say so", () => {
    const row = { plan: "basic" as const, since: "2026-12-01", paidUntil: "2026-12-31" };
    expect([planClosed(row, "2026-12-31"), planClosed(row, "2027-01-01"), planClosed({ ...row, sentInTime: true }, "2027-01-01")]).toEqual([false, true, false]);
    expect(FAQ_ITEMS).toContain(PLAN_END_Q);
    expect(PRICING_FAQ).toContain(PLAN_END_Q);
    for (const text of [PLAN_END_Q.a.en, all("terms", "en")]) expect(text).toMatch(/closes to customers when (your|its) last paid day ends/);
    for (const text of [PLAN_END_Q.a.ar, all("terms", "ar")]) expect(text).toContain("يُغلق متجرك أمام العملاء عند نهاية آخر يوم مدفوع");
    expect(readFileSync(join(process.cwd(), "public/llms.txt"), "utf8")).toContain("closes the store to customers when its last paid day ends");
  });
  it("the receipt he uploads is said wherever paying is", () => {
    const has = (...texts: string[]) => texts.forEach((t) => expect(t).toMatch(/transfer receipt|إيصال التحويل/));
    has(PLAN_PAY_Q.a.en, PLAN_PAY_Q.a.ar, all("terms", "en"), all("terms", "ar"), SKILL_GUIDE, readFileSync(join(process.cwd(), "public/llms.txt"), "utf8"));
  });
  it("the privacy policy names the payments and the count of opened emails", () => {
    expect(all("privacy", "en")).toMatch(/the transfer number you type, the transfer receipt you upload[\s\S]*news from Bastah[\s\S]*emails you a campaign/);
    expect(all("privacy", "ar")).toMatch(/رقم التحويل الذي تكتبه، وإيصال التحويل الذي ترفعه[\s\S]*أخبار بسطة[\s\S]*حملة بالبريد/);
  });
});
