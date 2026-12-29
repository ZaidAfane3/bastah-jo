/* The landing page's own lettering: words of the root ب س ط (بسطة the stall, بسيط simple, مبسوط happy, بساط the rug) in
   a flat Kufi whose letters all stand on one thick straight line, the stall's table. That line can be stretched at chosen
   places (the kashida, as in Bastah's logo), and whatever a section shows stands on it.

   Drawn here, taken from no font. One unit is a tenth of the line's thickness; y is 0 at the line's bottom edge and goes
   up as a minus. A letter is drawn from its right edge (x 0) towards the left, the way it is written. */

type LetterKey = "beh" | "seen" | "tah" | "teh" | "alef" | "yeh" | "meem" | "waw";
type Letter = { w: number; d: string; dots?: [number, number][]; /** nothing joins it on its left */ last?: boolean };

/** half the width of a dot (a reed pen's square dot, turned) */
const DOT = 7.6;
export const LINE = 10;

const LETTERS: Record<LetterKey, Letter> = {
  /* a tooth, taller than the ones of the س, and its dot under the line */
  beh: { w: 10, d: "M0-33L-10-37V-5H0Z", dots: [[-13, 15]] },
  seen: { w: 48, d: "M0-5V-25L-10-28V-14.5A4.5 4.5 0 0 1-19-14.5V-25L-29-28V-14.5A4.5 4.5 0 0 1-38-14.5V-25L-48-28V-5Z" },
  yeh: { w: 10, d: "M0-25L-10-28V-5H0Z", dots: [[3.5, 15], [-13.5, 15]] },
  /* the loop, then the tall stem: the stall's pole */
  tah: { w: 56, d: "M-46-37H-18.5A18.5 18.5 0 0 1-18.5 0H-46ZM-46-26.5V-10H-18.5A8.25 8.25 0 0 0-18.5-26.5ZM-46-82L-56-86V0H-46Z" },
  teh: { w: 37, d: "M0-37H-18.5A18.5 18.5 0 0 0-18.5 0H0ZM-10-26.5V-10H-18.5A8.25 8.25 0 0 1-18.5-26.5Z", dots: [[-9, -53], [-26, -53]], last: true },
  alef: { w: 10, d: "M0-82L-10-86V0H0Z", last: true },
  meem: { w: 36, d: "M-18-36A18 18 0 0 1-18 0A18 18 0 0 1-18-36ZM-18-25A7 7 0 0 0-18-11A7 7 0 0 0-18-25Z" },
  /* the loop, its right side running down under the line and back */
  waw: { w: 36, d: "M-18-36A18 18 0 0 1 0-18V-2C0 16-13 25-34 25V15C-18 15-10 9-10-1A18 18 0 1 1-18-36ZM-18-25A7 7 0 0 0-18-11A7 7 0 0 0-18-25Z", last: true },
};

/** A word: its letters in reading order, and after which of them the line stretches */
export type Word = { letters: LetterKey[]; stretch: number };
export const WORDS = {
  basta: { letters: ["beh", "seen", "tah", "teh"], stretch: 1 },
  basit: { letters: ["beh", "seen", "yeh", "tah"], stretch: 2 },
  mabsut: { letters: ["meem", "beh", "seen", "waw", "tah"], stretch: 2 },
  bisat: { letters: ["beh", "seen", "alef", "tah"], stretch: 1 },
} satisfies Record<string, Word>;
export type WordKey = keyof typeof WORDS;

/** the line between two joined letters, and the gap after a letter nothing joins */
const JOIN = 13;
const GAP = 11;
/** how much two pieces of one line overlap, so no hairline shows between them */
const LAP = 0.6;

const r2 = (v: number) => Math.round(v * 100) / 100;
const dotPath = (x: number, y: number) => `M${r2(x)} ${r2(y - DOT)}L${r2(x + DOT)} ${r2(y)}L${r2(x)} ${r2(y + DOT)}L${r2(x - DOT)} ${r2(y)}Z`;
/** a piece of the line; under a word's first tooth its right end is rounded */
const linePath = (a: number, b: number, round: boolean) => (round ? `M${r2(a)} ${-LINE}H${r2(b)}V-6A6 6 0 0 1 ${r2(b - 6)} 0H${r2(a)}Z` : `M${r2(a)} ${-LINE}H${r2(b)}V0H${r2(a)}Z`);

/** One side of a word: its width in units, and its drawing from x 0 (left) to that width */
export type Side = { width: number; paths: string[]; shapes: { x: number; d: string }[] };
/** A word cut where its line stretches: what stays on the right, and what the longer line pushes to the left */
export type CutWord = { right: Side; left: Side };

function side(letters: LetterKey[], first: boolean): Side {
  /* the left side starts with the end of the stretched line */
  let x = first ? 0 : -JOIN / 2;
  let start = 0;
  const shapes: { x: number; d: string }[] = [];
  const lines: [number, number, boolean][] = [];
  letters.forEach((k, i) => {
    const l = LETTERS[k];
    shapes.push({ x, d: l.d });
    l.dots?.forEach(([dx, dy]) => shapes.push({ x: 0, d: dotPath(x + dx, dy) }));
    const opens = x === start && !(i === 0 && !first);
    /* a loop's own round bottom starts the line; a tooth's line starts at its edge */
    const round = k === "beh";
    if (opens && !round) start = x - l.w / 2;
    x -= l.w;
    if (l.last || (k === "tah" && i === letters.length - 1)) {
      /* it ends under a stem's edge, or in the middle of a loop */
      lines.push([k === "alef" || k === "tah" ? x : x + l.w / 2, start, false]);
      x -= i === letters.length - 1 ? 0 : GAP;
      start = x;
    } else if (i === letters.length - 1) {
      x -= JOIN / 2;
      lines.push([x - LAP, start, first && letters[0] === "beh"]);
    } else x -= JOIN;
  });
  const width = -x;
  if (!first && lines[0]) lines[0][1] += LAP;
  return { width: r2(width), shapes: shapes.map((s) => ({ ...s, x: r2(s.x + width) })), paths: lines.map(([a, b, r]) => linePath(a + width, b + width, r)) };
}

/** what goes above and below the line's bottom edge, in units */
export const ABOVE = 88;
export const BELOW = 26;

export const cutWord = ({ letters, stretch }: Word): CutWord => ({ right: side(letters.slice(0, stretch + 1), true), left: side(letters.slice(stretch + 1), false) });
