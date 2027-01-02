import { BASTAH_FULL, BASTAH_MARK, BASTAH_MARK_SMALL, BASTAH_RATIO, BASTAH_TONES, BASTAH_VIEWBOX, type BastahTone } from "./bastahLogoArt";

/* Bastah's logo, the one component every page draws it with (the owner's logo package, 1 Jan 2027). The artwork is the brand
   files' own shapes (components/bastahLogoArt.ts, copied from public/brand/), drawn inline so `currentColor` works and no
   extra request is made. The name is never typed as text.

   - variant: "full" («بسطة» over "Bastah", beside the box with the letter «بَ»), 40px tall or more; "mark" (the box alone) for a
     square spot (the folded sidebar, an avatar) and anything smaller. The browser tab and home screen use the app icon
     files instead (app/icon.svg ...). On roomy pages (sign-in, emails) the full logo is 56px tall.
   - tone, by what is behind it: "on-light" (white, Neutral, Silver: Purple), "on-dark" (Dark, Royal, Purple: white),
     "on-lavender" (Dark), "one-colour" (the text colour). The whole logo is always one colour.
   - height in px (or any CSS length): the width follows from the artwork's proportions, never set on its own.
   The letter in the box is a hole: never put a shape behind it. The artwork is the same in Arabic and English: never
   mirrored. No shadow, outline, hover effect or animation on it. */

type Props = {
  variant?: "full" | "mark";
  tone?: BastahTone;
  /** the logo's height: px as a number, or a CSS length ("9cqw"); the width follows */
  height?: number | string;
  /** the box without the thin mark above its letter: by itself under 40px; said here when the height is a CSS length */
  small?: boolean;
  className?: string;
  /** hide it from screen readers when the link or button around it already says "Bastah" (so it is read once) */
  hidden?: boolean;
  /** its spoken name when not hidden; Bastah by default */
  label?: string;
};

const DEFAULT_HEIGHT = { full: 40, mark: 24 } as const;

export function BastahLogo({ variant = "full", tone = "on-light", height, small, className, hidden = false, label = "Bastah" }: Props) {
  const h = height ?? DEFAULT_HEIGHT[variant];
  const ratio = BASTAH_RATIO[variant];
  const size = typeof h === "number" ? { height: h, width: Math.round(h * ratio * 100) / 100 } : { height: h, width: `calc(${h} * ${ratio})` };
  const mark = (small ?? (typeof h === "number" && h < 40)) ? BASTAH_MARK_SMALL : BASTAH_MARK;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={BASTAH_VIEWBOX[variant]}
      className={className}
      style={{ ...size, display: "block", flexShrink: 0, overflow: "visible" }}
      focusable="false"
      {...(hidden ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    >
      <path d={variant === "full" ? BASTAH_FULL : mark} fill={BASTAH_TONES[tone]} fillRule="evenodd" />
    </svg>
  );
}
