import { Skeleton } from "./Skeleton";

/* A theme's card before the themes are read, on a phone: one shape for the loading screens of the two themes pages
   (DashSkeleton.tsx) and for the pages themselves (ThemeStore.tsx, MyThemes.tsx), so the card's parts stay where they are
   from the first moment to the last. Arabic letters are taller, so a line of words is too (rtl:). */

/** The theme store's: the picture, the name over the price, the eye beside the main button */
export function ThemeCardShape() {
  return (
    <div aria-hidden className="min-w-0 md:hidden">
      <Skeleton className="h-[222px] w-full !rounded-[18px] sm:h-[442px]" />
      <div className="mt-[11px] flex h-[22px] items-center rtl:h-[24px]">
        <Skeleton className="h-3.5 w-16 !rounded-md" />
      </div>
      <div className="mt-1 flex h-[21px] items-center">
        <Skeleton className="h-3 w-12 !rounded-md" />
      </div>
      <div className="mt-[11px] flex gap-1.5">
        <Skeleton className="h-[44px] w-[44px] shrink-0 !rounded-full" />
        <Skeleton className="h-[44px] min-w-0 flex-1 !rounded-full" />
      </div>
    </div>
  );
}

/** My themes' card, inside its frame: the store's name and its two round buttons, its labels, the two lines about it, its
    buttons and "Make a copy". `first`: the design every store starts with, always the first one, with a line under its
    picture and both its labels */
export function MyThemeCardShape({ first }: { first: boolean }) {
  return (
    <div aria-hidden className="md:hidden">
      <Skeleton className="h-[230px] w-full !rounded-[18px]" />
      {first && (
        <div className="flex h-[23px] items-end px-2 rtl:h-[29px]">
          <Skeleton className="mb-1 h-3 w-36 !rounded-md rtl:w-28" />
        </div>
      )}
      <div className="px-2 pb-[5px] pt-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className={`me-0.5 h-5 !rounded-md ${first ? "w-[131px]" : "w-[138px] rtl:w-[112px]"}`} />
          <Skeleton className="h-[44px] w-[44px] !rounded-full" />
          <Skeleton className="h-[44px] w-[44px] !rounded-full" />
          <Skeleton className={`h-[23px] !rounded-full ${first ? "w-[52px] rtl:w-[81px]" : "w-20"}`} />
          {first && <Skeleton className="h-[23px] w-[95px] !rounded-full" />}
        </div>
        <div className="mt-1.5 flex h-[20px] items-center rtl:h-[25px]">
          <Skeleton className="h-3 w-3/4 !rounded-md rtl:w-1/2" />
        </div>
        <div className="mt-1 flex h-[15px] items-center rtl:h-[21px]">
          <Skeleton className="h-2.5 w-2/3 !rounded-md" />
        </div>
        <div className="flex gap-2 pt-4">
          {!first && <Skeleton className="h-[44px] w-[125px] !rounded-full" />}
          <Skeleton className="h-[44px] w-[100px] !rounded-full rtl:w-[83px]" />
        </div>
        <div className="mt-[9px] flex h-[44px] items-center gap-2">
          <Skeleton className="h-5 w-5 !rounded-md" />
          <Skeleton className="h-3 w-[72px] !rounded-md rtl:w-[60px]" />
        </div>
      </div>
    </div>
  );
}
