import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while «دفعاتك لبسطة» opens: the settings head and a list of rows (components/DashSkeleton.tsx) */
export default function Loading() {
  return <DashSkeleton variant="payments" />;
}
