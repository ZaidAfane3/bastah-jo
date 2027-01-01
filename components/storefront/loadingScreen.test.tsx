/* The store's loading screen (StorefrontTheme `skeleton`) is replaced by the store a moment later: it has no cart, whose
   look for an order on its way would take the answer and forget the order before the store shows its thank-you */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PublicStore } from "@/app/[slug]/PublicStore";
import { PrefsProvider } from "../Prefs";
import type { PublicStoreOpen } from "../publicStore";
import { defaultConfig } from "./config";
import { StorefrontTheme } from "./StorefrontTheme";

vi.mock("next/navigation", async () => ({ ServerInsertedHTMLContext: (await vi.importActual<typeof import("react")>("react")).createContext(null), useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/s", useSearchParams: () => new URLSearchParams() }));
vi.mock("./Cart", async (real) => ({ ...(await real<object>()), CartPanel: () => "THE CART" }));

const drawn = (skeleton: boolean) => renderToStaticMarkup(<PrefsProvider><StorefrontTheme config={defaultConfig} store={{ name: "Amman Fashion", description: "", color: "#ae72ff", phone: "" }} firstLang="en" skeleton={skeleton} /></PrefsProvider>);

it("the store has a cart, its loading screen has none", () => {
  expect([drawn(false).includes("THE CART"), drawn(true).includes("THE CART")]).toEqual([true, false]);
});

it("on a phone the free delivery line is in its first drawing and in the store's, so nothing moves down for it", () => {
  const setup = { name: "Amman Fashion", description: "", color: "#ae72ff", slug: "s", logo: "", phone: "", pickup: true, shipping: { mode: "seen" } } as PublicStoreOpen["setup"];
  const store: PublicStoreOpen = { status: "open", setup, design: { ...defaultConfig, announcement: { ...defaultConfig.announcement, show: false } }, template: null, products: [], pages: [], freeDelivery: { on: true, min: 25 } };
  const page = (skeleton: boolean) => renderToStaticMarkup(<PrefsProvider><PublicStore store={store} phone lang="en" skeleton={skeleton} /></PrefsProvider>);
  for (const skeleton of [true, false]) expect(page(skeleton)).toContain("Free delivery on orders above");
});
