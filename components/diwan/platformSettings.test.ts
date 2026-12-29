/* What Diwan can switch off (owner, 29 Dec 2026: only what costs money, depends on another company or stops harm). A new
   on/off setting fails here until it is on the owner's list too. */
import { describe, expect, it } from "vitest";
import { cleanSetting, DIWAN_SWITCHES, SETTING_DEFAULTS, SETTING_KEYS } from "./platformSettings";

/* Bastah Ship has its own page, and the plans' yes or no is which plan has a feature */
const NOT_SWITCHES = ["dukkan_ship", "plans"];
const switches = (v: unknown, at: string): string[] =>
  typeof v === "boolean" ? [at.replace(/\.on$/, "")] : v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => switches(x, `${at}.${k}`)) : [];

describe("the platform settings", () => {
  it("have the ten switches the owner kept, and no other", () => {
    const found = SETTING_KEYS.filter((k) => !NOT_SWITCHES.includes(k)).flatMap((k) => switches(SETTING_DEFAULTS[k], k));
    expect(found.sort()).toEqual([...DIWAN_SWITCHES].sort());
    expect(found.sort()).toEqual(["campaign_tracking", "cart_reminders", "custom_domains", "google_analytics", "instagram_import", "meta_pixel", "payment_methods.card", "payment_methods.cliq", "payment_methods.cod", "two_step_phone"]);
  });

  it("a row saved with the numbers that are now in the code keeps its switch", () => {
    expect(cleanSetting("cart_reminders", { on: false, max: 2, gapHours: 48, storeDay: 50, addressDay: 1 })).toEqual({ on: false });
    expect(cleanSetting("instagram_import", { on: false, maxPosts: 50 })).toEqual({ on: false });
    expect(cleanSetting("heard_about", { on: false, other: false, choices: [{ id: "tiktok", en: "TikTok", ar: "تيك توك" }] })).toEqual({ choices: [{ id: "tiktok", en: "TikTok", ar: "تيك توك" }] });
  });
});
