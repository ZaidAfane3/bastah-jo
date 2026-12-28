/* The "did it arrive?" reminder's words and link in the bell, and Diwan's number of days */
import { describe, expect, it } from "vitest";
import { cleanSetting, SETTING_DEFAULTS } from "./diwan/platformSettings";
import { notificationLink, serverNotificationText, type AppNotification } from "./notifications";

const ask = (number: string, count: string): AppNotification => ({ id: "s:1", kind: "askArrived", params: { number, count }, ts: 0, read: false });
const plain = (s: string) => s.replace(/[\u2068\u2069]/g, "");

describe("did it arrive?", () => {
  it("names one order and opens it; several open Orders", () => {
    expect(plain(serverNotificationText(ask("12", "1"), "en"))).toBe("Did order #12 arrive? If it did, mark it Delivered.");
    expect(plain(serverNotificationText(ask("12", "1"), "ar"))).toBe("هل وصل الطلب رقم 12؟ إذا وصل، غيّر حالته إلى «تم التوصيل».");
    expect(notificationLink(ask("12", "1"))).toBe("/orders?open=12");
    for (const [n, ar] of [["2", "طلبان"], ["5", "5 طلبات"], ["14", "14 طلبًا"]]) {
      expect(serverNotificationText(ask("12", n), "ar")).toContain(ar);
      expect(serverNotificationText(ask("12", n), "en")).toContain(`${n} orders`);
      expect(notificationLink(ask("12", n))).toBe("/orders");
    }
  });

  it("starts at 3 days and takes whole days from 1 to 30", () => {
    expect(SETTING_DEFAULTS.arrived_reminder).toEqual({ days: 3 });
    expect(cleanSetting("arrived_reminder", { days: 5 })).toEqual({ days: 5 });
    for (const days of [0, 2.5, 31, "x", null]) expect(cleanSetting("arrived_reminder", { days })).toBeNull();
  });
});
