import { ABOVE, BELOW, cutWord, LINE, WORDS, type Side, type WordKey } from "./letters";

/* One side of a lettered word (letters.ts), sized by the --u of the box around it: one unit of the drawing in CSS pixels
   (stall.css .lt). Arabic lettering goes from right to left in both languages, so nothing here is mirrored. */
export function LetterSide({ side }: { side: Side }) {
  return (
    <svg className="lt" viewBox={`0 ${-ABOVE} ${side.width} ${ABOVE + BELOW}`} style={{ "--w": side.width } as React.CSSProperties} fill="currentColor" aria-hidden="true" focusable="false">
      {side.paths.map((d, i) => (
        <path key={`l${i}`} d={d} />
      ))}
      {side.shapes.map((s, i) => (
        <path key={i} d={s.d} fillRule="evenodd" transform={s.x ? `translate(${s.x} 0)` : undefined} />
      ))}
    </svg>
  );
}

/** The line between a word's two sides, as wide as the box it is in */
export function LetterLine() {
  return (
    <svg className="lt-line" viewBox={`0 ${-ABOVE} 1 ${ABOVE + BELOW}`} preserveAspectRatio="none" fill="currentColor" aria-hidden="true" focusable="false">
      <path d={`M0 ${-LINE}H1V0H0Z`} />
    </svg>
  );
}

/** The two sides of each word, laid out once */
export const CUT = Object.fromEntries(Object.entries(WORDS).map(([k, w]) => [k, cutWord(w)])) as Record<WordKey, ReturnType<typeof cutWord>>;
