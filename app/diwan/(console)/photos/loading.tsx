import { PhotoFiguresSkeleton, PhotosSkeleton, SkelBar, SkelPage } from "@/components/diwan/skeletons";

/* Shown while this route loads: the page in its own shape, the same skeleton its list shows while the data loads */
export default function Loading() {
  return (
    <SkelPage accent={false} bar={<><PhotoFiguresSkeleton /><SkelBar tabs={[100, 72, 110]} className="my-5" /></>}>
      <PhotosSkeleton />
    </SkelPage>
  );
}
