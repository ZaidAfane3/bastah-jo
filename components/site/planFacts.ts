import { moneyText } from "@/components/moneyText";
import { isPlanId, type PlansSetting } from "@/components/plans";
import { planCards, type PlanCard } from "./pricingContent";

/* public/llms.txt never types a plan's name, price or limits: it has {growth.name.en}, {growth.price} and
   {growth.limits.en} in their places, and the Pricing page's own cards (pricingContent.ts) fill them,
   with Diwan's prices and limits (app/api/llms/route.ts), so the two always agree. */

/* the lines of a plan's card that are limits: its products and its campaign emails */
const LIMITS = new Set(["box", "mail"]);

/** "up to 1,000 products, 5,000 campaign emails a month", in the Pricing page's words */
export function planLimits(plan: PlanCard, lang: "ar" | "en"): string {
  const words = plan.points.filter((p) => LIMITS.has(p.icon)).map((p) => p.text[lang]);
  return lang === "en" ? words.join(", ").replace(/^U/, "u") : words.join("، ");
}

/** A text with the plans' facts in their places */
export function withPlanFacts(text: string, s: PlansSetting): string {
  const cards = planCards(s);
  return text.replace(/\{([a-z]+)\.(name|price|limits)(?:\.(ar|en))?\}/g, (whole, id: string, fact: string, lang?: "ar" | "en") => {
    const plan = isPlanId(id) && cards.find((p) => p.id === id);
    if (!plan) return whole;
    if (fact === "price") return moneyText(plan.price);
    return lang ? (fact === "name" ? plan.name[lang] : planLimits(plan, lang)) : whole;
  });
}
