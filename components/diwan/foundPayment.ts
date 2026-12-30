import { latin } from "../digits";
import { methodText } from "./shopBits";
import type { useFmt, useT } from "./ui";

/** A recorded payment that may be the money staff are about to record, confirm or correct (server/planTransfers.ts).
    `other`: another store's. `why`: it has the same transfer number; or it is this store's, of the same amount in the same
    days, whatever its method or number. `months`: what it added to the plan (0: nothing; null: recorded before this was
    kept). `spent`: it bought a theme or photo credits, so it can't be the money of anything else */
export type FoundPayment = { id: string; other: boolean; amount: string; paidOn: string; method: string; reference: string; why: "number" | "amount"; months: number | null; plan: string | null; spent?: boolean };

type T = ReturnType<typeof useT>;
type F = ReturnType<typeof useFmt>;

/** One payment told apart from the others: its amount, method, number and day. The number keeps its own direction beside
    Arabic words (the two marks around it are not seen). */
export function whichPayment(t: T, f: F, p: FoundPayment): string {
  const number = latin(p.reference).trim();
  const no = number ? t(`, number \u2068${number}\u2069`, `، برقم \u2068${number}\u2069`) : t(", no number", "، دون رقم");
  return `${f.jod(p.amount)} (${methodText(t, p.method)}${no})${t(`, paid on ${f.date(p.paidOn)}`, `، بتاريخ ${f.date(p.paidOn)}`)}`;
}

/** Which payment it is, in one sentence */
export function foundWords(t: T, f: F, p: FoundPayment): string {
  const it = whichPayment(t, f, p);
  if (p.why === "number")
    return p.other
      ? t(`A payment with this transfer number is already recorded for another store: ${it}.`, `سُجلت لمتجر آخر من قبل دفعة برقم التحويل هذا: ${it}.`)
      : t(`A payment with this transfer number is already recorded for this store: ${it}.`, `سُجلت لهذا المتجر من قبل دفعة برقم التحويل هذا: ${it}.`);
  return t(`A payment of the same amount is already recorded for this store: ${it}.`, `سُجلت لهذا المتجر من قبل دفعة بالمبلغ نفسه: ${it}.`);
}

/** The payments a staff member was shown for one money, and says are others (`others`, sent with the next try): the ones
    shown before and the ones just told. `about`: that money (moneyKey); another one starts again. */
export type Dismissed = { about: string; ids: string[] };
export const moneyKey = (m: { amount: string; reference: string; paidOn: string }): string => JSON.stringify([m.amount, m.reference, m.paidOn]);
export const dismissed = (was: Dismissed | null, about: string, told: FoundPayment[]): Dismissed => ({ about, ids: [...new Set([...(was?.about === about ? was.ids : []), ...told.map((p) => p.id)])] });

/** The days a change of plan keeps from the old one */
export const creditWords = (t: T, f: F, credit: number): string =>
  `${t("This counts the paid days left of the old plan, turned into days of the new one: ", "يشمل ذلك الأيام المدفوعة الباقية من الباقة السابقة بعد تحويلها إلى أيام من الجديدة: ")}${f.count(credit, ["day", "days"], { one: "يوم واحد", two: "يومان", few: "أيام", many: "يومًا" })}.`;
