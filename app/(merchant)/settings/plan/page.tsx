import type { Metadata } from "next";
import { Suspense } from "react";
import { DashSkeleton } from "@/components/DashSkeleton";
import { PayPlan } from "@/components/PayPlan";

export const metadata: Metadata = {
  title: "بسطة | دفع باقتك",
  description: "Pick your plan and pay for it by CliQ.",
};

export default function PayPlanPage() {
  /* it reads the picked plan from the address (?plan=) */
  return (
    <Suspense fallback={<DashSkeleton variant="claude" />}>
      <PayPlan />
    </Suspense>
  );
}
