import { FeedbackBarSkeleton, FeedbackSkeleton, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  /* the status chips at the start, the three kind chips (all, bugs, ideas) at the end */
  return (
    <SkelPage sub={false} bar={<FeedbackBarSkeleton />}>
      <FeedbackSkeleton />
    </SkelPage>
  );
}
