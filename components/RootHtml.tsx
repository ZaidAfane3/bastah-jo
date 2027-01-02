"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

/** The page's <html> element, sent in the page's own language: English for the addresses under /en, Arabic for every other
    (the language each is first drawn in: components/PageLang.tsx). app/layout.tsx is one for every address and can't know which;
    here the address is known while the page is drawn on the server, also when it is drawn ahead of time.
    Only for what is sent: from then on the language and direction belong to the visitor's choice (app/layout.tsx before the
    first paint, then components/Prefs.tsx), so React never changes them again as he goes from page to page. */
export function RootHtml({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "";
  const [en] = useState(path === "/en" || path.startsWith("/en/"));
  return (
    <html lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"} suppressHydrationWarning>
      {children}
    </html>
  );
}
