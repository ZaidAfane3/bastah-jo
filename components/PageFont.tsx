"use client";

import { preload } from "react-dom";
import { usePageAddress } from "./pageAddressHere";
import { isStoreAddress } from "./safe";

/** Bastah's own font, on every page but a store's: a store asks for the font it is drawn in (app/[slug]/page.tsx) */
export function PageFont({ files }: { files: string[] }) {
  /* (so the page's words are drawn in their own letters sooner) */
  if (!isStoreAddress(usePageAddress())) for (const f of files) preload(f, { as: "font", type: "font/woff2", crossOrigin: "" });
  return null;
}
