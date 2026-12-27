"use client";

import { createContext, useContext, type ReactNode } from "react";
import { usePublicSettings, useSettingsHeard } from "./platformPublic";

/* Diwan's "Bastah in Claude" switch (claude_connect) as the server read it when it drew the page: around every page of the
   website (HomePage.tsx, site/SitePage.tsx), so any part of one knows the switch from the first paint, in the HTML a
   search engine or an AI app reads too. */
const ClaudeSeedContext = createContext<boolean | null>(null);

export function ClaudeSeed({ on, children }: { on: boolean; children: ReactNode }) {
  return <ClaudeSeedContext.Provider value={on}>{children}</ClaudeSeedContext.Provider>;
}

/** Whether the switch is on: the server's reading until the browser has heard the real value, so nothing comes and goes
    once the page is open. On a page without <ClaudeSeed> it is what the browser knows (off on the server). */
export function useClaudeOn(): boolean {
  const live = usePublicSettings().claude_connect.on;
  const heard = useSettingsHeard();
  const seed = useContext(ClaudeSeedContext);
  return heard || seed === null ? live : seed;
}
