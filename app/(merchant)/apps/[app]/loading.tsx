import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while one app's page opens: the way back, the app and its picture (without this file the list's shape showed). */
export default function Loading() {
  return <DashSkeleton variant="app" />;
}
