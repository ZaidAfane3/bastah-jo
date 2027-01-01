import { SigninsSkeleton, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx) */
export default function Loading() {
  return (
    <SkelPage>
      <SigninsSkeleton />
    </SkelPage>
  );
}
