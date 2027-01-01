"use client";

import { usePathname } from "next/navigation";
import { usePageAddress } from "./pageAddressHere";
import { SkeletonOverlay as Overlay } from "./Skeleton";

/** The home page's loading screen over the page (Skeleton.tsx says when), never over another page that is at "/": a store at
    its merchant's own domain, or the "not found" of a domain with no store (pageAddressHere.ts) */
export function SkeletonOverlay() {
  return usePageAddress() === (usePathname() ?? "") ? <Overlay /> : null;
}
