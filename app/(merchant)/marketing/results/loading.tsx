import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while the campaign results open: the campaigns page's own shape (three numbers, then cards). */
export default function Loading() {
  return <DashSkeleton variant="campaigns" />;
}
