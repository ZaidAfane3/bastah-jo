/* The industries' own points and questions: first in the list, with the plans' names and numbers as they are today. */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLAN_NAMES, PLANS_DEFAULT } from "@/components/plans";
import { INDUSTRIES, INDUSTRY_ORDER } from "./industriesContent";

/* the four lines every industry's page ends its list with */
const shared = INDUSTRIES.fashion.points.slice(-4);

describe("an industry's page", () => {
  it.each(INDUSTRY_ORDER)("%s: its own points come before the shared ones", (slug) => {
    const { points } = INDUSTRIES[slug];
    expect(points.slice(-4)).toEqual(shared);
    expect(points.length).toBeGreaterThan(4);
  });
  it.each(["jewelry", "beauty", "electronics", "home", "digital-products"] as const)("%s has its question in both languages", (slug) => {
    const { question } = INDUSTRIES[slug];
    expect(question?.q.en && question.q.ar && question.a.en && question.a.ar).toBeTruthy();
  });
  it("names the plans as they are called, with what they hold", () => {
    const beauty = INDUSTRIES.beauty.points[0];
    const home = INDUSTRIES.home.points[2];
    for (const l of ["en", "ar"] as const) {
      for (const p of ["growth", "pro"] as const) {
        expect(beauty[l]).toContain(PLAN_NAMES[p][l]);
        expect(home[l]).toContain(`${PLANS_DEFAULT.plans[p].products.toLocaleString("en-US")} ${l === "en" ? "on" : "في"}`);
        expect(home[l]).toContain(PLAN_NAMES[p][l]);
      }
      expect(beauty[l]).not.toContain(PLAN_NAMES.basic[l]);
    }
  });
  it("the jewelry page's picture is there in both languages", () => {
    const { picture } = INDUSTRIES.jewelry;
    if (!("src" in picture)) throw new Error("a picture of its own");
    for (const l of ["en", "ar"] as const) for (const w of picture.widths) expect(existsSync(`public${picture.src[l]}-${w}.webp`)).toBe(true);
  });
});
