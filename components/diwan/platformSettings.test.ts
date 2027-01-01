/* What Diwan can switch off (owner, 29 Dec 2026: only what costs money, depends on another company or stops harm). A new
   on/off setting fails here until it is on the owner's list too. */
import { describe, expect, it } from "vitest";
import { SUPPORT_REPLY } from "../platformPublic";
import { ARRIVED_REMINDER_DAYS, CAMPAIGN_GAP_DAYS, CARD_LEVELS, cleanSetting, DIWAN_SWITCHES, HEARD_CHOICES, SALES_TAX, SETTING_DEFAULTS, SETTING_KEYS } from "./platformSettings";

/* Bastah Ship has its own page, and the plans' yes or no is which plan has a feature */
const NOT_SWITCHES = ["dukkan_ship", "plans"];
const switches = (v: unknown, at: string): string[] =>
  typeof v === "boolean" ? [at.replace(/\.on$/, "")] : v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => switches(x, `${at}.${k}`)) : [];

describe("the platform settings", () => {
  it("have the nine switches the owner kept, the one for Claude in Diwan and Waitlist mode, and no other", () => {
    const found = SETTING_KEYS.filter((k) => !NOT_SWITCHES.includes(k)).flatMap((k) => switches(SETTING_DEFAULTS[k], k));
    expect(found.sort()).toEqual([...DIWAN_SWITCHES].sort());
    expect(found.sort()).toEqual(["custom_domains", "google_analytics", "instagram_import", "meta_pixel", "payment_methods.card", "payment_methods.cliq", "payment_methods.cod", "photo_ai", "staff_claude", "two_step_phone", "waitlist"]);
  });

  it("a row saved with the numbers that are now in the code keeps its switch", () => {
    expect(cleanSetting("instagram_import", { on: false, maxPosts: 50 })).toEqual({ on: false });
  });

  /* owner, 29 Dec 2026: their forms are gone, their values are in the code */
  it("what was moved into the code has no setting left, and the value the owner gave", () => {
    for (const k of ["sales_tax", "bastah_card", "arrived_reminder", "cart_reminders", "campaign_limits", "campaign_tracking", "heard_about", "support_reply_hours", "store_legal_templates"]) expect(SETTING_KEYS).not.toContain(k);
    expect([CAMPAIGN_GAP_DAYS, ARRIVED_REMINDER_DAYS, CARD_LEVELS, SALES_TAX.standard]).toEqual([3, 3, { silver: 5, gold: 75, black: 100 }, 1600]);
    expect(SALES_TAX.rates).toContain(SALES_TAX.standard);
    expect(HEARD_CHOICES.map((c) => c.id)).toEqual(["social", "google", "friend"]);
    expect(SUPPORT_REPLY).toEqual({ en: "We usually reply within 30 minutes.", ar: "نردّ عادةً خلال 30 دقيقة." });
  });
});
