/** Diwan's logo: the symbol and the word "Diwan", the owner's files as they came (public/diwan/svg: never retyped,
    recoloured or mirrored, so dir="rtl" can't reorder them). The English word only, in both languages (owner, 29 Dec 2026).
    A row for the side menu, `symbol` alone for the slim menu and, bigger (`stacked`), the sign-in page. The word's picture is its
    name, read once. Plain pictures with no client code, so the loading screens can show it. */
export function DiwanLogo({ stacked = false, symbol = false }: { stacked?: boolean; symbol?: boolean }) {
  const pic = "block w-auto max-w-none select-none";
  return (
    <span dir="ltr" className={`flex items-center ${stacked ? "" : "h-10 gap-3"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/diwan/svg/diwan-symbol.svg" alt={symbol ? "Diwan" : ""} width={stacked ? 77 : 34} height={stacked ? 72 : 32} draggable={false} className={`${pic} ${stacked ? "h-[72px]" : "h-8"}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {!symbol && <img src="/diwan/svg/diwan-latin.svg" alt="Diwan" width={83} height={20} draggable={false} className={`${pic} h-5`} />}
    </span>
  );
}
