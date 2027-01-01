import { describe, expect, it, vi } from "vitest";

/* The unsubscribe pages' tab title is in the language of the email the link came from */
vi.mock("@/server/merchantCampaigns", () => ({
  unsubLinkLang: (t: string) => (t === "en-link" ? "en" : t === "ar-link" ? "ar" : null),
  marketingUnsubInfo: async () => null,
  readUnsubText: async () => ({ ar: "", en: "" }),
}));

describe("the unsubscribe pages' titles", () => {
  const title = async (page: { generateMetadata: (p: { searchParams: Promise<Record<string, string>> }) => Promise<{ title?: unknown }> }, sp: Record<string, string>) =>
    (await page.generateMetadata({ searchParams: Promise.resolve(sp) })).title;
  it("a store's", async () => {
    const page = await import("@/app/unsubscribe/page");
    expect(await title(page, { l: "en" })).toBe("Unsubscribe | Bastah");
    expect(await title(page, { l: "ar" })).toBe("إلغاء الاشتراك | بسطة");
    expect(await title(page, {})).toBe("إلغاء الاشتراك | بسطة");
  });
  it("Bastah's own", async () => {
    const page = await import("@/app/unsubscribe/bastah/page");
    expect(await title(page, { t: "en-link" })).toBe("Bastah's marketing emails | Bastah");
    expect(await title(page, { t: "ar-link" })).toBe("رسائل بسطة التسويقية | بسطة");
    expect(await title(page, { t: "broken" })).toBe("رسائل بسطة التسويقية | بسطة");
  });
});
