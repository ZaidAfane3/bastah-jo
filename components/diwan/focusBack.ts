/** Puts the focus back in a dialog that stayed open after its answer came. The button pressed was off meanwhile, so the
    browser dropped the focus to the page, where Escape and Tab no longer reach the dialog. Back to `last` (what had it),
    else the field the dialog opens on, else the dialog itself. The focus is left alone where it still is on something. */
export function focusBack(panel: HTMLElement, last: HTMLElement | null): void {
  const usable = (el: HTMLElement | null) => !!el && el.isConnected && panel.contains(el) && !el.matches(":disabled") && !el.closest("[inert]");
  const at = document.activeElement as HTMLElement | null;
  if (at && at !== document.body && !(panel.contains(at) && !usable(at))) return;
  ([last, panel.querySelector<HTMLElement>("[data-autofocus]")].find(usable) ?? panel).focus();
}
