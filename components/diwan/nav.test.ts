/* Diwan's menu (owner, 29 Dec 2026): every page of the console is in it once, with an icon no other page has, and both
   logs stand behind one icon. */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DIWAN_NAV, NAV_GROUPS, NAV_HELP, navItemFor } from "./nav";

const CONSOLE = path.resolve(__dirname, "../../app/diwan/(console)");

describe("Diwan's menu", () => {
  it("leads to every page there is, and to no other", () => {
    const pages = readdirSync(CONSOLE, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(path.join(CONSOLE, d.name, "page.tsx"))).map((d) => `/diwan/${d.name}`);
    expect(DIWAN_NAV.map((i) => i.href).sort()).toEqual(["/diwan", ...pages].sort());
  });
  it("gives each page its own icon; the two logs share theirs", () => {
    const icons = DIWAN_NAV.filter((i) => i.group !== "logs").map((i) => i.icon);
    expect(new Set(icons).size).toBe(icons.length);
    const logs = DIWAN_NAV.filter((i) => i.group === "logs");
    expect(logs.map((i) => i.href)).toEqual(["/diwan/activity", "/diwan/merchant-log"]);
    expect(new Set(logs.map((i) => i.icon)).size).toBe(1);
    expect(icons).not.toContain(logs[0].icon);
    /* each section has one too, that no page has */
    const all = [...icons, logs[0].icon, ...Object.values(NAV_GROUPS).map((g) => g.icon)];
    expect(new Set(all).size).toBe(all.length);
  });
  it("says what each page is for, in both languages, beside its title", () => {
    expect(Object.keys(NAV_HELP).sort()).toEqual(DIWAN_NAV.map((i) => i.href).sort());
    for (const [href, h] of Object.entries(NAV_HELP)) {
      expect(h.en.length > 30 && /[\u0600-\u06ff]/.test(h.ar), href).toBe(true);
      expect(h.en + h.ar, href).not.toMatch(/[\u2013\u2014]/);
    }
  });
  it("has no section with a single page, and each page knows its item", () => {
    for (const g of Object.keys(NAV_GROUPS)) expect(DIWAN_NAV.filter((i) => i.group === g).length, g).toBeGreaterThan(1);
    expect(navItemFor("/diwan/merchant-log")?.en).toBe("Merchant log");
    expect(navItemFor("/diwan/shops/7")?.href).toBe("/diwan/shops");
  });
});
