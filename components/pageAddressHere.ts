"use client";

import { usePathname, useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { isStoreAddress } from "./safe";

/** The page's own address, the same on the server and in the browser, for what is drawn on every page (app/layout.tsx).
    At a merchant's own domain his store is at "/", as Bastah's home page is at Bastah's (middleware.ts ownDomainVisit):
    the server draws it from /<link name>, but the browser, which knows only "/", took it for the home page. It drew that
    page's loading screen over the store, so the page didn't match what the server sent (React error 418) and was thrown
    away and drawn again. The part of app/ the page is from says which one it is: app/[slug], or none for the home page. */
export function usePageAddress(): string {
  const path = usePathname() ?? "";
  const part = useSelectedLayoutSegment();
  return path === "/" && part && isStoreAddress(`/${part}`) ? `/${part}` : path;
}

/** What is drawn over Bastah's own pages (app/layout.tsx), never over a store, whichever address it is at */
export function BastahsPage({ children }: { children: ReactNode }) {
  return isStoreAddress(usePageAddress()) ? null : children;
}
