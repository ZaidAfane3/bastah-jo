import { Fragment } from "react";

/* A title's stretched word («بضـــاعتك»), the way Arabic is lettered by hand (owner, 1 Jan 2027). The line that stretches it is
   drawn for the eye only (app/globals.css .kash): the text itself stays «بضاعتك», for search, copying and screen readers.
   Where a word takes the stretch is a choice of lettering, so the words are listed here with the place marked by "|";
   a word that isn't listed is never stretched, and neither is a name (a store's, a person's). */
const WORDS = [
  "بض|اعتك", "مفت|وح", "تحت|اجه", "تتبّ|ع", "بخط|وة", "لوح|ة", "بس|اطها", "مسجّ|لة", "الباق|ة", "متج|رك", "ومتج|رك", "شائع|ة",
  "البس|طة", "بتج|ارتك", "قط|اعك", "بالش|كل", "بنفس|ك", "ج|اهز", "عم|لاؤك", "عمي|لك", "مألوف|ة", "مب|اشرةً", "المتج|ر", "البي|ت",
  "تن|اسبك", "أكث|ر", "سيط|رتك", "التذكي|ر", "تص|اميم", "مب|اشرة", "قريب|ون", "ذكي|ة", "أفك|ار", "حقي|قي", "الانط|لاق", "التصمي|م",
  "المدفوع|ات", "الشح|ن", "التسوي|ق", "التق|ارير", "بهوي|تك", "الطري|ق", "تري|ده", "الشب|اب", "ف|اخرة", "منتج|اتك", "بوض|وح",
  "الاستخ|دام", "حس|اب", "متج|ر", "القواع|د",
];
const STRETCH = new Map(WORDS.map((w) => [w.replace("|", ""), w.replace("|", "ـــ")]));
/* what stands between words (no look-behind in a pattern here: an older iPhone can't read one, and the page's code with it) */
const BETWEEN = /([\s«»،.؟:]+)/;

/** Wraps the word to stretch, until `drawn` draws it */
const OPEN = "\uE000";
const SHUT = "\uE001";

/** A title's parts with up to `most` words marked: its coloured word first (the part at `accent`), then the parts from the
    last one back, one word each */
export function markStretch(parts: string[], most: number, accent = -1): string[] {
  const order = parts.map((_, i) => i).reverse();
  if (accent >= 0) order.sort((a, b) => Number(b === accent) - Number(a === accent));
  const out = [...parts];
  let left = most;
  for (const i of order) {
    if (!left) break;
    const bits = parts[i].split(BETWEEN);
    const at = bits.findLastIndex((w) => STRETCH.has(w));
    if (at < 0) continue;
    bits[at] = OPEN + bits[at] + SHUT;
    out[i] = bits.join("");
    left--;
  }
  return out;
}

/** Marked text, drawn */
export function drawn(text: string): React.ReactNode {
  if (!text.includes(OPEN)) return text;
  const [before, rest] = text.split(OPEN);
  const [word, after] = rest.split(SHUT);
  return (
    <Fragment>
      {before}
      <span className="kash" data-w={STRETCH.get(word)}>
        <span>{word}</span>
      </span>
      {after}
    </Fragment>
  );
}

/** A title's words with at most one of them stretched */
export function Stretch({ children }: { children: string }) {
  return drawn(markStretch([children], 1)[0]);
}

/** A page's title: its words, then its coloured word (app/globals.css .dk-accent). Two words of it at most are stretched */
export function TitleWords({ before, accent, className = "dk-accent" }: { before: string; accent: string; className?: string }) {
  const [a, b] = markStretch([before, accent], 2, 1);
  return (
    <>
      {drawn(a)}
      <span className={className}>{drawn(b)}</span>
    </>
  );
}
