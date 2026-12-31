import { Skeleton } from "./Skeleton";

/* The grey shapes of the orders' lists, drawn by the pages' loading screens (DashSkeleton.tsx) and by the pages themselves
   until their list is read, so nothing moves between the two. */

/** The orders of a stage on the board (Orders.tsx). Two short ones; on a phone four, each as tall as an order with its
    next step under it, so the stages' bar starts at the screen's foot */
export const OrderCardsShape = () => [0, 1, 2, 3].map((i) => <Skeleton key={i} className={`mb-2 h-[86px] w-full !rounded-[14px] max-md:mb-[10px] max-md:h-[142.5px] ${i > 1 ? "md:hidden" : ""}`} />);

/** What stands over the cards of the Archive (OrdersArchive.tsx) and of the return requests (OrderReturns.tsx) on a phone:
    the search with Filter, then, in the archive, the month */
export const ListTopShape = ({ month = false }: { month?: boolean }) => (
  <div className="md:hidden">
    <div className="flex items-center gap-[9.4px]">
      <Skeleton className="h-[44px] flex-1" />
      <Skeleton className="h-[44px] w-[46px] !rounded-full" />
    </div>
    {month && <Skeleton className="mt-[26px] h-[31px] w-[111px] !rounded-full" />}
  </div>
);
