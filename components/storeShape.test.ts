/* Back at a store's page the browser kept (app/[slug]/PublicStore.tsx): what is changed in its place, and what loads it again */
import { expect, it } from "vitest";
import { storeShape, type PublicStoreOpen } from "./publicStore";
import { sanitizeDesign } from "./safeDesign";
import { defaultConfig } from "./storefront/config";

/* a design as it is read, with tiles saved before each had a key of its own */
const design = () => sanitizeDesign({ ...defaultConfig, sections: [{ id: "tiles", type: "tiles", visible: true, settings: { title: { en: "", ar: "" }, columns: 3, items: [{ image: "/demo/perfume/p1.jpg", label: { en: "Oud", ar: "" }, link: "products" }] } }] });
const store = (o: object = {}) => ({ status: "open", setup: { name: "Yasmin", slug: "yasmin" }, design: design(), template: null, products: [{ id: 1, name: "Oud", price: 10, quantity: 3 }, { id: 2, name: "Musk", price: 5 }], pages: [{ id: 5, title: { en: "About" } }], freeDelivery: { on: false, min: 0 }, ...o }) as unknown as PublicStoreOpen;

it("the same store read twice is the same, and so is one with other prices, stock, categories or offers", () => {
  expect(JSON.stringify(design())).not.toBe(JSON.stringify(design())); /* new keys each time */
  expect(storeShape(store())).toBe(storeShape(store()));
  expect(storeShape(store({ products: [{ id: 1, name: "Oud", price: 12, quantity: 0 }, { id: 2 }], categories: [{ id: 1 }], freeDelivery: { on: true, min: 9 }, discounts: [{}], ordersPaused: true, ownHost: "www.my-shop.com" }))).toBe(storeShape({ ...store(), categories: [], discounts: [], ordersPaused: undefined, ownHost: undefined }));
});

it("a closed store, another design, page, setting or list of products is not", () => {
  const was = storeShape(store());
  const others = [undefined, { status: "paused", name: "Yasmin" }, { status: "unavailable" }, store({ design: { ...design(), theme: { background: "#000000" } } }), store({ pages: [] }), store({ setup: { name: "Rose", slug: "yasmin" } }), store({ products: [{ id: 1 }] }), store({ onlyLang: "ar" })];
  for (const o of others) expect(storeShape(o as PublicStoreOpen | undefined)).not.toBe(was);
});

it("the page's copy at the merchant's own domain is the same store as the one read again there, though its parts are in another order", () => {
  /* as app/[slug]/PublicStore.tsx makes it, and as it comes from the server */
  const sent = { ...store(), ownHost: "www.my-shop.com" };
  expect(storeShape(sent)).toBe(storeShape(store()));
  /* an offer or a pause that was not there when he left comes in the middle */
  const { setup, ...rest } = store();
  expect(storeShape({ ordersPaused: true, discounts: [], ...rest, setup } as unknown as PublicStoreOpen)).toBe(storeShape(sent));
});
