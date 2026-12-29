import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SHAKE } from "./ErrorShake";
import { LEGAL_DOCS, LEGAL_LOOK, readMinutes } from "./legalContent";

/* Cheap guards for what the owner asked on 29 Dec 2026, read from the files: a later change that brings one back fails here */
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const pages = (dir: string): string[] => readdirSync(join(process.cwd(), dir), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx")).map((f) => `${dir}/${f}`);
const DIWAN = pages("app/diwan/(console)");

describe("Diwan's pages", () => {
  it("draw the \"?\" once, beside the title: a page never adds its own", () => {
    expect(DIWAN.length).toBeGreaterThan(15);
    expect(DIWAN.filter((f) => (read(f).match(/<PageHelp\b/g) ?? []).length > 1)).toEqual([]);
  });
  it("the card that recorded a payment by hand is not back on Payments", () => {
    expect(read("app/diwan/(console)/payments/page.tsx")).not.toMatch(/تسجيل دفعة مستلمة|Record a payment/);
  });
  it("the sign-in has the mark alone, without «للموظفين فقط»", () => {
    expect(read("app/diwan/login/LoginForm.tsx")).not.toMatch(/للموظفين فقط|Staff only/i);
  });
});

describe("a list with nothing in it", () => {
  it("doesn't show its filters first on Orders and Products: grey shapes while loading", () => {
    expect(read("components/Orders.tsx")).toMatch(/\{loading \? \(\s*<div[^>]*aria-hidden/);
    expect(read("components/Products.tsx")).toMatch(/\{!ready && !failed \? \(\s*<div className="pp-lh" aria-hidden/);
  });
});

describe("a row pressed anywhere", () => {
  it("keeps its cover over the whole row while it is pressed: a shrinking button would pull it back to its words", () => {
    const css = read("components/cartsList.css");
    expect(css).toMatch(/\.cl-count::after \{[^}]*inset: 0/);
    expect(css).toMatch(/\.cl-count:active \{ scale: none; filter: none; \}/);
    expect(css).toMatch(/\.cl-journey \{ pointer-events: none; \}/);
    expect(read("components/PressFeel.tsx")).toMatch(/const STILL = .*\.cl-count/);
  });
});

describe("a customer's hidden email", () => {
  it("starts again for each order and message: one customer's address never shows under another", () => {
    for (const f of ["components/OrderBoard.tsx", "components/Orders.tsx", "components/CustomerMail.tsx"])
      for (const tag of read(f).match(/<HiddenEmail\b[^>]*/g) ?? []) expect(tag, f).toMatch(/<HiddenEmail key=/);
  });
  it("is not promised to stay hidden, as a press shows it", () => {
    expect(read("components/CustomerMail.tsx")).not.toMatch(/stays hidden|بريده مخفي/);
    expect(read("server/emailWords.ts")).not.toMatch(/email stays hidden\$|يبقى بريده مخفي/);
  });
});

describe("the line chart", () => {
  it("keeps the days its strip leaves out cut away: the drawing's clip ends with it", () => {
    expect(read("components/lineChart.css")).toMatch(/\.lc-draw \{ animation: lc-draw [^;]* backwards; \}/);
  });
});

describe("a form's error", () => {
  it("shakes on every page and ends where it started", () => {
    expect(read("app/layout.tsx")).toContain("<ErrorShake />");
    expect(SHAKE.at(0)?.translate).toBe("0");
    expect(SHAKE.at(-1)?.translate).toBe("0");
  });
});

describe("the privacy policy and the terms", () => {
  const words = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(words) : []);
  it("the short words over them have both languages and no long dash", () => {
    const all = words(LEGAL_LOOK);
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((w) => !w.trim() || /[–—]/.test(w))).toEqual([]);
  });
  it("what they promise in short is in the text itself", () => {
    expect(JSON.stringify(LEGAL_DOCS.privacy)).toContain("We do not sell personal data");
    expect(JSON.stringify(LEGAL_DOCS.terms)).toContain("Bastah takes no commission on your sales");
  });
  it("say how long they take to read", () => {
    for (const lang of ["en", "ar"] as const) expect(readMinutes(LEGAL_DOCS.privacy, lang)).toBeGreaterThan(3);
  });
});
