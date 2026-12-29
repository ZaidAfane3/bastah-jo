import { describe, expect, it } from "vitest";
import { campaignCode } from "./campaignCode";
import { cleanCampaign, labelledUrl, orderFigures, pageOf, placeLink } from "./campaignLinks";
import type { CountedOrder } from "./storeNumbers";
import { SITE_HOST } from "./siteAddress";
import { copy } from "./campaignResultsWords";

const at = `https://${SITE_HOST}`;

describe("a campaign's link", () => {
  it("only takes codes Bastah makes", () => {
    expect(campaignCode("cab23cd45")).toBe("cab23cd45");
    /* the merchant's own words, not codes */
    for (const w of ["campaign1", "christmas"]) expect(campaignCode(w)).toBeNull();
    expect(campaignCode(" E12 ")).toBe("e12");
    for (const v of ["", "summer-sale", "c123", "e0", "e", "cab23cd45|x", null, 5]) expect(campaignCode(v)).toBeNull();
  });
  it("keeps the page without the store's link name, and drops labels already on it", () => {
    expect(pageOf("", "oud")).toBe("");
    expect(pageOf(`${at}/oud`, "oud")).toBe("");
    expect(pageOf(`${at}/oud/`, "oud")).toBe("");
    expect(pageOf(`${at}/oud?p=3&utm_source=x&utm_campaign=y#top`, "oud")).toBe("?p=3#top");
    expect(pageOf(`${at}/oud/about`, "oud")).toBe("/about");
    for (const v of ["https://evil.com/oud", `${at}/oudh`, `${at}/other`, `http://${SITE_HOST}/oud`, "javascript:alert(1)"]) expect(pageOf(v, "oud")).toBeNull();
  });
  it("is the store's own page with the place and the code", () => {
    expect(placeLink("oud", "?p=3", "cab23cd45", "instagram")).toBe(`${at}/oud?p=3&utm_source=instagram&utm_campaign=cab23cd45`);
    expect(placeLink("oud", "", "cab23cd45", "tiktok")).toBe(`${at}/oud?utm_source=tiktok&utm_campaign=cab23cd45`);
    expect(labelledUrl(`${at}/oud`, "e7")).toBe(`${at}/oud?utm_campaign=e7`);
  });
  it("needs a name, and a page of this store", () => {
    expect(cleanCampaign({ name: "  Ramadan  ", page: "" }, "oud")).toEqual({ ok: true, name: "Ramadan", page: "" });
    expect(cleanCampaign({ name: "", page: "https://evil.com" }, "oud")).toEqual({ ok: false, fields: ["name", "page"] });
    expect(cleanCampaign({ name: "x".repeat(61) }, "oud")).toEqual({ ok: false, fields: ["name"] });
  });
});

describe("a campaign's orders", () => {
  const now = Date.UTC(2026, 11, 28, 12);
  const span = { from: now - 86_400_000, to: now + 1000 };
  const order = (o: Partial<CountedOrder>): CountedOrder =>
    ({ id: 1, customer: "", phone: "", total: 23, status: "pending", items: [{ id: 1, name: "Oud", qty: 2, price: 10 }], fulfil: "delivery", pay: "cash", delivery: 3, created: now - 1000, channel: 1, payment: "test", ...o }) as CountedOrder;
  it("counts a cash order as waiting until it is delivered, without its delivery fee", () => {
    expect(orderFigures([order({})], span, now)).toEqual({ orders: 1, sales: 0, waiting: 20 });
    expect(orderFigures([order({ status: "delivered", payment: "paid" })], span, now)).toEqual({ orders: 1, sales: 20, waiting: 0 });
  });
  it("leaves out a CliQ order not paid yet, a cancelled order's money, and orders of other days", () => {
    expect(orderFigures([order({ pay: "cliq" })], span, now)).toEqual({ orders: 0, sales: 0, waiting: 0 });
    expect(orderFigures([order({ status: "cancelled" })], span, now)).toEqual({ orders: 1, sales: 0, waiting: 0 });
    expect(orderFigures([order({ created: span.from - 1 })], span, now)).toEqual({ orders: 0, sales: 0, waiting: 0 });
  });
});

it("says the same things in both languages", () => {
  expect(copy.ar.how.list).toHaveLength(copy.en.how.list.length);
  expect(Object.keys(copy.ar.form)).toEqual(Object.keys(copy.en.form));
});
