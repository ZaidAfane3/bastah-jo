"use client";

import { useEffect, useRef } from "react";
import { jordanParts } from "./jordanTime";

/** The year in Amman now, for the website's footer. The pages are made ahead of time and made again at most an hour after
    (their `revalidate`), so the year is in what is sent, without scripts, and follows the calendar without a deploy. A page
    made before midnight on 31 December and opened after it still says the old year: suppressHydrationWarning lets React take
    it as it is, and the effect puts the new one. Only forward, so a phone with a wrong date can't take it back. */
export function SiteYear() {
  const el = useRef<HTMLSpanElement>(null);
  const year = jordanParts(Date.now()).y;
  useEffect(() => {
    if (el.current && year > Number(el.current.textContent)) el.current.textContent = String(year);
  }, [year]);
  return (
    <span ref={el} suppressHydrationWarning>
      {year}
    </span>
  );
}
