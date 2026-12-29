import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* What the owner asked of Diwan on 29 Dec 2026, kept from coming back */
const read = (p: string) => readFileSync(p, "utf8");

describe("Diwan", () => {
  it("a theme opens from its picture, not only from the name under it", () => {
    const page = read("app/diwan/(console)/themes/page.tsx");
    const card = page.slice(page.indexOf("function ThemeCard"));
    /* a layer stretched from inside the caption stays inside the caption (it has a blur): the button itself covers the card */
    expect(card).not.toContain("after:inset-0");
    expect(card).toMatch(/<button type="button" onClick=\{onOpen\}[^>]*className="absolute inset-0/);
  });

  it("no way to pay by bank transfer, and one that is off is greyed", () => {
    for (const p of ["app/api/diwan/payments/route.ts", "app/api/diwan/payments/[id]/route.ts", "app/api/diwan/shops/[id]/payments/route.ts", "components/diwan/shopBits.tsx", "components/PaymentMethodIcon.tsx"]) {
      expect(read(p), p).not.toMatch(/"bank"/);
    }
    expect(read("app/diwan/(console)/payments/page.tsx")).toContain('m.on ? "" : "opacity-50 grayscale"');
  });

  it("the menu's sections start closed on every visit", () => {
    const shell = read("components/diwan/Shell.tsx");
    expect(shell).toContain("const [opened, setOpened] = useState<NavGroup[]>([])");
    expect(shell).not.toMatch(/keptPerStaff|localStorage|pageLocal/);
  });

  it("the ways to pay read cash, CliQ, Visa, Apple Pay", () => {
    expect(read("app/api/diwan/payments/route.ts")).toContain('const METHODS = ["cash", "cliq", "card"]');
    const page = read("app/diwan/(console)/payments/page.tsx");
    expect(page.indexOf("d.methods.map")).toBeGreaterThan(0);
    expect(page.indexOf('<PaymentMark method="apple"')).toBeGreaterThan(page.indexOf("d.methods.map"));
  });

  it("no help button in the top bar", () => {
    expect(read("components/diwan/Shell.tsx")).not.toContain('name="help"');
  });
});
