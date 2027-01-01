"use client";

import { usePathname } from "next/navigation";
import { SiteMeta } from "../useSiteContent";
import { sitePageDescription, sitePageTitle } from "./pageTitles";
import { sitePageOf } from "./sitePages";
import type { Bi } from "./words";

/** Keeps a website page's title and description in the language on screen: the same ones its metadata was sent with
    (sitePageMeta in SitePage.tsx), found by the page's address */
export function SitePageHead({ name, description }: { name: Bi; description: Bi }) {
  const pathname = usePathname();
  const path = sitePageOf(pathname) ?? pathname;
  return <SiteMeta page={{ title: { en: sitePageTitle(path, name, "en"), ar: sitePageTitle(path, name, "ar") }, description: sitePageDescription(path, description) }} />;
}
