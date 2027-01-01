import { Skeleton } from "./Skeleton";

/* The grey shapes of the orders', the products' and the wallet's lists, drawn by the pages' loading screens (DashSkeleton.tsx) and by the pages themselves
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

/** The home page's blocks whose height comes with their data (Dashboard.tsx), on a phone until it is read: as tall as this
    browser saw them last (keptRoom.tsx), or as most stores' are, in Arabic and in English */
export const HOME_ROOM = {
  nums: "max-md:h-[var(--home-nums,172px)] max-md:overflow-hidden max-md:ltr:h-[var(--home-nums,159px)]",
  goal: "max-md:h-[var(--home-goal,147px)] max-md:overflow-hidden max-md:ltr:h-[var(--home-goal,134px)]",
  latest: "max-md:h-[var(--home-latest,444px)] max-md:overflow-hidden",
  hour: "max-md:h-[var(--home-hour,238px)] max-md:overflow-hidden max-md:ltr:h-[var(--home-hour,231px)]",
  carts: "max-md:h-[var(--home-carts,265px)] max-md:overflow-hidden max-md:ltr:h-[var(--home-carts,259px)]",
};

/** In place of what follows it, on a phone whose browser saw this list empty the last time (globals.css): the empty card */
export const NoneShape = ({ of }: { of: "orders" | "products" }) => <Skeleton className={`none-${of} hidden h-[304px] w-full !rounded-[18px] ${of === "products" ? "rtl:h-[280px]" : ""}`} />;

/** The products' list (Products.tsx): four blocks; on a phone the rows themselves, picture, name, stock and price */
export const ProductRowsShape = () => (
  <>
    {[0, 1, 2, 3].map((i) => (
      <Skeleton key={i} className="h-14 w-full max-md:hidden" />
    ))}
    <div className="pt-[8px] md:hidden">
      {["w-52", "w-28", "w-36", "w-32", "w-28", "w-40"].map((w, i) => (
        <div key={i} className="flex h-[90px] items-center gap-3 px-[16px] ltr:h-[82px]">
          <Skeleton className="h-[48px] w-[48px] shrink-0" />
          <div className="flex-1 space-y-[9px]">
            <Skeleton className={`h-3.5 !rounded-md ${w}`} />
            <Skeleton className="h-2.5 w-24 !rounded-md" />
            <Skeleton className="h-3 w-16 !rounded-md" />
          </div>
        </div>
      ))}
    </div>
  </>
);

/** What the wallet's first card holds on a phone (Wallet.tsx): the Bastah card with its caption, the month with its two
    buttons, then the month's two sums, one under the other */
export const WalletCardShape = () => (
  <div className="h-[610px] ltr:h-[596px] md:hidden">
    <Skeleton className="mx-auto h-[164px] w-[260px] !rounded-2xl" />
    <Skeleton className="mx-auto mt-[22px] h-3.5 w-52 !rounded-md" />
    <Skeleton className="mt-[40px] h-5 w-56 !rounded-md ltr:mt-[35px]" />
    <div className="mt-[17px] flex gap-[9.4px]">
      <Skeleton className="h-[44px] w-[126px] !rounded-full ltr:w-[141px]" />
      <Skeleton className="h-[44px] w-[44px] !rounded-full" />
    </div>
    {["mt-[36px]", "mt-[42px]"].map((mt, i) => (
      <div key={mt} className={`space-y-[14px] ${mt}`}>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-5 w-5 !rounded-full" />
          <Skeleton className="h-3.5 w-32 !rounded-md" />
        </div>
        <Skeleton className={i ? "h-7 w-32" : "h-11 w-44"} />
        <Skeleton className="h-3 w-36 !rounded-md" />
      </div>
    ))}
  </div>
);
