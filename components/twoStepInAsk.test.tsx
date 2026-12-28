/* The setup of 2-step sign-in inside the page that asks for it (TwoStepPrompt.tsx): in place, never sent to the settings */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const lang = vi.hoisted(() => ({ now: "en" as "en" | "ar" }));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: lang.now }), LangSwitch: () => null }));
vi.mock("./leaveGuard", () => ({ useLeaveGuard: () => {} }));
const { TwoStepSettings } = await import("./TwoStepSettings");
const draw = (by: "email" | "phone") =>
  renderToStaticMarkup(<TwoStepSettings email="sara@example.test" inAsk={{ by, onBack() {}, onDone() {}, onWay() {}, onHold() {} }} />);

it("by email: the password at once, in the page's own look", () => {
  for (const [l, title, back] of [["en", "Confirm with your password", "Back"], ["ar", "أكّد بكلمة المرور", "رجوع"]] as const) {
    lang.now = l;
    const html = draw("email");
    for (const has of [title, back, "sara@example.test", 'id="two-step-password"', "tv-btn", "tv-title"]) expect(html).toContain(has);
    expect(html).not.toContain('id="two-step-phone"');
  }
});
it("by phone: its number first", () => {
  lang.now = "en";
  const html = draw("phone");
  expect(html).toContain("Your WhatsApp number");
  expect(html).toContain('id="two-step-phone"');
  expect(html).not.toContain('id="two-step-password"');
});
it("the page that asks has no way to the settings", () => {
  expect(readFileSync("components/TwoStepPrompt.tsx", "utf8")).not.toMatch(/href=|router\.|"\/settings#/);
});
