/* The orders board on a phone (OrderBoard.tsx NextStep, ByScreen; orders.css): each card's next step under it, and words
   that never ask a thumb to drag. */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextStep, type Row } from "./OrderBoard";
import { BOARD_STAGES, boardCopy, ordersCopy, type StatusKey } from "./ordersContent";

const row = (status: StatusKey) => ({ id: 1014, status, created: 0, customer: "Sara", total: 5, items: [] }) as unknown as Row;
const button = (status: StatusKey, lang: "ar" | "en") => renderToStaticMarkup(<NextStep row={row(status)} index={0} lang={lang} onPress={() => {}} />);

describe("the board on a phone", () => {
  it("names the order's next stage, and the archive once it is delivered", () => {
    for (const lang of ["ar", "en"] as const) {
      expect(button(BOARD_STAGES[0], lang)).toContain(boardCopy[lang].moveTo + ordersCopy[lang].statuses[BOARD_STAGES[1]]);
      expect(button("delivered", lang)).toContain(boardCopy[lang].toArchive);
    }
  });
  it("never speaks of dragging", () => {
    for (const lang of ["ar", "en"] as const) {
      const p = boardCopy[lang].phone;
      const words = [p.help, p.setText, p.emptyManual, p.ruleManual, p.emptyWait("x"), p.ruleAuto("x"), boardCopy[lang].emptyStage].join(" ");
      expect(words).not.toMatch(/drag|ctrl|سحب/i);
    }
  });
});
