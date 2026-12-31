"use client";

import { usePageAddress } from "./pageAddressHere";
import { isStoreAddress } from "./safe";
import { SkeletonOverlay as Overlay } from "./Skeleton";

/** The home page's loading screen over the page (Skeleton.tsx says when), never over a store, whichever address the store
    is at: at its merchant's own domain it is at "/" too (pageAddressHere.ts) */
export function SkeletonOverlay() {
  return isStoreAddress(usePageAddress()) ? null : <Overlay />;
}
