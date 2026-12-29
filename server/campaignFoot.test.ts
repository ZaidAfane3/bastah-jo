/* Under a store's campaign email there is the unsubscribe link alone, with no line on why the email came or who sent it
   (owner, 29 Dec 2026). Emails that do have a line under them keep it. */
import { describe, expect, it } from "vitest";
import { htmlOf, textOf } from "./emailLayout";
import { campaignStop } from "./emailWords";

const url = "https://bastah.co/unsubscribe?t=x";
const email = (lang: "ar" | "en", text?: string) => ({
  lang, subject: "Offers", sender: "Rose Shop", heading: "Offers", text: "This week only.", foot: { lang, ...(text ? { text } : {}), link: { label: campaignStop(lang), url } },
});

describe.each(["ar", "en"] as const)("a campaign email in %s", (lang) => {
  it("has the unsubscribe link and nothing about why it came", () => {
    for (const out of [htmlOf(email(lang)), textOf(email(lang))]) {
      expect(out.replace(/&#39;|&#x27;/g, "'")).toContain(campaignStop(lang));
      expect(out).toContain(url);
      expect(out).not.toMatch(/undefined|You got this email|replies go to|وصلتك هذه الرسالة|والرد عليها/);
    }
  });
  it("a line given is still drawn", () => {
    expect(htmlOf(email(lang, "A line."))).toContain("A line.");
    expect(textOf(email(lang, "A line."))).toContain("A line.");
  });
});
