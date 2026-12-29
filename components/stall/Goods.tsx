import type { IndustryIcon } from "../siteContent";

/* The goods on the stall, one for each industry Bastah's stores sell in, drawn flat in the brand's colours (stall.css
   .good). All stand on y 120 of a 100 by 120 box, so whatever holds them puts that line on the table's. Decorative: the
   words beside them say what they are. */

const pearls = Array.from({ length: 15 }, (_, i) => {
  const a = Math.PI * (0.1 + (0.8 * i) / 14);
  return [50 + 25 * Math.cos(a), 57 + 31 * Math.sin(a), i > 4 && i < 10 ? 4.4 : 3.6] as const;
});

const leaf = (x: number, y: number, r: number, fill: string) => <path key={`${x} ${y}`} className={fill} d="M0 0C5-5 6-15 0-22C-6-15-5-5 0 0Z" transform={`translate(${x} ${y}) rotate(${r})`} />;

const GOODS: Record<IndustryIcon, React.ReactNode> = {
  /* a handbag */
  fashion: (
    <>
      <path className="s-dark" d="M31 62V50C31 26 69 26 69 50V62" fill="none" strokeWidth="6" />
      <path className="f-white" d="M13 56H87L96 120H4Z" />
      <path className="f-dark" d="M13 56H87L90 78C78 92 22 92 10 78Z" />
      <path className="f-tint" d="M43 79H57V97H43Z" />
      <path className="f-dark" d="M48 86H52V92H48Z" />
    </>
  ),
  /* a perfume bottle with a round stopper */
  perfume: (
    <>
      <circle className="f-dark" cx="50" cy="26" r="16" />
      <path className="f-white" d="M42 41H58V52H42Z" />
      <path className="f-purple" d="M22 52H78A6 6 0 0 1 84 58V120H16V58A6 6 0 0 1 22 52Z" />
      <path className="f-royal" d="M16 104H84V120H16Z" />
      <path className="f-white" d="M34 68H66V94H34Z" />
      <path className="f-dark" d="M40 76H60V79H40ZM44 84H56V86.5H44Z" />
    </>
  ),
  /* pearls on a jeweller's bust */
  jewelry: (
    <>
      <path className="f-dark" d="M40 22H60V40C60 52 88 54 92 78C94 94 84 104 80 120H20C16 104 6 94 8 78C12 54 40 52 40 40Z" />
      {pearls.map(([x, y, r], i) => (
        <circle key={i} className="f-white" cx={x.toFixed(1)} cy={y.toFixed(1)} r={r} />
      ))}
      <path className="f-tint" d="M50 93L57 101L50 110L43 101Z" />
    </>
  ),
  /* a tablet on its stand, a course on it */
  digital: (
    <>
      <path className="f-white" d="M26 112H74L80 120H20Z" />
      <path className="f-dark" d="M12 40H88A5 5 0 0 1 93 45V107A5 5 0 0 1 88 112H12A5 5 0 0 1 7 107V45A5 5 0 0 1 12 40Z" />
      <path className="f-tint" d="M14 47H86V105H14Z" />
      <circle className="f-dark" cx="50" cy="72" r="15" />
      <path className="f-white" d="M45 64V80L59 72Z" />
      <path className="f-purple" d="M22 94H58V98H22Z" />
      <path className="f-white" d="M58 94H78V98H58Z" />
    </>
  ),
  /* headphones on a stand */
  electronics: (
    <>
      <path className="f-white" d="M46 38H54V112H46ZM26 112H74V120H26Z" />
      <path className="s-dark" d="M20 78V60C20 18 80 18 80 60V78" fill="none" strokeWidth="9" />
      <path className="f-dark" d="M10 66H24V98H18A8 8 0 0 1 10 90ZM76 66H90V90A8 8 0 0 1 82 98H76Z" />
      <path className="f-purple" d="M24 68H33V96H24ZM67 68H76V96H67Z" />
    </>
  ),
  /* two jars of cream, one on the other */
  beauty: (
    <>
      <path className="f-dark" d="M28 40H72V54H28Z" />
      <path className="f-white" d="M31 54H69V76H31Z" />
      <path className="f-purple" d="M12 76H88V93H12Z" />
      <path className="f-white" d="M16 93H84V114A6 6 0 0 1 78 120H22A6 6 0 0 1 16 114Z" />
      <path className="f-dark" d="M36 101H64V104H36ZM42 109H58V111.5H42Z" />
    </>
  ),
  /* a vase with an olive branch */
  home: (
    <>
      <path className="s-dark" d="M50 66C50 46 46 30 34 10M50 58C54 44 62 36 72 26" fill="none" strokeWidth="2.6" />
      {leaf(48, 50, -62, "f-dark")}
      {leaf(48, 48, 48, "f-emerald")}
      {leaf(45, 36, -70, "f-emerald")}
      {leaf(44, 34, 36, "f-dark")}
      {leaf(39, 22, -74, "f-dark")}
      {leaf(35, 14, -20, "f-emerald")}
      {leaf(59, 40, 78, "f-dark")}
      {leaf(66, 31, 10, "f-emerald")}
      {leaf(71, 27, 60, "f-dark")}
      <path className="f-white" d="M38 60H62V68C62 76 80 82 80 98C80 110 72 120 64 120H36C28 120 20 110 20 98C20 82 38 76 38 68Z" />
      <path className="f-dark" d="M20.5 93H79.5C80 96 80 101 79 104H21C20 101 20 96 20.5 93Z" />
    </>
  ),
};

/** One of the goods. `size` is left to the box around it. */
export function Good({ kind }: { kind: IndustryIcon }) {
  return (
    <svg className="good" viewBox="0 0 100 120" aria-hidden="true" focusable="false">
      {GOODS[kind]}
    </svg>
  );
}
