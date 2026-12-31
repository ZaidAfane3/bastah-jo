import { Skeleton } from "./Skeleton";

/* The store designer's placeholder, shown while it opens. A store's own loading screen is the store itself, drawn from its
   design with its words and pictures held back (StorefrontTheme `skeleton`, globals.css [data-sf-skeleton]). */

/* Drawn as the designer draws itself (components/designer, measured at 1440 x 900): the 45px top bar (Theme store, the
   theme's name and chip, the page choice; undo/redo, the note, Save, more, language, Preview, Exit), the 48px icon rail,
   the 320px panel (Page header, the open Page elements with its rows and Add element, Page footer, the note at its foot)
   and the canvas whose store preview fills the space beside the panel (20px around it). The "not ready to sell" list
   over it is left out: only a store not ready yet has it.
   On a phone (measured at 390 x 844), as there: the bar is the way back, the page, undo and redo, the menu and Save; under it
   the three kinds of settings and the Settings / Preview switch in one row; then the settings on the whole screen, no
   canvas. */
export function DesignerSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="dash flex h-screen flex-col overflow-hidden bg-page max-md:h-dvh">
      {/* Top bar */}
      <div className="flex h-[45px] shrink-0 items-center gap-[11px] border-b border-fg/10 bg-card px-4 max-md:h-[56px] max-md:gap-1 max-md:px-2">
        <div className="grid h-[44px] w-[44px] shrink-0 place-items-center md:hidden">
          <Skeleton className="h-5 w-5 !rounded-md" />
        </div>
        <Skeleton className="h-[34px] w-[119px] !rounded-lg max-md:hidden" />
        <Skeleton className="h-4 w-24 !rounded-md max-md:hidden" />
        <Skeleton className="h-5 w-20 !rounded-full max-md:hidden" />
        <Skeleton className="h-[34px] w-[114px] !rounded-lg max-md:h-[44px] max-md:w-0 max-md:flex-1 max-md:!rounded-xl" />
        <div className="flex-1 max-md:hidden" />
        <div className="flex h-[44px] w-[112px] shrink-0 items-center justify-around md:hidden">
          <Skeleton className="h-5 w-5 !rounded-md" />
          <Skeleton className="h-5 w-5 !rounded-md" />
          <Skeleton className="ms-1 h-1.5 w-5 !rounded-full" />
        </div>
        <Skeleton className="h-[44px] w-[52px] shrink-0 !rounded-xl rtl:w-[48px] md:hidden" />
        <Skeleton className="hidden h-6 w-[68px] !rounded-md md:block" />
        <Skeleton className="hidden h-6 w-[200px] !rounded-md xl:block" />
        <Skeleton className="h-[34px] w-[137px] max-md:hidden" />
        <Skeleton className="h-[34px] w-[34px] !rounded-lg max-md:hidden" />
        <Skeleton className="hidden h-[34px] w-[56px] !rounded-lg md:block" />
        <Skeleton className="h-[34px] w-[99px] !rounded-lg max-md:hidden" />
        <Skeleton className="h-[34px] w-[72px] !rounded-lg max-md:hidden" />
      </div>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        {/* Icon rail */}
        <div className="hidden w-12 shrink-0 flex-col items-center gap-2 border-e border-fg/10 bg-card px-2 pt-[11px] max-md:flex max-md:h-[55px] max-md:w-full max-md:flex-row max-md:border-b max-md:border-e-0 max-md:pt-0 lg:flex">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className={`h-9 w-9 max-md:h-[44px] max-md:w-[44px] ${i === 3 ? "max-md:hidden" : ""}`} />
          ))}
          <Skeleton className="ms-auto h-[46px] w-[149px] rtl:w-[140px] md:hidden" />
        </div>
        {/* Panel */}
        <div className="hidden w-[320px] shrink-0 flex-col border-e border-fg/10 bg-card max-md:flex max-md:min-h-0 max-md:w-full max-md:flex-1 max-md:border-e-0 lg:flex">
          <div className="min-h-0 flex-1 overflow-hidden">
            <div className="flex h-[46px] items-center justify-between border-b border-fg/10 px-[15px]">
              <Skeleton className="h-4 w-24 !rounded-md" />
              <Skeleton className="h-5 w-5 !rounded-full" />
            </div>
            <div className="border-b border-fg/10 px-[15px] pb-[15px]">
              <div className="flex h-[46px] items-center justify-between max-md:h-[45px]">
                <Skeleton className="h-4 w-28 !rounded-md" />
                <Skeleton className="h-5 w-5 !rounded-full" />
              </div>
              <Skeleton className="h-3 w-full !rounded-md max-md:hidden" />
              <Skeleton className="mb-4 mt-2 h-3 w-1/3 !rounded-md max-md:hidden" />
              <div className="space-y-[7px] max-md:space-y-[5px]">
                {["h-[58px]", "h-11", "h-11", "h-11", "h-11", "h-[34px]"].map((h, i) => (
                  <Skeleton key={i} className={`${h} w-full !rounded-[10px] max-md:h-[54px]`} />
                ))}
              </div>
              <Skeleton className="mt-[15px] h-[42px] w-full max-md:mt-[11px] max-md:h-[43px] !rounded-[10px]" />
            </div>
            <div className="flex h-[46px] items-center justify-between border-b border-fg/10 px-[15px]">
              <Skeleton className="h-4 w-24 !rounded-md" />
              <Skeleton className="h-5 w-5 !rounded-full" />
            </div>
          </div>
          <div className="shrink-0 border-t border-fg/10 p-3 max-md:flex max-md:h-[37px] max-md:items-center max-md:py-0 max-md:pe-14">
            <Skeleton className="h-[90px] w-full !rounded-lg max-md:hidden" />
            <Skeleton className="mt-2 h-3 w-5/6 !rounded-md max-md:mt-0" />
            <Skeleton className="mt-2 h-3 w-2/3 !rounded-md max-md:hidden" />
          </div>
        </div>
        {/* Canvas: the store preview across the space beside the panel */}
        <div className="min-w-0 flex-1 bg-soft p-5 max-md:hidden">
          <div className="h-full overflow-hidden rounded-[18px] border border-dk-line bg-card px-7">
            <div className="flex h-[68px] items-center gap-3">
              <Skeleton className="h-9 w-9 !rounded-full" />
              <Skeleton className="h-9 w-9 !rounded-full" />
              <Skeleton className="h-6 w-40 !rounded-md" />
              <Skeleton className="mx-auto h-10 w-2/5 !rounded-full" />
              <Skeleton className="h-10 w-20 !rounded-full" />
            </div>
            <Skeleton className="mt-5 h-[274px] w-full !rounded-[22px]" />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Skeleton className="h-[68px] w-full !rounded-[22px]" />
              <Skeleton className="h-[68px] w-full !rounded-[22px]" />
            </div>
            <Skeleton className="mt-12 h-7 w-44 !rounded-md" />
          </div>
        </div>
      </div>
    </div>
  );
}
