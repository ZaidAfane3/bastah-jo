import { afterEach, describe, expect, it, vi } from "vitest";
import { MOBILE_SENDING } from "./campaignRules";
import { NOTIFY_EVENTS, notifyLive } from "./notifyPrefs";
import { canSendBy, sendByNow, WHATSAPP_MESSAGES } from "./whatsappSending";

/* Everything Bastah would send by WhatsApp follows one fact (whatsappSending.ts), and email always works */
afterEach(() => {
  vi.doUnmock("./whatsappSending");
  vi.resetModules();
});

describe("messages by WhatsApp", () => {
  it("are off: campaigns and notifications by WhatsApp wait, the email ones work", () => {
    expect(WHATSAPP_MESSAGES).toBe(false);
    expect(MOBILE_SENDING).toBe(false);
    expect(NOTIFY_EVENTS.filter((e) => notifyLive(e, "whatsapp"))).toEqual([]);
    expect(NOTIFY_EVENTS.filter((e) => notifyLive(e, "email"))).toEqual(["newOrder", "lowStock", "outOfStock"]);
  });

  it("a product's alert shows email, the only choice, whatever was saved; the saved choice counts again once they are on", () => {
    for (const saved of ["whatsapp", "email", "both"] as const) {
      expect(sendByNow(saved, false)).toBe("email");
      expect(sendByNow(saved, true)).toBe(saved);
      expect(canSendBy(saved, false)).toBe(saved === "email");
      expect(canSendBy(saved, true)).toBe(true);
    }
  });

  it("the one fact turns campaigns and notifications on together", async () => {
    vi.resetModules();
    vi.doMock("./whatsappSending", () => ({ WHATSAPP_MESSAGES: true }));
    expect((await import("./campaignRules")).MOBILE_SENDING).toBe(true);
    const on = (await import("./notifyPrefs")).notifyLive;
    expect([on("newOrder", "whatsapp"), on("lowStock", "whatsapp"), on("storeRating", "whatsapp")]).toEqual([true, true, false]);
  });
});
