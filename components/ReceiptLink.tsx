import type { Lang } from "./content";
import type { SentReceipt } from "./planPay";

/* Opens the receipt of a CliQ transfer to Bastah: in Diwan (diwan/PlanTransfers.tsx) and on the merchant's own payment
   (BastahPayments.tsx), each through its own address. A picture opens in a new tab, a PDF downloads
   (server/documents.ts fileResponse). */
export function ReceiptLink({ lang, receipt, href, className = "" }: { lang: Lang; receipt: SentReceipt; href: string; className?: string }) {
  const ar = lang === "ar";
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={receipt.name} className={`inline-block rounded font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}>
      {receipt.picture ? (ar ? "افتح الإيصال" : "Open the receipt") : ar ? "نزّل الإيصال (PDF)" : "Download the receipt (PDF)"}
    </a>
  );
}
