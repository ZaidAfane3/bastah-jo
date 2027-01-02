import type { ReactNode } from "react";

/** A note inside a Diwan page about privacy, terms or what is shared with whom: closed until its name is pressed (owner,
    1 Jan 2027). The browser's own fold, so the keyboard, screen readers and its find know it. What must be read at the
    moment of an action (a warning, where access goes, an error) never goes in one. A whole card that folds is Fold.tsx. */
export function NoteFold({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <details data-note className={`group/note min-w-0 ${className}`}>
      <summary className="flex min-h-11 w-fit max-w-full cursor-pointer select-none list-none items-center gap-1.5 rounded-lg text-[13px] font-semibold text-primary outline-none hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
        {title}
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform duration-300 group-open/note:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="pb-2 pt-1 text-[13px] leading-relaxed text-muted">{children}</div>
    </details>
  );
}
