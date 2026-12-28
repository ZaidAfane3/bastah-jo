"use client";

import { usePathname } from "next/navigation";
import { lazy, Suspense, useEffect, useState } from "react";
import { sitePageOf } from "./site/sitePages";

/** A shimmering placeholder block. Size and shape come from className. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton rounded-xl ${className}`} />;
}

/* The landing page's skeleton (and the website header's): the same frame as the real page (components/home.css: the
   73 px header, the 1240 px column, the hero's sizes) on the white page, in Silver blocks that shimmer to the Line colour
   (globals.css .skeleton gives the motion and stops it for reduced motion). Tailwind only, so the loading screen does not
   pull in home.css (it is drawn on every page's first load by SkeletonOverlay). The words of the landing page and its
   header are fixed (components/siteContent.ts), so each line's block has that line's length at the desktop size, in
   Arabic (rtl:) or English (ltr:), and the title's sizes follow the real font size (em of clamp(42px,6.6vw,92px)). The
   other website pages draw theirs from their own page (components/site/SiteSkeleton.tsx). */
const SILVER: React.CSSProperties = {
  background: "linear-gradient(100deg, rgb(var(--silver)) 30%, rgb(var(--divider)) 50%, rgb(var(--silver)) 70%)",
  backgroundSize: "300% 100%",
};
function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton shrink-0 rounded-xl ${className}`} style={SILVER} />;
}
/** a line of words: a bar of the words' height in a box of the line's */
const Bar = ({ className = "" }: { className?: string }) => <Bone className={`!rounded-md ${className}`} />;

/** One item of the header's menu (home.css .nav > a: 44 px tall, 14 px each side); `width` is the item's, in Arabic and
    English; `menu` adds the little arrow of Solutions */
function NavItem({ width, menu = false }: { width: string; menu?: boolean }) {
  return (
    <div className={`flex h-11 items-center gap-1.5 px-3.5 ${width}`}>
      <Bar className="h-3 flex-1" />
      {menu && <Bar className="h-2 w-3.5" />}
    </div>
  );
}

/** The website's header (components/Nav.tsx, home.css .hdr): the logo, the three menu items (Solutions, Themes,
    Pricing; «بسطة في كلود» comes with Diwan's switch and is not drawn), then the language, "Log in" and "Start free", which are
    words, not buttons; on the header's own colour (Neutral at 86%). Under 1081 px only the logo, the language and the menu
    button, like the real one. */
function SiteBar() {
  return (
    <div className="relative z-10 h-[73px] bg-[rgb(var(--neutral)/.86)]">
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center gap-5 px-[18px] min-[521px]:px-6">
        <Bone className="h-[46px] w-[83px] !rounded-lg" />
        <div className="ms-[18px] hidden items-center gap-1 min-[1081px]:flex">
          <NavItem width="w-[94px] ltr:w-[118px]" menu />
          <NavItem width="w-[78px] ltr:w-[87px]" />
          <NavItem width="w-[76px] ltr:w-[82px]" />
        </div>
        <div className="ms-auto flex items-center gap-[18px]">
          <div className="flex h-11 w-[99px] items-center gap-1.5 px-3 ltr:w-[91px]">
            <Bone className="h-[18px] w-[18px] !rounded-full" />
            <Bar className="h-3 flex-1" />
          </div>
          <div className="hidden h-11 w-[127px] items-center px-3 ltr:w-[71px] min-[1081px]:flex">
            <Bar className="h-3 flex-1" />
          </div>
          <div className="hidden h-11 w-[69px] items-center px-0.5 ltr:w-[77px] min-[1081px]:flex">
            <Bar className="h-3 flex-1" />
          </div>
          <Bone className="h-[46px] w-[46px] !rounded-full min-[1081px]:hidden" />
        </div>
      </div>
    </div>
  );
}

/* the soft Lavender glow the real tops have behind their words (home.css .hero:before, .phero:before) */
const GLOW = <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(600px_380px_at_50%_0%,rgb(var(--lavender)/.10),transparent_70%)]" />;

/** where the ring's balls stand when it rests (components/StoreHub.tsx `pose`), in % of the drawing: centre x and y, size */
const HUB_BALLS = [[50, 79.9, 15.7], [17.3, 67, 14.5], [10.9, 42.8, 12.2], [26.1, 25.1, 10.5], [50, 19.1, 10], [73.9, 25.1, 10.5], [89.1, 42.8, 12.2], [82.7, 67, 14.5]];

/** Mirrors the top of the landing page (components/Hero.tsx): the header, the small label, the title on two lines, the
    short text (two lines), the two text links, the registered-company line, and the sentence beside Bastah's logo
    with its ring of eight balls (components/StoreHub.tsx). Also the loading screen of /your-store. */
function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="relative min-h-screen overflow-hidden bg-card">
      {GLOW}
      <SiteBar />
      <div className="relative px-[18px] pt-[clamp(44px,6vw,88px)] min-[521px]:px-6">
        <div className="mx-auto flex max-w-[980px] flex-col items-center">
          <Bone className="h-[30px] w-[193px] !rounded-full ltr:w-[251px]" />
          {/* the title: its line boxes are the real ones (1.48 em in Arabic, with the calligraphic word; 1.12 em in English) */}
          <div className="mt-[22px] flex w-full flex-col items-center text-[clamp(42px,6.6vw,92px)]">
            <div className="flex h-[1.48em] w-full items-center justify-center ltr:h-[1.12em]">
              <Bar className="h-[0.78em] w-[8.4em] max-w-full" />
            </div>
            <div className="flex h-[1.48em] w-full items-center justify-center ltr:h-[1.12em]">
              <Bar className="h-[0.78em] w-[2.63em] max-w-full ltr:w-[7.9em]" />
            </div>
          </div>
          {/* the short text (home.css .hero__copy .lead: 30 px under the title, 640 px wide) */}
          <div className="mt-[30px] flex w-full max-w-[640px] flex-col items-center text-[clamp(18px,1.6vw,21px)]">
            <div className="flex h-[1.75em] w-full items-center justify-center ltr:h-[1.65em]">
              <Bar className="h-[0.75em] w-[17.6em] max-w-full ltr:w-[20em]" />
            </div>
            <div className="flex h-[1.75em] w-full items-center justify-center ltr:h-[1.65em]">
              <Bar className="h-[0.75em] w-[17em] max-w-full ltr:w-[19em]" />
            </div>
          </div>
          {/* the two text links (home.css .actions, .btn--lg) */}
          <div className="mt-8 flex flex-wrap justify-center gap-x-[34px] gap-y-3.5">
            <div className="flex h-[52px] w-[195px] items-center ltr:w-[272px]">
              <Bar className="h-4 flex-1" />
            </div>
            <div className="flex h-[52px] w-[122px] items-center ltr:w-[130px]">
              <Bar className="h-4 flex-1" />
            </div>
          </div>
          {/* the registered-company line (home.css .hero__note) with its map pin at the start (.rgp: 88 px wide, 72 px on
              phones, where the words wrap to two lines); the bone is the pin's flag, which the picture never mirrors */}
          <div className="flex h-[113px] items-start gap-[18px] pt-[18px] max-[600px]:h-[96px] max-[600px]:gap-[14px]">
            <div className="relative h-[95px] w-[88px] shrink-0 max-[600px]:h-[78px] max-[600px]:w-[72px]">
              <Bone className="absolute left-[19px] top-[11px] h-[43px] w-[60px] !rounded-md max-[600px]:left-[16px] max-[600px]:top-[9px] max-[600px]:h-[35px] max-[600px]:w-[49px]" />
            </div>
            <div className="flex h-[95px] w-[286px] items-center ltr:w-[385px] max-[600px]:h-[78px] max-[600px]:w-[200px] ltr:max-[600px]:w-[200px]">
              <Bar className="h-3 flex-1" />
            </div>
          </div>
        </div>
        {/* the sentence, and the logo's ball with the eight around it: side by side from 1000 px (home.css .hub) */}
        <div className="mx-auto mt-[clamp(48px,6vw,84px)] flex max-w-[1192px] flex-col items-center gap-5 pb-[clamp(24px,4vw,56px)] min-[1000px]:flex-row min-[1000px]:justify-between">
          <div className="flex w-full flex-col items-center gap-6 min-[1000px]:w-[34%] min-[1000px]:items-start">
            <Bar className="h-9 w-[300px] max-w-full min-[1000px]:h-12" />
            <Bar className="h-9 w-[180px] max-w-full min-[1000px]:h-12" />
          </div>
          <div dir="ltr" className="relative aspect-square w-[min(100vw-60px,440px)] shrink-0 min-[1000px]:w-[clamp(540px,51vw,640px)]">
            <Bone className="absolute inset-[33.5%] !rounded-full" />
            {HUB_BALLS.map(([x, y, size]) => (
              <div key={`${x} ${y}`} className="absolute aspect-square" style={{ left: `${x - size / 2}%`, top: `${y - size / 2}%`, width: `${size}%` }}>
                <Bone className="h-full w-full !rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* The other website pages' loading screens are drawn from their own pages (components/site/SiteSkeleton.tsx, which
   brings the website's styles with it): loaded only when one of them is opened, so the other pages never fetch it */
const SitePageScreen = lazy(() => import("./site/SiteSkeleton").then((m) => ({ default: m.RouteSiteSkeleton })));

/** The loading screen of app/loading.tsx, by the address (it covers the addresses that have none of their own, and is
    also drawn first, for a moment, while a page's own one is on its way): the landing page and /your-store get the
    landing page's; a website page (components/site/sitePages.ts, Arabic or /en), the privacy policy and the terms get
    their own, with the website's header while it comes; any other page only the app's page colour, as no shape could be
    sure to match it. */
export function RouteSkeleton() {
  const path = (usePathname() ?? "/").replace(/(.)\/+$/, "$1");
  const page = sitePageOf(path);
  if (page === "/" || path === "/your-store") return <PageSkeleton />;
  const legal = path === "/privacy" || path === "/terms" ? path : null;
  if (page || legal) {
    return (
      <Suspense
        fallback={
          <div role="status" aria-label="Loading" className={`min-h-screen ${legal ? "bg-page" : "bg-card"}`}>
            <SiteBar />
          </div>
        }
      >
        <SitePageScreen page={(page ?? legal)!} lang={path === "/en" || path.startsWith("/en/") ? "en" : undefined} />
      </Suspense>
    );
  }
  return <div role="status" aria-label="Loading" className="min-h-screen bg-page" />;
}


/**
 * Covers the page until fonts and saved preferences are ready, then fades out.
 * The real content stays in the DOM underneath, so nothing is hidden from
 * search engines or from visitors without JavaScript (see the noscript rule).
 */
export function SkeletonOverlay() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    let cancelled = false;
    /* only as long as the fonts take (no fixed wait when they are already in), and never more than 1.2 s on a slow line */
    const fonts = document.fonts?.ready ?? Promise.resolve();
    const longest = new Promise((r) => setTimeout(r, 1200));
    Promise.race([fonts, longest]).then(() => {
      if (!cancelled) setVisible(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* The skeleton mirrors the landing page, so only show it there (in Arabic and in English). */
  if (!mounted || (pathname !== "/" && pathname !== "/en")) return null;

  return (
    <div
      data-skeleton-overlay
      onTransitionEnd={() => !visible && setMounted(false)}
      className={`fixed inset-0 z-[100] overflow-hidden bg-page transition-opacity duration-500 ${
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <PageSkeleton />
    </div>
  );
}
