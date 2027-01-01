import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BADGE_TABS, DIWAN_NAV } from "./nav";

/* What the Diwan audit of 1 Jan 2027 found and fixed, kept from coming back */
const read = (p: string) => readFileSync(p, "utf8");

/* the file that loads each page's list, for the pages with a number in the sidebar */
const LIST_OF: Record<string, string> = {
  shops: "app/diwan/(console)/shops/page.tsx",
  payments: "app/diwan/(console)/payments/page.tsx",
  ship: "components/diwan/ShipOrders.tsx",
  tickets: "components/diwan/TicketDesk.tsx",
  complaints: "app/diwan/(console)/complaints/page.tsx",
  documents: "app/diwan/(console)/documents/page.tsx",
  feedback: "app/diwan/(console)/feedback/page.tsx",
};

describe("Diwan audit fixes", () => {
  it("a page with a number in the sidebar shows what came in, without a reload", () => {
    for (const tab of BADGE_TABS) {
      expect(LIST_OF[tab], `no list file noted for ${tab}`).toBeTruthy();
      expect(read(LIST_OF[tab]), tab).toContain(`useNews("${tab}"`);
    }
    /* and the overview follows the queues and new stores */
    const home = read("app/diwan/(console)/page.tsx");
    for (const tab of ["documents", "tickets", "complaints", "shops"]) expect(home).toContain(`useNews("${tab}"`);
  });

  it("the nav's numbers are the ones noted here", () => {
    const withNumber = DIWAN_NAV.filter((i) => i.badge).map((i) => i.badge);
    for (const tab of withNumber) expect(BADGE_TABS).toContain(tab);
  });

  it("the overview's longest period says what it is: 12 months", () => {
    const home = read("app/diwan/(console)/page.tsx");
    expect(home).not.toContain('t("All", "الكل")');
    expect(home).toContain('t("12 months", "12 شهرًا")');
  });

  it("the payment method cards add up to the total: the rest is one card", () => {
    expect(read("app/api/diwan/payments/route.ts")).toContain('method: "other"');
  });

  it("a document with no file can't be approved", () => {
    expect(read("app/api/diwan/documents/[id]/route.ts")).toContain('status === "approved" && !b.has_file');
    expect(read("app/diwan/(console)/documents/page.tsx")).toContain("disabled={!row.hasFile}");
  });

  it("an open store that can't take orders says so as its state", () => {
    expect(read("components/diwan/StoresList.tsx")).toContain('r.status === "open" && r.free?.paused');
  });
});
