/* Under a store's emails there is no line on why the email came, who sent it or where replies go (owner, 29 Dec 2026): only
   a link, when there is one (the unsubscribe link of a campaign or a cart reminder). Bastah's own emails keep their line. */
import { describe, expect, it } from "vitest";
import { htmlOf, textOf } from "./emailLayout";
import { backInStockEmail, campaignStop, customerMailFrame, invoiceEmail, orderNoticeFrame, reminderEmail, returnEmail, type ReceiptOrder } from "./emailWords";
import { CART_AUTO_DEFAULT } from "@/components/cartReminderRules";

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

const LINE = /undefined|You got this email|[Rr]eplies go to|Sent (with|through|by) Bastah|وصلتك هذه الرسالة|أُرسلت (عبر|هذه)|يصل ردّك|والرد عليها/;
const order = { store: "Rose Shop", number: 7, name: "Sara Ali", items: [{ id: 1, name: "Cup", qty: 1, price: 2 }], total: 2, subtotal: 2 } as unknown as ReceiptOrder;

describe.each(["ar", "en"] as const)("a store's other emails in %s", (lang) => {
  const url = "https://bastah.co/shop";
  const cart = reminderEmail(lang, { store: "Rose Shop", slug: "shop", url, items: [{ name: "Cup", qty: 1, price: 2 }], total: 2, auto: { ...CART_AUTO_DEFAULT }, code: "", stop: url });
  const plain = { lang, subject: "S", text: "T", sender: "Rose Shop", contact: url };
  const back = backInStockEmail(lang, { store: "Rose Shop", product: "Cup", size: "", url });
  const ret = returnEmail(lang, { kind: "accepted", order, lines: [{ i: 0, q: 1 }], reason: "", amount: null, pay: null });
  const bill = invoiceEmail(lang, order);
  const all = {
    "cart reminder": cart,
    "back in stock": { ...plain, ...back },
    "message to a customer": { ...plain, details: customerMailFrame(lang, "Rose Shop", { order: 7 }).details },
    "order update": { ...plain, receipt: orderNoticeFrame(lang, "shipping", order).receipt },
    return: { ...plain, ...ret, button: { label: ret.button, url } },
    invoice: { ...plain, ...bill, button: { label: bill.button, url } },
  };
  it.each(Object.entries(all))("%s: no such line", (_, e) => {
    expect(htmlOf(e)).not.toMatch(LINE);
    expect(textOf(e)).not.toMatch(LINE);
  });
  it("Bastah's own emails keep theirs", () => {
    expect(textOf({ lang, subject: "S", text: "T" })).toMatch(LINE);
  });
});
