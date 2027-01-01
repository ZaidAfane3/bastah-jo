/* Diwan's logo, the brand files as they came (public/diwan/svg, the owner's logo package, 1 Jan 2027: never retyped,
   recoloured or mirrored): the name in Arabic letters over "Diwan", beside the box with the letter «دِ», all in Dark. */
const ART = {
  /* the side menu */
  full: { src: "/diwan/svg/diwan-logo-dark.svg", width: 96, height: 40, size: "h-10" },
  /* the slim side menu: the box alone, without the thin mark under its letter (too thin to see under 40px) */
  symbol: { src: "/diwan/svg/diwan-box-small.svg", width: 32, height: 32, size: "h-8" },
  /* the sign-in page and the other small cards: the box alone, big */
  stacked: { src: "/diwan/svg/diwan-box-dark.svg", width: 72, height: 72, size: "h-[72px]" },
} as const;

/** Diwan's logo, the same in both languages. A plain picture with no client code, so the loading screens can show it; its
    alt text is its name, read once. */
export function DiwanLogo({ variant = "full" }: { variant?: keyof typeof ART }) {
  const { src, width, height, size } = ART[variant];
  return (
    <span className={`flex items-center ${variant === "stacked" ? "" : "h-10"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed logo */}
      <img src={src} alt="Diwan" width={width} height={height} draggable={false} className={`block w-auto max-w-none select-none ${size}`} />
    </span>
  );
}
