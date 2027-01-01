"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { refreshCatalog, useCatalog } from "./catalog";
import { PopStyle, usePopupKeys } from "./popupOver";
import type { PopupView } from "./popupRules";
import { valueOf } from "./popupTemplateRules";
import { PopupTemplate, type PopupAction } from "./popupTemplates";
import { usePrefs } from "./Prefs";
import { PreviewWindow } from "./ThemePopup";
import { applyTheme, findTheme, ownsLook, type ThemeInfo } from "./themes";

/** The theme a theme gift gives (a theme made in Diwan needs the theme store's list first) */
async function giftTheme(id: string): Promise<ThemeInfo | null> {
  if (!id) return null;
  if (!findTheme(id)) await refreshCatalog(true);
  return findTheme(id);
}

/** The card of a pop-up from Bastah's team, over the page: MerchantPopup.tsx decides when it shows, and loads this for it.
    `open()`: whether it is still open. `clicked()`: tells the server one of its buttons was pressed */
export function MerchantPopupCard({ popup, close, open, clicked }: { popup: PopupView; close: () => void; open: () => boolean; clicked: () => void }) {
  const { lang } = usePrefs();
  const router = useRouter();
  /* which themes are free now, for "use" below */
  useCatalog();
  const [previewing, setPreviewing] = useState<ThemeInfo | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const act = async (a: PopupAction) => {
    if (a === "close" || a === "later") return close();
    if (a === "button") {
      clicked();
      return close();
    }
    const theme = await giftTheme(valueOf(popup.slots, "theme"));
    /* pressed twice, or closed while the theme store's list was on its way: done once, or not at all */
    if (!open()) return;
    if (a === "preview") return theme && setPreviewing(theme);
    /* "use": a theme he has (a free one, or one he bought) goes on his store; one he does not own opens in the theme store */
    clicked();
    close();
    /* applyTheme refuses a paid theme the store has not bought (themes.ts unboughtBase): that one opens in the theme store too */
    if (theme && ownsLook(theme.id) && (await applyTheme(theme, lang)).result === "ok") router.push("/themes/mine");
    else router.push("/themes");
  };

  /* while it is open: Esc closes it, Tab stays inside it, the page under it does not scroll, and the focus comes back after */
  usePopupKeys(box, popup, () => {
    /* the theme preview window closes itself first */
    if (!document.querySelector("[data-theme-preview]")) close();
  });

  return (
    <div data-bastah-popup className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]" onClick={close}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="bastah-popup-title" className="dk-pop flex w-full justify-center" onClick={(e) => e.stopPropagation()}>
        <PopupTemplate template={popup.template} slots={popup.slots} lang={lang} titleId="bastah-popup-title" act={(a) => void act(a)} />
      </div>
      {previewing && (
        <div data-theme-preview onClick={(e) => e.stopPropagation()}>
          <PreviewWindow theme={previewing} onClose={() => setPreviewing(null)} />
        </div>
      )}
      <PopStyle />
    </div>
  );
}
