import { describe, expect, it } from "vitest";
import { defaultConfig, displayFamily, fontFamily } from "./config";
import { storeVars } from "./storeVars";

/* Bastah's own font (--font-sans: Thmanyah Sans) is licensed for Bastah's site, and a merchant's store keeps the font he chose */
describe("a store is never drawn in Bastah's own font", () => {
  it("none of the fonts a merchant can pick leads to it", () => {
    for (const stack of [...Object.values(fontFamily), ...Object.values(displayFamily)]) expect(stack).not.toContain("--font-sans");
  });
  it("a store with no font saved says its own, and so does any part of Bastah's inside it", () => {
    const theme = { ...defaultConfig.theme, font: undefined as never };
    const vars = storeVars(theme, "#ae72ff").vars as { fontFamily?: string; "--font-sans"?: string };
    expect(vars.fontFamily).toBe(fontFamily.readex);
    expect(vars["--font-sans"]).toBe("var(--font-readex)");
  });
});
