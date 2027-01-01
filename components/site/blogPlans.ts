import { countNum } from "@/components/arCount";
import { moneyText, roundFils } from "@/components/moneyText";
import { isPlanId, PLAN_NAMES, planPhrase, PLANS_DEFAULT, type PlanId, type PlansSetting } from "@/components/plans";
import type { BlogPost } from "./blogContent";

/* What an article says of Bastah's plans is never typed in its text: {basic.price} is written there, and the plans' own
   data (components/plans.ts) fills it, so an article and the pricing page never disagree. `basic`, `growth` and `pro` are
   the plans' ids, whatever they are called:
   {basic.name} "Basic" · {basic.phrase} "the Basic plan" · {basic.price} "9.99" · {basic.year} twelve months of it ·
   {basic.products} how many products it holds */

type Lang = "ar" | "en";
const FACTS: Record<string, (p: PlanId, lang: Lang, s: PlansSetting) => string> = {
  name: (p, lang) => PLAN_NAMES[p][lang],
  phrase: (p, lang) => planPhrase(p, lang),
  price: (p, _, s) => moneyText(s.plans[p].price),
  year: (p, _, s) => moneyText(roundFils(s.plans[p].price * 12)),
  products: (p, _, s) => countNum(s.plans[p].products),
};

const fill = (text: string, lang: Lang, s: PlansSetting) =>
  text.replace(/\{([a-z]+)\.([a-z]+)\}/g, (whole, plan: string, fact: string) => (isPlanId(plan) && Object.hasOwn(FACTS, fact) ? FACTS[fact](plan, lang, s) : whole));

/** A post with the plans' names, prices and limits in its text */
export const withPlans = (post: BlogPost, s: PlansSetting = PLANS_DEFAULT): BlogPost => ({
  ...post,
  body: { en: fill(post.body.en, "en", s), ar: fill(post.body.ar, "ar", s) },
});
