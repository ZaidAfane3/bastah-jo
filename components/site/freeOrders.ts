import { arCount, arForm, countNum } from "@/components/arCount";
import { jodText } from "@/components/moneyText";
import { PLANS_DEFAULT, type PlansSetting } from "@/components/plans";
import type { Bi } from "@/components/siteContent";

/* What happens after a new store's free orders, and how many they are (owner, 1 Jan 2027).

   Staff change the number in Diwan > Settings > Plans. The website's words, public/llms.txt and the guide for AI apps are
   written with the starting one (5), and freeOrdersText() puts Diwan's number in them when they are shown
   (./PlansSeed.tsx, components/jsonLd.tsx, app/api/llms, app/SKILL.md). A sentence that names the number must use one
   of PHRASES, or it stays at 5: freeOrders.test.ts fails on any other. */

const WRITTEN = PLANS_DEFAULT.freeOrders;
/* «الطلبات الخمسة المجانية»: the number as a word, 3 to 10 */
const AR_WORDS = ["الثلاثة", "الأربعة", "الخمسة", "الستة", "السبعة", "الثمانية", "التسعة", "العشرة"];
const AR_ORDERS = { few: "طلبات", many: "طلبًا" };

/** Each way the website names the free orders, for a number of them */
const PHRASES: ((n: number) => string)[] = [
  (n) => (n === 1 ? "irst order is free" : `irst ${countNum(n)} orders are free`),
  (n) => (n === 1 ? "irst order free" : `irst ${countNum(n)} orders free`),
  (n) => (n === 1 ? "Try 1 order for free" : `Try ${countNum(n)} orders for free`),
  (n) => (n === 1 ? "after the free order" : `after the ${countNum(n)} free orders`),
  (n) => `أول ${arCount(n, { one: "طلب مجاني", two: "طلبين مجانيان", few: `${AR_ORDERS.few} مجانية`, many: `${AR_ORDERS.many} مجانية` })}`,
  (n) => `أول ${arCount(n, { one: "طلب", two: "طلبين", ...AR_ORDERS })} مجانًا`,
  (n) => `جرّب ${arCount(n, { one: "طلبًا واحدًا", two: "طلبين", ...AR_ORDERS })} مجانًا`,
  (n) => `مجانًا مع أول ${arCount(n, { one: "طلب", two: "طلبين", ...AR_ORDERS })}`,
  (n) => `بعد ${{ one: "الطلب المجاني", two: "الطلبين المجانيين", few: "", many: "" }[arForm(n)] || `الطلبات ${n <= 10 ? `${AR_WORDS[n - 3]} ` : ""}المجانية`}`,
];

/** A text of the website with Diwan's number of free orders in it */
export const freeOrdersText = (text: string, n: number): string => (n === WRITTEN ? text : PHRASES.reduce((t, p) => t.replaceAll(p(WRITTEN), p(n)), text));

/** What the website's sentences say of the plans: the number of free orders, and the cheapest plan's price */
export type PlansSaid = { freeOrders: number; from: number };
export const plansSaid = (s: PlansSetting): PlansSaid => ({ freeOrders: s.freeOrders, from: s.plans.basic.price });
/* "plans start at 9.99 JOD a month": written with the starting price, as the free orders are with theirs */
const FROM: ((price: number) => string)[] = [(p) => `plans start at ${jodText(p, "en")}`, (p) => `تبدأ الباقات من ${jodText(p, "ar")}`];
/** A text of the website with Diwan's number of free orders and its cheapest price in it */
export const plansText = (text: string, { freeOrders, from }: PlansSaid): string =>
  FROM.reduce((t, p) => t.replaceAll(p(PLANS_DEFAULT.plans.basic.price), p(from)), freeOrdersText(text, freeOrders));

/** The same sentence on Pricing, the FAQ, llms.txt and SKILL.md */
export const AFTER_FREE: Bi = {
  en: "Your first 5 orders are free. After that, choose a plan to keep receiving orders. Nothing is deleted.",
  ar: "أول 5 طلبات مجانية. بعدها تختار باقة ليستمر متجرك في استقبال الطلبات، ولا يُحذف شيء.",
};
/** On the pricing page and the FAQ page */
export const AFTER_FREE_Q: { q: Bi; a: Bi } = {
  q: { en: "What happens after the 5 free orders?", ar: "ماذا يحدث بعد الطلبات الخمسة المجانية؟" },
  a: AFTER_FREE,
};
