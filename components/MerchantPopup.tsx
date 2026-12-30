"use client";

import { useEffect, useRef, useState } from "react";
import { isStaffPage } from "./diwan/nav";
import { lateCode } from "./lateCode";
import { merchantCall } from "./merchantApi";
import { serverMode } from "./notifications";
import type { PopupView } from "./popupRules";
import { onPopupSlot, popupSlot, popupSlotChanged, watchStarted } from "./popupSlot";
import { isTemplateId } from "./popupTemplateRules";

type Card = typeof import("./MerchantPopupCard").MerchantPopupCard;

/* A pop-up from Bastah's team (Diwan: /diwan/popups), drawn by its template (components/popupTemplates.tsx) in
   MerchantPopupCard.tsx, whose code (with every theme of Bastah) is loaded only when there is one to show. It is shown
   from the dashboard's shared bar (DashboardBar), so every merchant page can show one: the home page asks for home and
   any-page pop-ups, the other pages for any-page ones only. One at a time, and at most one per page view: each shop sees
   each pop-up once (it is marked seen on the server as soon as it shows), so after one is closed the next one waiting
   shows on the next page. It never lands on something the merchant has started on the page (popupSlot.ts
   pageIsCalm, watchStarted): then it waits for a later page. A rejected document (DocumentRejected.tsx) goes first on the same page: this one waits for
   it to be closed, or for the documents answer to say there is none (a few seconds at most, so a slow or failed answer
   does not hold it back). Signed in only; never in the platform tour, never on staff pages. */

const tell = (id: string, action: "seen" | "clicked") =>
  void merchantCall(`/api/popups/${id}`, "POST", { action }, { leaving: true, fresh: true });

/* how long Bastah's pop-up, once ready, waits for the documents answer before it shows anyway */
const DOC_WAIT = 4000;

export function MerchantPopup() {
  const [popup, setPopup] = useState<PopupView | null>(null);
  const [Card, setCard] = useState<Card | null>(null);
  /* whether this one holds the tab's pop-up place (read when the page goes away, after the state may have moved on) */
  const holds = useRef({ on: false });

  /* asked once per page view, a moment after the page opens */
  useEffect(() => {
    if (!serverMode() || isStaffPage(window.location.pathname, window.location.search)) return;
    let gone = false;
    let stop = () => {};
    let patience = 0;
    const h = holds.current;
    const at = window.location.pathname === "/dashboard" ? "home" : "any";
    /* what the merchant starts on this page from its first draw */
    const watch = watchStarted();
    const timer = window.setTimeout(async () => {
      /* the 2-step one holds the place: this one shows on a later page. A rejected document open or coming is waited for */
      if (popupSlot.open && !popupSlot.doc) return;
      const j = await fetch(`/api/popups?at=${at}`, { cache: "no-store", credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const p = j?.popup as PopupView | null | undefined;
      /* a template this version of the page does not know yet is left for later (not marked seen) */
      if (gone || !p || !isTemplateId(p.template)) return;
      /* its card's code, before it takes the place: not here (no connection, or Bastah was updated since the page opened),
         it is left for a later page, not marked seen */
      const card = await lateCode(() => import("./MerchantPopupCard"));
      if (gone || !card) return;
      let patient = true;
      const show = () => {
        if (gone || popupSlot.open || (patient && popupSlot.doc)) return false;
        stop();
        window.clearTimeout(patience);
        /* the merchant started something here (or a dialog, checkout or drawer is open): it waits for a later page,
           not marked seen */
        if (watch.busy()) return true;
        popupSlot.open = true;
        h.on = true;
        setCard(() => card.MerchantPopupCard);
        setPopup(p);
        void tell(p.id, "seen");
        return true;
      };
      if (show()) return;
      stop = onPopupSlot(show);
      /* the documents answer is slow: this one shows anyway, and a rejection that comes later waits for it to close */
      patience = window.setTimeout(() => {
        patient = false;
        show();
      }, DOC_WAIT);
    }, 1200);
    return () => {
      gone = true;
      window.clearTimeout(timer);
      window.clearTimeout(patience);
      stop();
      watch.stop();
      /* leaving the page while it is open (the browser's back) frees the tab for the next one */
      if (h.on) popupSlot.open = false;
      h.on = false;
    };
  }, []);

  /* closed: the place is free, and a rejected document waiting behind it shows now */
  const close = () => {
    holds.current.on = false;
    popupSlot.open = false;
    setPopup(null);
    popupSlotChanged();
  };

  if (!popup || !Card) return null;
  return <Card popup={popup} close={close} open={() => holds.current.on} clicked={() => tell(popup.id, "clicked")} />;
}
