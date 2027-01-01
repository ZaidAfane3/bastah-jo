import { latin } from "./digits";
import type { Lang } from "./content";
import { countNum } from "./arCount";
import type { SentReceipt } from "./planPay";
import { photosText } from "./photoCredits";
import { isPlanId, planPhrase, type PlanId } from "./plans";

/* What a merchant paid Bastah (owner, 30 Dec 2026: "so he can see his payment to bastah and what he bought with the
   invoice number and details"): his plan's months, the themes and the photo credits he bought, each with its payment number, and the CliQ
   transfers staff have not answered or did not confirm. The page: components/BastahPayments.tsx (/settings/payments); the
   server: server/bastahPayments.ts. A payment number is the payment's own id, written the same for him and in Diwan. It is
   a receipt's number, never a tax invoice's (docs/ON-LAUNCH.md). */

export type PaidStatus = "received" | "waiting" | "refused";
export type BastahPayment = {
  /* its place in the address: p<payment>, r<plan request>, t<theme request>, c<photo credits request> */
  key: string;
  /* the payment number; null until staff confirm the transfer */
  number: string | null;
  status: PaidStatus;
  /* what he bought: a plan (and its months, when they were kept), a theme or a pack of photo credits (its photos); none of them: not said on the payment */
  plan: PlanId | null;
  months: number | null;
  theme: { id: string; en: string; ar: string } | null;
  credits: number | null;
  amount: number;
  /* paid on, or the day he sent the transfer (yyyy-mm-dd, Jordan) */
  day: string;
  method: string;
  reference: string;
  /* the transfer receipt he uploaded; null: none was asked for, or a payment staff wrote themselves */
  receipt: SentReceipt | null;
  /* why staff did not confirm it */
  reason: string;
  /* a refused one he paid later, or has the theme of: nothing to send again */
  over?: true;
};
/** GET /api/plan/payments */
export type PaymentsAnswer = { store: { name: string; number: string }; payments: BastahPayment[] };

/** A CliQ payment staff confirmed or refused (payment.status) and he has not been told of yet (components/PaymentAccepted.tsx).
    `until`: the day his plan is paid until, for a confirmed one he still has the plan of. */
export type AcceptedPayment = { kind: "plan" | "theme" | "credits"; id: string; until: string | null; payment: BastahPayment };

/** Where he sees them, and one of them */
export const PAYMENTS_PAGE = "/settings/payments";
export const paymentHref = (key: string): string => `${PAYMENTS_PAGE}?payment=${encodeURIComponent(key)}`;

/** His transfer receipt's file, for him alone (app/api/plan/receipt/[id]) */
export const receiptHref = (r: { id: string }): string => `/api/plan/receipt/${r.id}`;

/** A payment's number as everyone sees it: "P-000017" */
export const paymentNumber = (id: string | number): string => `P-${String(id).padStart(6, "0")}`;
/** The payment a typed number means ("P-000017", "p17", Arabic digits too), or null. The P is needed: digits alone may be a
    store's number or a transfer's. */
export function readPaymentNumber(typed: string): string | null {
  const m = /^p\s*-?\s*0*(\d{1,18})$/i.exec(latin(typed).trim());
  return m && Number(m[1]) > 0 ? m[1] : null;
}

/** What he bought, in words: "The Growth plan, 1 month", "Lamma theme", "Photo credits: 50 photos" */
export function boughtText(p: Pick<BastahPayment, "plan" | "months" | "theme" | "credits">, lang: Lang): string {
  const ar = lang === "ar";
  if (p.theme) return ar ? `ثيم ${p.theme.ar}` : `${p.theme.en} theme`;
  if (p.credits !== null) return ar ? `رصيد الصور: ${photosText(p.credits, lang)}` : `Photo credits: ${photosText(p.credits, lang)}`;
  if (!isPlanId(p.plan)) return ar ? "دفعة لبسطة" : "Payment to Bastah";
  const plan = planPhrase(p.plan, lang).replace(/^the /, "The ");
  const n = p.months ?? 0;
  if (n < 1) return plan;
  return ar ? `${plan}، ${n === 1 ? "شهر واحد" : n === 2 ? "شهران" : `${countNum(n)} ${n <= 10 ? "أشهر" : "شهرًا"}`}` : `${plan}, ${n === 1 ? "1 month" : `${countNum(n)} months`}`;
}
