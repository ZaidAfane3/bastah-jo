import { BASTAH_B, BASTAH_FULL_B_TA, BASTAH_FULL_LETTERS, BASTAH_FULL_ONE, BASTAH_LATIN, BASTAH_RATIO, BASTAH_TONES, BASTAH_VIEWBOX, type BastahTone } from "./bastahLogoArt";

/* Bastah's logo, the one component every page draws it with (the owner's one-purple logo
   kit, 27 Dec 2026). The artwork is the brand files' own shapes (components/bastahLogoArt.ts,
   copied from public/brand/), drawn inline so `currentColor` works and no extra request is made. The name is never
   typed as text: the B exists in no font.

   - variant: "full" (the English name with «بسطة» under it, joined by the B's long stroke running down into the ط),
     "name" (the English name alone), "mark" (the B alone). By room: 40px tall or more, full; 16 to 40px, name; under
     16px or a square spot (the folded sidebar, an avatar), mark. The browser tab and home screen use the app icon files
     instead (app/icon.svg ...). On roomy pages (sign-in, emails) the full logo is 56px tall or more.
   - tone, by what is behind it: "on-light" (white, Neutral, Silver: Purple B and ط, Dark letters), "on-dark" (Dark,
     Royal: Lavender B and ط, white letters), "on-lavender" (Lavender: white B and ط, Dark letters), "one-colour"
     (everything in the text colour; Emerald with Dark). The B and the ط are always exactly one colour, with no fade. The
     name alone exists only on light and dark. The B alone is Purple on light, Lavender on dark, Dark on Lavender, or the
     text colour.
   - height in px (or any CSS length): the width follows from the artwork's proportions, never set on its own.
   The artwork is the same in Arabic and English: never mirrored. No shadow, outline, hover effect or animation on it. */

type Common = {
  /** the logo's height: px as a number, or a CSS length ("9cqw"); the width follows */
  height?: number | string;
  className?: string;
  /** hide it from screen readers when the link or button around it already says "Bastah" (so it is read once) */
  hidden?: boolean;
  /** its spoken name when not hidden; Bastah by default */
  label?: string;
};
type Props = Common &
  (
    | { variant?: "full"; tone?: BastahTone }
    | { variant: "name"; tone?: "on-light" | "on-dark" }
    | { variant: "mark"; tone?: BastahTone }
  );

const DEFAULT_HEIGHT = { full: 40, name: 24, mark: 24 } as const;

export function BastahLogo({ variant = "full", tone = "on-light", height, className, hidden = false, label = "Bastah" }: Props) {
  const colours = BASTAH_TONES[tone];
  const h = height ?? DEFAULT_HEIGHT[variant];
  const ratio = BASTAH_RATIO[variant];
  const size = typeof h === "number" ? { height: h, width: Math.round(h * ratio * 100) / 100 } : { height: h, width: `calc(${h} * ${ratio})` };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={BASTAH_VIEWBOX[variant]}
      className={className}
      style={{ ...size, display: "block", flexShrink: 0, overflow: "visible" }}
      focusable="false"
      {...(hidden ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    >
      {variant === "mark" ? (
        <path d={BASTAH_B} fill={colours.mark} fillRule="evenodd" />
      ) : variant === "name" ? (
        <>
          <path d={BASTAH_B} fill={colours.accent} fillRule="evenodd" />
          <path d={BASTAH_LATIN} fill={colours.ink} />
        </>
      ) : tone === "one-colour" ? (
        <path d={BASTAH_FULL_ONE} fill={colours.ink} />
      ) : (
        <>
          <path d={BASTAH_FULL_B_TA} fill={colours.accent} />
          <path d={BASTAH_FULL_LETTERS} fill={colours.ink} />
        </>
      )}
    </svg>
  );
}
