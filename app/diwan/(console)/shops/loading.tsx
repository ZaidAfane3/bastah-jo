import { StoreRowsSkeleton, StoreTotalsSkeleton } from "@/components/diwan/StoresList";
import { Bone, SkelPage } from "@/components/diwan/ui";

/* Shown while this route loads: the page in its own shape (components/diwan/StoresList.tsx), the same skeleton its list
   shows while the data loads, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <SkelPage head={false}>
      <div className="stores">
        <div className="stores__top" aria-hidden="true">
          <div>
            <h1 className="flex h-[62px] items-center"><Bone className="h-9 w-80 max-w-full" /></h1>
            <p className="flex h-[26px] items-center"><Bone className="h-3.5 w-64 max-w-full" /></p>
          </div>
          <span className="plain"><Bone className="h-3.5 w-28" /></span>
        </div>
        <StoreTotalsSkeleton />
        <StoreRowsSkeleton />
      </div>
    </SkelPage>
  );
}
