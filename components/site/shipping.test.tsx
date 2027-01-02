/* The Shipping page's delivery answer: Bastah Ship's cities, as staff set them in Diwan, are its last sentence. Its price
   is nowhere on the page (owner, 1 Jan 2027). */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ lang: "en" as "en" | "ar", heard: true, cities: [{ en: "Amman", ar: "عمّان" }, { en: "Zarqa", ar: "الزرقاء" }] }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: page.lang, setLang: () => {} }) }));
vi.mock("@/components/platformPublic", async (real) => ({
  ...(await real<object>()),
  useSettingsHeard: () => page.heard,
  usePublicSettings: () => ({ dukkan_ship: { price: 3, policy: { en: "", ar: "" }, cities: page.cities, features: [] } }),
}));

import { DELIVERY_Q } from "@/components/siteContent";
import { ShippingPage } from "./shipping";

describe("the delivery answer on the Shipping page", () => {
  const html = (lang: "en" | "ar", heard: boolean) => {
    Object.assign(page, { lang, heard });
    return renderToStaticMarkup(createElement(ShippingPage));
  };
  it("ends with the cities once they are known", () => {
    expect(html("en", true)).toMatch(/from your dashboard\. The cities Bastah Ship covers: Amman, Zarqa\./);
    expect(html("ar", true)).toMatch(/من لوحة التحكم\. المدن التي يغطيها شحن بسطة: عمّان، الزرقاء\./);
  });
  it("the page never shows Bastah Ship's price", () => {
    for (const lang of ["en", "ar"] as const) for (const heard of [true, false]) expect(html(lang, heard)).not.toMatch(/\b3(\.00)? ?JOD|(^|[^0-9.])3(\.00)? ?د\.أ|per order|لكل طلب|to confirm|بانتظار التأكيد/);
  });
  it("is whole without them until then", () => {
    for (const lang of ["en", "ar"] as const) {
      expect(html(lang, false)).toContain(DELIVERY_Q.a[lang].replace(/'/g, "&#x27;"));
      expect(html(lang, false)).not.toMatch(/cities Bastah Ship covers|المدن التي يغطيها/);
    }
  });
});
