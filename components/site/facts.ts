import type { Bi } from "@/components/siteContent";

/* What the website says about paying, delivery and following an order, written once (owner, 1 Jan 2027). Every public page
   takes these words from here; public/llms.txt and components/skillGuide.ts are written by hand, and
   publicWording.test.ts fails when any of them says something else. */

/** How shoppers pay the merchant (not how merchants pay Bastah for their plan: that is questions.ts PLAN_PAY_Q) */
export const WAYS_TO_PAY: Bi = { en: "Visa, Apple Pay, CliQ and cash on delivery", ar: "فيزا وApple Pay وكليك والدفع عند الاستلام" };
/** The ones that work in a store today. Visa and Apple Pay join them once a real payment with each has worked (docs/ON-LAUNCH.md):
    until then the plans' cards and table, public/llms.txt, /SKILL.md and the share picture (docs/share-card) say only these */
export const WAYS_TO_PAY_NOW: Bi = { en: "CliQ and cash on delivery", ar: "كليك والدفع عند الاستلام" };
/** No price beside it on a public page: the real one is in the dashboard and at checkout */
export const WAYS_TO_DELIVER: Bi = { en: "Bastah Ship, your own courier, or pickup", ar: "شحن بسطة، أو شركة التوصيل الخاصة بك، أو الاستلام من المتجر" };
/** There is no live tracking: the merchant sees and changes each order's status */
export const FOLLOW_ORDERS: Bi = { en: "Follow each order's status from your dashboard", ar: "تابع حالة كل طلب من لوحة التحكم" };

/** The same words as a full sentence */
export const sentence = (b: Bi): Bi => ({ en: `${b.en}.`, ar: `${b.ar}.` });
