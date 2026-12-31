import { SkelPage, WebsiteSkeleton } from "@/components/diwan/skeletons";
import { Bone } from "@/components/diwan/ui";

/* Shown while this route loads: the page in its own shape (components/diwan/skeletons.tsx), the same skeleton the page
   shows while its numbers load, so nothing jumps when they arrive. */
export default function Loading() {
  return (
    <SkelPage actions={<Bone className="h-10 w-[125px] !rounded-xl" />}>
      <WebsiteSkeleton />
    </SkelPage>
  );
}
