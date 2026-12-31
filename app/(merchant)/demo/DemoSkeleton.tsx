import { DashSkeleton } from "@/components/DashSkeleton";

/* The platform tour's loading screen (/demo opens the tour's dashboard): the dashboard's own (components/DashSkeleton.tsx)
   with room for the dark tour bar the dashboard shows under its top bar during the tour (components/DemoBoot.tsx
   DemoStrip, 43 px tall, 59 px on a phone: its two buttons), so the content does not move down
   when the dashboard arrives. The tour's store has a known name: in English it takes the greeting a second line on a
   phone under 402px (its height with the date over it, one row or two). The bar is drawn in its own colour with quiet blocks for its words. */
export function DemoSkeleton() {
  return (
    <div className="relative [&_.dk-top]:mb-[43px] max-md:[&_.dk-top]:mb-[59px] [&_.tour-room]:!hidden ltr:max-[401px]:[--home-greet:123.4px] ltr:max-[363px]:[--home-greet:163.6px] [--home-goal:87px]">
      <DashSkeleton variant="home" />
      <div aria-hidden className="absolute inset-x-0 top-[63px] z-[36] flex h-[43px] max-md:top-[67px] max-md:h-[59px] items-center justify-center gap-x-4 bg-brand-dark px-5 md:px-10 lg:start-[var(--side-w)]">
        <span className="h-3.5 w-[165px] rounded-md bg-white/20 max-md:hidden" />
        <span className="flex gap-2">
          <span className="h-[30px] w-[103px] rounded-lg bg-white/30 max-md:h-[44px] max-md:w-[126px] max-md:ltr:w-[152px]" />
          <span className="h-[30px] w-[80px] rounded-lg border border-white/30 max-md:h-[44px] max-md:w-[91px] max-md:ltr:w-[103px]" />
        </span>
      </div>
    </div>
  );
}
