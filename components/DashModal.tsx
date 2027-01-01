"use client";

import { useEffect, useRef } from "react";
import { holdScroll, PHONE } from "./scrollLock";

/* The dashboard's pop-up with a title, a body that scrolls and a row of buttons at the bottom (Marketing > Campaigns' form
   and details, Customer notifications' editor). Escape, the close button or a press outside closes it; it takes the
   focus to the element marked data-autofocus and gives it back to what opened it; the page behind doesn't scroll.
   `wide`: room for two columns side by side. `className`: added to the pop-up's box (the home page's "store open" one
   comes in with its own entrance, StoreOpenedPopup.tsx). `locked`: it can't be closed yet (Escape, a press outside and the
   close button do nothing, the button shows as unavailable), for a notice that must stay a few seconds
   (designer/EnglishNotice.tsx). `bare`: only the box and its close button (class paid__x), for a pop-up that draws everything
   else itself (PaymentAccepted.tsx), its title too, with `labelId` on it. No inner scrolling, so a drawing may stick out of
   the box: on a short screen the whole pop-up scrolls. */
export function DashModal({ title, onClose, children, footer, labelId, closeLabel, wide = false, className = "", locked = false, bare = false }: {
  title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; labelId: string; closeLabel: string; wide?: boolean; className?: string; locked?: boolean; bare?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(onClose);
  live.current = locked ? () => {} : onClose;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = box.current?.querySelector<HTMLElement>("[data-autofocus]");
    /* a bare pop-up's own title: the focus must not scroll what is above it away */
    if (first) first.focus({ preventScroll: bare });
    else if (box.current && window.matchMedia?.(PHONE).matches) {
      /* a pop-up that opens no keyboard on a phone: the box itself has the focus, so a screen reader is in it */
      box.current.tabIndex = -1;
      box.current.style.outline = "none";
      box.current.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && live.current();
    document.addEventListener("keydown", onKey);
    const freeScroll = holdScroll();
    return () => {
      document.removeEventListener("keydown", onKey);
      freeScroll();
      if (opener?.isConnected) opener.focus();
    };
  }, [bare]);
  const press = (e: React.MouseEvent) => {
    /* else the press itself takes the focus away again, after the pop-up gave it back */
    if (bare) e.preventDefault();
    live.current();
  };
  const x = (look: string) => (
    <button type="button" onClick={() => live.current()} disabled={locked} aria-label={closeLabel} className={`${look} disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-5 w-5"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  );
  return (
    /* on a phone one column of the screen's own width: a long line (a campaign's link) is cut, it never widens the box */
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-3 max-md:grid-cols-[minmax(0,1fr)] sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && press(e)}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={labelId} className={`dash my-6 flex w-full max-sm:my-0 ${bare ? "" : "max-h-[calc(100dvh-5rem)] max-sm:max-h-[calc(100dvh-1.5rem)]"} ${wide ? "max-w-4xl" : "max-w-xl"} flex-col rounded-3xl bg-card text-fg shadow-2xl ring-1 ring-fg/10 ${className}`}>
        {bare ? (
          <>
            {x("paid__x")}
            {children}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-fg/10 px-6 py-4 max-sm:px-4 max-sm:py-2.5">
              <h2 id={labelId} className="text-lg font-bold">{title}</h2>
              {x("grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-soft hover:text-fg disabled:hover:text-muted")}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 max-sm:px-4 max-sm:py-4">{children}</div>
            {footer && <div className="flex flex-wrap items-center gap-2 border-t border-fg/10 px-6 py-4 max-sm:px-4 max-sm:py-3">{footer}</div>}
          </>
        )}
      </div>
    </div>
  );
}
