"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { countNum } from "./arCount";
import { DkIcon, type DkIconName } from "./dash/Icon";
import type { PaidStatus } from "./paidToBastah";
import type { CreditKind } from "./photoCredits";
import "./payLook.css";

/* The look of everything about paying Bastah (owner, 30 Dec 2026: "green for something approved, red for rejected, icons,
   animations"): one colour and one mark for each state, the same for the merchant and in Diwan, and an icon for what was
   bought. The movements are in payLook.css. */

const TONE: Record<PaidStatus, string> = { received: "bg-success-fill text-fg", waiting: "bg-dk-warn-tint text-dk-warn", refused: "bg-dk-bad-tint text-dk-bad" };

/** A check, a clock or a cross, in the colour of the words beside it. `draw`: it draws itself */
export function StatusGlyph({ is, size = 14, draw = false, className = "" }: { is: PaidStatus; size?: number; draw?: boolean; className?: string }) {
  const line = { pathLength: 1, className: draw ? "pl-draw" : undefined };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${is === "waiting" && !draw ? "pl-pulse " : ""}${className}`}>
      {is === "received" ? (
        <path d="m5 12.5 4.7 4.7L19 7.5" {...line} />
      ) : is === "waiting" ? (
        <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></>
      ) : (
        <><path d="m7 7 10 10" {...line} /><path d="M17 7 7 17" {...line} /></>
      )}
    </svg>
  );
}

/** A payment's state, as the home page's order-status rectangle (dashHome.css .dh-st), never a pill (owner, 30 Dec 2026) */
export const StatusChip = ({ is, children }: { is: PaidStatus; children: React.ReactNode }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] px-[9px] py-0.5 text-[12px] font-semibold leading-[18px] ${TONE[is]}`}>
    <StatusGlyph is={is} size={13} />
    {children}
  </span>
);

/** The same as a round mark, at the head of a box that says it */
export const StatusMark = ({ is, size = 36, className = "" }: { is: PaidStatus; size?: number; className?: string }) => (
  <span aria-hidden className={`pl-mark is-${is} ${className}`} style={{ width: size, height: size }}>
    <StatusGlyph is={is} size={Math.round(size * 0.56)} draw />
  </span>
);

const BITS = Array.from({ length: 10 }, (_, i) => ({ "--a": `${i * 36 + (i % 2 ? 9 : -6)}deg`, "--far": `${54 + (i % 3) * 9}px` }) as CSSProperties);
/** The pop-up's: a payment was confirmed */
export const ConfirmedBurst = () => (
  <div aria-hidden className="pl-burst">
    {BITS.map((s, i) => <i key={i} className="pl-bit" style={s} />)}
    <StatusMark is="received" size={76} />
  </div>
);

/** Why it was not confirmed, set apart from the words around it */
export const RefusedReason = ({ children, className = "mt-2" }: { children: React.ReactNode; className?: string }) => (
  <p dir="auto" className={`break-words rounded-[12px] bg-dk-bad-tint px-3.5 py-2.5 font-semibold text-dk-bad ${className}`}>{children}</p>
);

export const PLAN_ICON = (
  <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3Z" fill="var(--icon-tint)" stroke="none" />
    <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3ZM3.5 12 12 16.5l8.5-4.5M3.5 16.5 12 21l8.5-4.5" />
  </svg>
);
/** What the money was for */
export const BoughtIcon = ({ of }: { of: "plan" | "theme" | "credits" | null }) => (of === "plan" ? PLAN_ICON : <DkIcon name={of === "theme" ? "palette" : of === "credits" ? "image" : "pay"} size={22} />);

/** What became of photo credits: bought, used by a photo, returned, changed by hand */
export const CREDIT_ICON: Record<CreditKind, DkIconName> = { added: "coin", used: "image", returned: "repurchase", adjusted: "prefs" };
/** Green: came to him; red: Bastah took it; a photo he made is neither */
export const creditTone = (l: { kind: CreditKind; amount: number }): string => (l.amount > 0 ? "text-success" : l.kind === "used" ? "" : "text-dk-bad");

const COUNT_MS = 600;
/** A number that counts up to `n` as it comes on the page, and from the old one to the new when it changes. `children`
    writes it. It is `n` at once with reduced motion. */
export function CountUp({ n, children }: { n: number; children: (shown: string) => React.ReactNode }) {
  const [shown, setShown] = useState(n);
  const from = useRef(0);
  useLayoutEffect(() => {
    const start = from.current;
    if (start === n || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      from.current = n;
      return setShown(n);
    }
    let frame = 0;
    let began = 0;
    setShown(start);
    const step = (now: number) => {
      began ||= now;
      const at = Math.min(1, (now - began) / COUNT_MS);
      setShown(Math.round(start + (n - start) * (1 - (1 - at) ** 3)));
      if (at < 1) frame = requestAnimationFrame(step);
      else from.current = n;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [n]);
  return <>{children(countNum(shown))}</>;
}
