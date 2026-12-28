/* The shared calendar (DatePicker.tsx): its months page, and where it opens */
import { describe, expect, it } from "vitest";
import { monthCells, opensAt } from "./DatePicker";

describe("the calendar", () => {
  it("names each month by its own name, January to December", () => {
    expect(monthCells("en")).toEqual(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);
    expect(monthCells("ar")).toHaveLength(12);
    expect([monthCells("ar")[0], monthCells("ar")[11]]).toEqual(["يناير", "ديسمبر"]);
  });

  it("opens where all of it is seen, on a phone too", () => {
    /* the birthday, last on the account page: 390 by 664, and 320 by 640 */
    expect(opensAt({ top: 422, bottom: 470 }, 350, 664)).toBe("top");
    expect(opensAt({ top: 398, bottom: 446 }, 350, 640)).toBe("top");
    expect(opensAt({ top: 100, bottom: 148 }, 350, 844)).toBe("bottom");
    /* no room on either side: it ends 8 above the window's bottom, over the field */
    expect(opensAt({ top: 200, bottom: 248 }, 350, 500)).toBe(500 - 350 - 8 - 200);
    /* taller than the window: from its top, and the page scrolls to the rest */
    expect(opensAt({ top: 200, bottom: 248 }, 350, 320)).toBe(8 - 200);
  });
});
