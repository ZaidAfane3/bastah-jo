/* A small box never downloads the merchant's full photo: the shopper's orders, the return form, the menu's pictures and
   the invoice offer the copies the server makes (picture.ts), and an address that has no copies stays as it is */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CustomerOrder } from "@/server/returns";
import { InvoiceSheet, orderSheet } from "../InvoiceSheet";
import { jordanDayNumber } from "../jordanTime";
import { defaultInvoice } from "../ordersContent";
import type { Order } from "../records";
import { MegaMenu, type MegaCard, type MegaItem } from "./MegaMenu";
import { OrderView } from "./ReturnRequest";
import { OrderDetails } from "./ShopperPages";

const kept = `/media/${"a".repeat(24)}`;
const elsewhere = ["https://cdn.example.com/p.jpg", "data:image/webp;base64,AAAA", "/api/returns/photos/7"];

/* the <img> of this address in what is drawn, and its `sizes` */
const imgOf = (el: ReactElement, src: string) => {
  const found = (renderToStaticMarkup(el).match(/<img[^>]*>/g) ?? []).filter((t) => t.includes(` src="${src}"`));
  expect(found.length).toBeGreaterThan(0);
  return found;
};
/* what each place draws for a product's photo */
const places: Record<string, (image: string) => ReactElement> = {
  "the shopper's order": (image) => (
    <OrderDetails
      o={{ key: "rose-1009", number: 1009, store: { name: "Rose", slug: "rose" }, created: 1, status: "pending", items: [{ name: "Oud", qty: 1, price: 10, image }], subtotal: 10, discount: 0, delivery: 0, total: 10, fulfil: "delivery", city: "Amman", pay: "cash", paid: false, awaitingPayment: false }}
      lang="en"
      money={(n) => String(n)}
      onRated={() => {}}
    />
  ),
  "the return form": (image) => {
    const line = { i: 0, name: "Oud", qty: 1, left: 1, price: 10, paid: { qty: 1, left: 1, net: 10_000, netLeft: 10_000 }, ok: true, image };
    const order = { number: 1042, until: Date.now() + 86_400_000, today: jordanDayNumber(Date.now()), days: 7, mail: true, state: "ok", lines: [line], returns: [] } as CustomerOrder;
    return <OrderView slug="s" lang="en" prices="en" order={order} who={{ number: 1042 }} policy={null} just={false} draft={null} onOrder={() => {}} onLost={() => {}} />;
  },
  "the invoice": (image) => {
    const order = { id: 1046, customer: "x", phone: "", status: "delivered", channel: 1, created: 1, total: 10, delivery: 0, items: [{ id: 1, name: "Oud", qty: 1, price: 10, image }] } as unknown as Order;
    return <InvoiceSheet s={{ ...defaultInvoice, image: true, invoiceLang: "en" } as never} data={orderSheet(order, "en")} store={{ name: "S", logo: {} as never, color: "#000", url: "" }} />;
  },
};
const items = (image: string): MegaItem[] => [{ key: "a", title: "Oud", link: {}, image }];
const cards = (image: string): MegaCard[] => [{ key: "c", title: "New", image, link: {} }];
const menu = (compact: boolean, image: string, his: MegaCard[]) => (
  <MegaMenu title="Shop" items={his.length ? [] : items(image)} cards={his} open onOpen={() => {}} onClose={() => {}} compact={compact} lang="en" triggerClass="" pad="0" pictures counts={false} pop={false} />
);
for (const compact of [true, false]) {
  places[`a menu link's picture (${compact ? "phone" : "computer"})`] = (image) => menu(compact, image, []);
  places[`a menu's picture card (${compact ? "phone" : "computer"})`] = (image) => menu(compact, image, cards(image));
}

describe("a small box asks for a small copy", () => {
  for (const [name, draw] of Object.entries(places)) {
    it(`${name}: the server's copies for a stored photo, and any other address untouched`, () => {
      for (const img of imgOf(draw(kept), kept)) {
        expect(img).toContain(`srcSet="${kept}?w=320 320w, `);
        expect(img).toMatch(/ sizes="[^"]+"/);
      }
      for (const src of elsewhere) for (const img of imgOf(draw(src), src)) expect(img).not.toMatch(/srcset|sizes=/i);
    });
  }
  it("the ones drawn as thumbnails take the 320 copy on the sharpest phones, which on paper is still over 600 dots an inch", () => {
    for (const name of ["the shopper's order", "the return form", "the invoice"])
      for (const img of imgOf(places[name](kept), kept)) {
        const px = Number(/ sizes="(\d+)px"/.exec(img)?.[1]);
        expect(px * 4).toBeLessThanOrEqual(320);
      }
    /* the invoice's picture is 34px of a 96-dots-an-inch page (globals.css: A4 at 210mm) */
    expect(320 / (34 / 96)).toBeGreaterThan(600);
  });
});
