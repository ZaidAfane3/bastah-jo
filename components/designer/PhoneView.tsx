"use client";

import { useEffect, useRef } from "react";
import type { Lang } from "../content";
import { dc } from "./copy";
import { DeviceSwitch } from "./Canvas";
import { DESIGN_NOW_CHANGED, DESIGN_NOW_PARAM, STAFF_NOW } from "../storefront/designNow";

/* The width of the phone the store is shown on (a common phone, as the store's own phone layout is drawn for) */
const PHONE_W = 390;
const PHONE_H = 844;

/** The store as a phone shows it, inside the designer: the merchant's own preview (/preview, the page the Preview button
    opens) in a frame the width of a phone, so the store draws exactly its phone layout (the screen width decides parts of
    it, which the computer canvas can't fake). It shows the design as it is in the designer now, unsaved changes too, and
    follows each change (designNow.ts): `version` (the draft) changes with the design, `sample` with the sample products.
    The frame can be used like a customer's phone (menus, the cart, product pages); editing by clicking stays on the
    computer view. `staff`: the starter template or a Diwan theme, through the template's own preview (a page staff may open
    without a merchant's sign-in). */
export function PhoneView({ lang, version, sample, staff = false, onComputer }: { lang: Lang; version: unknown; sample: boolean; staff?: boolean; onComputer: () => void }) {
  const t = dc[lang].canvas;
  const frame = useRef<HTMLIFrameElement>(null);

  /* each change of the design: the frame reads it again (a short wait, so typing does not draw it on every key) */
  useEffect(() => {
    const id = setTimeout(() => frame.current?.contentWindow?.postMessage(DESIGN_NOW_CHANGED, window.location.origin), 200);
    return () => clearTimeout(id);
  }, [version, sample, lang]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-soft">
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-auto p-5 max-sm:p-0 [background-image:radial-gradient(rgb(var(--fg)/0.14)_1px,transparent_1px)] [background-size:16px_16px]">
        <p className="mb-3 max-w-md text-center text-xs leading-relaxed text-muted max-sm:hidden">{t.phoneNote}</p>
        {/* a phone's outline around the store, as tall as the room allows (a phone's height at most); on a phone there is no
            outline: the store fills the screen's width */}
        <div className="flex min-h-[480px] flex-1 rounded-[2.75rem] bg-fg p-3 shadow-2xl ring-1 ring-black/10 max-sm:min-h-0 max-sm:w-full max-sm:!max-h-none max-sm:rounded-none max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none max-sm:ring-0" style={{ maxHeight: PHONE_H + 24 }}>
          <iframe
            ref={frame}
            src={staff ? STAFF_NOW : `/preview?${DESIGN_NOW_PARAM}=1`}
            title={t.phone}
            className="block h-full rounded-[2rem] bg-white max-sm:!w-full max-sm:rounded-none"
            style={{ width: PHONE_W }}
          />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 border-t border-fg/10 bg-card px-2 py-0.5 lg:hidden">
        <DeviceSwitch lang={lang} phone set={(on) => !on && onComputer()} />
        <p className="min-w-0 flex-1 truncate px-1 text-xs text-muted sm:hidden">{t.phoneNoteShort}</p>
      </div>
    </div>
  );
}
