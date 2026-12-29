import { ActivitySkeleton, SkelBar, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage sub={false} bar={<><SkelBar tabs={[72, 88]} chips={false} filters={false} /><SkelBar tabs={[78, 68, 54, 128, 58, 66, 76, 64, 68]} /></>}>
      <ActivitySkeleton />
    </SkelPage>
  );
}
