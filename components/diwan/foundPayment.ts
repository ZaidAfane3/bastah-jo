import type { useFmt, useT } from "./ui";

/** A recorded payment that may be the money staff are about to record or confirm (server/planTransfers.ts). `other`:
    another store's. `why`: it has the same transfer number; it is a CliQ payment of the same amount in the same days with
    no number; it came from a transfer of the same amount confirmed in those days; or its amount, method, date and
    reference are all the same. `months`: what it added to the plan (0: nothing; null: recorded before this was kept).
    `theme`: it bought a theme, so it can't be the money of anything else */
export type FoundPayment = { id: string; other: boolean; amount: string; paidOn: string; why: "number" | "no-number" | "confirmed" | "same"; months: number | null; plan: string | null; theme?: boolean };

/** Which payment it is, in one sentence */
export function foundWords(t: ReturnType<typeof useT>, f: ReturnType<typeof useFmt>, p: FoundPayment): string {
  const [amount, day] = [f.jod(p.amount), f.date(p.paidOn)];
  if (p.why === "number")
    return p.other
      ? t(`A payment with this transfer number is already recorded for another store: ${amount}, paid on ${day}.`, `سُجلت لمتجر آخر من قبل دفعة برقم التحويل هذا: ${amount}، بتاريخ ${day}.`)
      : t(`A payment with this transfer number is already recorded for this store: ${amount}, paid on ${day}.`, `سُجلت لهذا المتجر من قبل دفعة برقم التحويل هذا: ${amount}، بتاريخ ${day}.`);
  if (p.why === "no-number")
    return t(`A CliQ payment of the same amount, with no transfer number, is already recorded for this store: ${amount}, paid on ${day}.`, `سُجلت لهذا المتجر من قبل دفعة كليك بالمبلغ نفسه ودون رقم تحويل: ${amount}، بتاريخ ${day}.`);
  if (p.why === "confirmed")
    return t(`A CliQ transfer of the same amount was already confirmed for this store: ${amount}, recorded on ${day}.`, `أُكّد لهذا المتجر من قبل تحويل كليك بالمبلغ نفسه: ${amount}، وسُجّل بتاريخ ${day}.`);
  return t("A payment with this amount, method, date and reference is already recorded for this store.", "سُجلت لهذا المتجر من قبل دفعة بهذا المبلغ والطريقة والتاريخ والمرجع.");
}
