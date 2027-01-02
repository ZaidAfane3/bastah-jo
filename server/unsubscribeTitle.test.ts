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
    expect(await title(page, { l: "en" })).toBe("Bastah | Unsubscribe");
    expect(await title(page, { l: "ar" })).toBe("بسطة | إلغاء الاشتراك");
    expect(await title(page, {})).toBe("بسطة | إلغاء الاشتراك");
  });
  it("Bastah's own", async () => {
    const page = await import("@/app/unsubscribe/bastah/page");
    expect(await title(page, { t: "en-link" })).toBe("Bastah | Bastah's marketing emails");
    expect(await title(page, { t: "ar-link" })).toBe("بسطة | رسائل بسطة التسويقية");
    expect(await title(page, { t: "broken" })).toBe("بسطة | رسائل بسطة التسويقية");
  });
  /* the page's own switch keeps its choice in the address (&l=): a reload opened the email's language again */
  it("Bastah's own opens in the language chosen on it since, title and words", async () => {
    const page = await import("@/app/unsubscribe/bastah/page");
    const opens = async (sp: Record<string, string>) => ((await page.default({ searchParams: Promise.resolve(sp) })) as { props: { linkLang: string } }).props.linkLang;
    expect(await title(page, { t: "ar-link", l: "en" })).toBe("Bastah | Bastah's marketing emails");
    expect([await opens({ t: "ar-link", l: "en" }), await opens({ t: "en-link", l: "ar" }), await opens({ t: "en-link" }), await opens({ t: "en-link", l: "fr" })]).toEqual(["en", "ar", "en", "en"]);
  });
});
