import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while the return requests open: the archive's shape, with a phone's own head (components/DashSkeleton.tsx). */
export default function Loading() {
  return <DashSkeleton variant="returns" />;
}
