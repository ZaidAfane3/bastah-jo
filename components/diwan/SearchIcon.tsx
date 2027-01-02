"use client";

import { useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DkIcon } from "../dash/Icon";
import { useT } from "./ui";

/** What a page can ask of its search from elsewhere (the top bar's Ctrl K) */
export type SearchHandle = { open: () => void };

/* Every search in Diwan (owner, 1 Jan 2027: a search icon, not a big form): a round button with the search icon that
   opens into the box, in place, and is the button again once it is left empty. While something is typed it stays open,
   also when the page opens with a search in its address, so a list is never narrowed without the words being seen.
   Escape clears it, closes it and goes back to the button. searchIcon.test.ts keeps every other search box out of
   Diwan. */
export function SearchIcon({
  label,
  placeholder,
  value,
  onChange,
  onSearch,
  maxLength,
  room = "sm:w-72",
  keys,
  inputProps,
  children,
  ref,
}: {
  /** the button's name, and the box's */
  label: string;
  placeholder: string;
  value: string;
  onChange: (q: string) => void;
  /** a search that runs when asked (Enter, "Find"), not while typing. Run with "" when the box is cleared */
  onSearch?: (q: string) => void;
  maxLength?: number;
  /** the open box's width from 640px up; on a phone it takes the room left in its line */
  room?: string;
  /** the keys that open it too, shown when the pointer rests on the button */
  keys?: string;
  /** more for the box itself (the top bar's list of results) */
  inputProps?: Omit<React.ComponentProps<"input">, "value" | "onChange" | "ref" | "id" | "className">;
  /** drawn under the open box, as wide as it */
  children?: React.ReactNode;
  ref?: React.Ref<SearchHandle>;
}) {
  const t = useT();
  const id = useId();
  const [looking, setLooking] = useState(false);
  const open = looking || !!value.trim();
  const box = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /* the last drawn props, for the closing that runs a moment after the box is left */
  const now = useRef({ value, onChange, onSearch });
  useEffect(() => {
    now.current = { value, onChange, onSearch };
  });

  /* drawn at once, still inside the press, so a phone brings its keyboard up */
  const start = () => {
    flushSync(() => setLooking(true));
    input.current?.focus();
  };
  useImperativeHandle(ref, () => ({ open: start }));

  const clear = () => {
    onChange("");
    onSearch?.("");
  };

  /* Left empty: closed. Never in the middle of a press: the button pressed next to the box (Filters) would move away
     before the press ends, and miss it. */
  const pressed = useRef(false);
  useEffect(() => {
    if (!open) return;
    const down = () => void (pressed.current = true);
    const up = () => void (pressed.current = false);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    return () => {
      up();
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
    };
  }, [open]);
  const leave = () => {
    const shut = () =>
      setTimeout(() => {
        /* still in it (the browser's own window was left, not the box) */
        if (!box.current || box.current.contains(document.activeElement)) return;
        setLooking(false);
        const last = now.current;
        if (last.value.trim()) return;
        if (last.value) last.onChange("");
        last.onSearch?.("");
      });
    if (!pressed.current) return void shut();
    document.addEventListener("pointerup", shut, { once: true });
    document.addEventListener("pointercancel", shut, { once: true });
  };

  const inner = "grid shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  return (
    <div
      ref={box}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && leave()}
      className={`relative h-10 transition-[width,min-width,flex-grow] duration-200 [transition-timing-function:var(--dk-ease)] motion-reduce:transition-none max-sm:h-[44px] ${
        open ? `min-w-0 max-sm:w-[44px] max-sm:min-w-[9.5rem] max-sm:grow ${room}` : "w-10 min-w-10 max-sm:w-[44px] max-sm:min-w-[44px]"
      }`}
    >
      <div
        className={`flex h-full items-center rounded-full border bg-white transition-[border-color,box-shadow] ${
          open ? "border-control focus-within:border-primary focus-within:shadow-[0_0_0_3px_rgb(var(--brand)/.18)]" : "border-dk-line"
        }`}
      >
        <button
          ref={icon}
          type="button"
          aria-label={label}
          title={keys ? `${label} (${keys})` : label}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => (!open ? start() : value.trim() ? input.current?.focus() : setLooking(false))}
          className={`${inner} -m-px h-10 w-10 text-dk-ink transition-colors max-sm:h-[44px] max-sm:w-[44px] ${open ? "" : "hover:bg-soft"}`}
        >
          <DkIcon name="search" size={20} />
        </button>
        {open && (
          <>
            <input
              type="search"
              enterKeyHint="search"
              {...inputProps}
              ref={input}
              id={id}
              value={value}
              maxLength={maxLength}
              placeholder={placeholder}
              aria-label={label}
              onChange={(e) => onChange(e.target.value)}
              onFocus={(e) => {
                setLooking(true);
                inputProps?.onFocus?.(e);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                inputProps?.onKeyDown?.(e);
                if (e.defaultPrevented) return;
                if (e.key === "Enter") {
                  /* his search, never a press of the button of the form it sits in */
                  e.preventDefault();
                  onSearch?.(value);
                } else if (e.key === "Escape") {
                  /* only this box: a window it sits in stays open */
                  e.preventDefault();
                  e.stopPropagation();
                  e.nativeEvent.stopImmediatePropagation();
                  clear();
                  setLooking(false);
                  icon.current?.focus();
                }
              }}
              className="h-full min-w-0 flex-1 text-ellipsis border-0 bg-transparent pe-3 text-sm text-dk-ink outline-none placeholder:text-dk-muted [&::-webkit-search-cancel-button]:hidden"
            />
            {onSearch && !!value.trim() && (
              <button type="button" onClick={() => onSearch(value)} className={`${inner} h-full px-2.5 text-sm font-semibold text-primary hover:underline max-sm:h-[44px] max-sm:min-w-[44px]`}>
                {t("Find", "بحث")}
              </button>
            )}
            {!!value && (
              <button
                type="button"
                aria-label={t("Clear search", "مسح البحث")}
                title={t("Clear search", "مسح البحث")}
                onClick={() => {
                  clear();
                  input.current?.focus();
                }}
                className={`${inner} -m-px h-10 w-9 text-dk-muted transition-colors hover:text-dk-ink max-sm:h-[44px] max-sm:w-[44px]`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            )}
          </>
        )}
      </div>
      {children}
    </div>
  );
}
