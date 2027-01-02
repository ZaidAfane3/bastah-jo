import { BastahLogo } from "./BastahLogo";
import { inLang } from "./site/sitePages";

/** Bastah's logo as the sign-in and sign-up pages and the suspended-store notice show it, at the top of a light page: the
    full logo (components/BastahLogo.tsx, on light; on dark with `light`), a link home. The link is named "Bastah" and the
    drawing hidden, so it is read once. `lang`: home in that language. 56px tall: the logo spec's height for roomy pages (sign-in, splash, emails). */
export function Logo({ light = false, lang = "ar" }: { light?: boolean; lang?: "ar" | "en" }) {
  return (
    <a href={inLang("/", lang)} data-nav-item aria-label="Bastah" className="flex items-center">
      <BastahLogo tone={light ? "on-dark" : "on-light"} height={56} hidden />
    </a>
  );
}
