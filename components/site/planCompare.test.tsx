/* The pricing page's table that compares the plans says what the plans really have: every number and every feature of a
   plan has its line (planCompare.ts; its types say so too, and stop the build), and each cell is the plans' own rule. */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar" }));
vi.mock("next/navigation", () => ({ usePathname: () => "/pricing", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));

import { allows, FEATURE_NAMES, FIXED_FEATURES, PLAN_FEATURES, PLAN_IDS, PLAN_NAMES, PLAN_NUMBER_MAX, PLANS_DEFAULT, type PlanNumber, type PlansSetting } from "@/components/plans";
import { compareGroups, LEFT_OUT, type CompareRow } from "./planCompare";
import { PricingPage } from "./pricing";
import { moneyText } from "@/components/moneyText";
import { withPlanFacts } from "./planFacts";
import { PLANS, pointsOf } from "./pricingContent";

const rows = (s: PlansSetting = PLANS_DEFAULT) => compareGroups(s).flatMap((g) => g.rows);
const html = (lang: "en" | "ar", plans: PlansSetting = PLANS_DEFAULT) => {
  page.lang = lang;
  return renderToStaticMarkup(createElement(PricingPage, { plans }));
};
const table = (h: string) => h.slice(h.indexOf("<table"), h.indexOf("</table>"));
beforeEach(() => void (page.lang = "en"));

describe("the table has a line for everything a plan has", () => {
  /* these three follow from a number of the plan (plans.ts allows), which has the line */
  const BY_NUMBER: Record<string, PlanNumber> = { campaigns: "campaignEmails", cartReminders: "cartReminders", reportHistory: "reportMonths" };
  it("every feature and every number once; what is left out is named here, and nothing else is in the table", () => {
    const shown = rows().flatMap((r) => (r.of ? [r.of] : []));
    /* the price is at the head of each plan's column */
    const numbers = Object.keys(PLAN_NUMBER_MAX).filter((k) => k !== "price");
    const features = PLAN_FEATURES.map((f) => BY_NUMBER[f] ?? f);
    /* Instagram import waits for Meta to approve the app (docs/ON-LAUNCH.md) */
    expect(LEFT_OUT).toEqual(["instagram"]);
    expect([...shown, ...LEFT_OUT].sort()).toEqual([...new Set([...numbers, ...features])].sort());
  });
  it("no line is there twice, in either language", () => {
    for (const lang of ["en", "ar"] as const) {
      const names = rows().map((r) => r.name[lang]);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});

describe("what it says is the plans' own rule", () => {
  const moved: PlansSetting = {
    ...PLANS_DEFAULT,
    plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, products: 120, cartReminders: 1, reportMonths: 1 }, pro: { ...PLANS_DEFAULT.plans.pro, price: 45.5 } },
    features: { ...PLANS_DEFAULT.features, claudeConnect: "pro", nextOrder: "basic" },
  };
  it.each([["as agreed", PLANS_DEFAULT], ["as Diwan changed them", moved]])("%s", (_, s) => {
    const all = rows(s);
    for (const f of FIXED_FEATURES.filter((x) => !LEFT_OUT.includes(x))) {
      const r = all.find((x) => x.of === f);
      expect([f, r?.name, PLAN_IDS.map((p) => r?.cells[p])]).toEqual([f, FEATURE_NAMES[f], PLAN_IDS.map((p) => allows(s, p, f))]);
    }
    const said = (of: CompareRow["of"]) => PLAN_IDS.map((p) => all.find((x) => x.of === of)?.cells[p]).map((c) => (typeof c === "object" ? c.en : c));
    expect(said("products")).toEqual(PLAN_IDS.map((p) => s.plans[p].products.toLocaleString("en-US")));
    for (const [n, f] of [["campaignEmails", "campaigns"], ["cartReminders", "cartReminders"]] as const) expect(said(n).map((x) => x !== false)).toEqual(PLAN_IDS.map((p) => allows(s, p, f)));
  });
  it("the cards and the table never say two things", () => {
    for (const s of [PLANS_DEFAULT, moved]) {
      const h = html("en", s);
      for (const p of PLANS) expect(h.split(`>${moneyText(s.plans[p.id].price)}</bdi>`).length - 1).toBe(2);
      expect(h).toContain(`Up to ${s.plans.basic.products} products`);
    }
    const card = (id: string, s: PlansSetting) => PLANS.filter((p) => p.id === id).flatMap((p) => pointsOf(p, s)).map((x) => x.text.en);
    expect([card("growth", PLANS_DEFAULT), card("growth", moved)].map((x) => x.includes("Ask Claude, ChatGPT or Perplexity about your store"))).toEqual([true, false]);
  });
  it("what a card says is (soon) is Soon in the table, never a tick", () => {
    const soon = PLANS.flatMap((p) => pointsOf(p, PLANS_DEFAULT)).filter((x) => x.text.en.endsWith("(soon)"));
    expect(soon.length).toBe(rows().filter((r) => r.soon).length);
    const t = table(html("en"));
    const domain = t.slice(t.indexOf(FEATURE_NAMES.ownDomain.en), t.indexOf("</tr>", t.indexOf(FEATURE_NAMES.ownDomain.en)));
    expect(domain).toMatch(/Not included.*Soon.*Soon/);
    expect(domain).not.toContain(">Included<");
  });
});

describe("the page", () => {
  it.each(["en", "ar"] as const)("%s: a real table in the HTML, all its words there, with the plans' names", (lang) => {
    const h = html(lang);
    expect(h).toContain(lang === "en" ? "Compare the plans</h2>" : "قارن بين الباقات</h2>");
    const t = table(h);
    for (const g of compareGroups(PLANS_DEFAULT)) for (const r of g.rows) expect(t).toContain(`<th scope="row">${r.name[lang].replace(/'/g, "&#x27;")}</th>`);
    for (const p of PLAN_IDS) expect(t).toContain(`>${PLAN_NAMES[p][lang]}</span>`);
    expect(t).not.toMatch(/ hidden=/);
    /* the long lines are never used in the website's words; what docs/ON-LAUNCH.md says isn't true yet isn't here */
    expect(h).not.toMatch(/[\u2013\u2014]/);
    expect(t).not.toMatch(/visa|apple pay|track|instagram|فيزا|تتبّع|إنستغرام/i);
  });
  it("llms.txt, filled from the plans, has their names and prices", () => {
    const llms = withPlanFacts(readFileSync("public/llms.txt", "utf8"), PLANS_DEFAULT);
    const [a, b, c] = PLAN_IDS.map((p) => ({ n: PLAN_NAMES[p], price: PLANS_DEFAULT.plans[p].price }));
    expect(llms).toContain(`${a.n.en} ${a.price}, ${b.n.en} ${b.price} or ${c.n.en} ${c.price} JOD`);
    expect(llms).toContain(`${a.n.ar} ${a.price} أو ${b.n.ar} ${b.price} أو ${c.n.ar} ${c.price} د.أ`);
    for (const f of ["metaPixel", "claudeConnect", "googleAnalytics"] as const) {
      const has = PLAN_IDS.filter((p) => allows(PLANS_DEFAULT, p, f)).map((p) => PLAN_NAMES[p]);
      for (const names of [has.map((n) => n.en).join(" and "), `باقتا ${has.map((n) => n.ar).join(" و")}`]) expect(llms.split(`(${names})`).length - 1).toBe(3);
    }
  });
});
