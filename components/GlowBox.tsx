import { Arrow, Icon } from "./siteIcon";

/** The small icon box at the end of a main button (app/globals.css .gb-i): an arrow when the button leads somewhere, a plus
    when it adds something. Its button also wears `gb-box`. A button that saves or sends has no box. */
export const GlowBox = ({ plus = false }: { plus?: boolean }) => (
  <span className="gb-i" aria-hidden>
    {plus ? (
      <Icon>
        <path d="M5 12H19M12 19V5" />
      </Icon>
    ) : (
      <Arrow />
    )}
  </span>
);
