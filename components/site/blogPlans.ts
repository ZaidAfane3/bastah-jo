import { arCount, countNum } from "@/components/arCount";
import { moneyText, roundFils } from "@/components/moneyText";
import { isPlanId, PLAN_NAMES, planPhrase, PLANS_DEFAULT, type PlanId, type PlansSetting } from "@/components/plans";
import type { BlogPost } from "./blogContent";

/* What an article says of Bastah's plans is never typed in its text: {basic.price} is written there, and the plans' own
   data (components/plans.ts) fills it, so an article and the pricing page never disagree. `basic`, `growth` and `pro` are
   the plans' ids, whatever they are called:
   {basic.name} "Start" · {basic.phrase} "the Start plan" · {basic.price} "9.99" · {basic.year} twelve months of it ·
   {basic.products} how many products it holds
   and of the free orders before a plan is chosen (Diwan's number too):
   {free.first} "first 5 orders are free" · {free.orders} "first 5 orders" · {free.all} "the 5 free orders" */

type Lang = "ar" | "en";
const FACTS: Record<string, (p: PlanId, lang: Lang, s: PlansSetting) => string> = {
  name: (p, lang) => PLAN_NAMES[p][lang],
  phrase: (p, lang) => planPhrase(p, lang),
  price: (p, _, s) => moneyText(s.plans[p].price),
  year: (p, _, s) => moneyText(roundFils(s.plans[p].price * 12)),
  products: (p, _, s) => countNum(s.plans[p].products),
};

const FREE: Record<string, (n: number, lang: Lang) => string> = {
  first: (n, lang) =>
    lang === "en" ? `${FREE.orders(n, lang)} ${n === 1 ? "is" : "are"} free` : `${FREE.orders(n, lang)} ${n === 1 ? "مجاني" : n === 2 ? "مجانيان" : "مجانية"}`,
  orders: (n, lang) => (lang === "en" ? (n === 1 ? "first order" : `first ${countNum(n)} orders`) : `أول ${arCount(n, { one: "طلب", two: "طلبين", few: "طلبات", many: "طلبًا" })}`),
  all: (n, lang) =>
    lang === "en" ? (n === 1 ? "the free order" : `the ${countNum(n)} free orders`) : n === 1 ? "الطلب المجاني" : n === 5 ? "الطلبات الخمسة المجانية" : "الطلبات المجانية",
};

const fill = (text: string, lang: Lang, s: PlansSetting) =>
  text.replace(/\{([a-z]+)\.([a-z]+)\}/g, (whole, of: string, fact: string) => {
    if (of === "free" && Object.hasOwn(FREE, fact)) return FREE[fact](s.freeOrders, lang);
    return isPlanId(of) && Object.hasOwn(FACTS, fact) ? FACTS[fact](of, lang, s) : whole;
  });

/** A post with the plans' names, prices and limits, and the free orders, in its text */
export const withPlans = (post: BlogPost, s: PlansSetting = PLANS_DEFAULT): BlogPost => ({
  ...post,
  body: { en: fill(post.body.en, "en", s), ar: fill(post.body.ar, "ar", s) },
});
