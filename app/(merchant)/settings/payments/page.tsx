import type { Metadata } from "next";
import { Suspense } from "react";
import { BastahPayments } from "@/components/BastahPayments";
import { DashSkeleton } from "@/components/DashSkeleton";

export const metadata: Metadata = {
  title: "بسطة | دفعاتك لبسطة",
  description: "What you paid Bastah for your plan and themes, with each payment's number and receipt.",
};

export default function BastahPaymentsPage() {
  /* it reads the open payment from the address (?payment=) */
  return (
    <Suspense fallback={<DashSkeleton variant="payments" />}>
      <BastahPayments />
    </Suspense>
  );
}
