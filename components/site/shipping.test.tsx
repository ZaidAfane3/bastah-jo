/* The Shipping page's delivery answer: Bastah Ship's price and cities, as staff set them in Diwan, are its last sentence. */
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
  it("ends with the price and the cities once they are known", () => {
    expect(html("en", true)).toMatch(/to the doorstep\. The flat price and the cities covered: [^<]*3[^<]*, Amman, Zarqa\./);
    expect(html("ar", true)).toMatch(/حتى باب البيت\. سعر الشحن الثابت والمدن المشمولة: [^<]*3[^<]*، عمّان، الزرقاء\./);
  });
  it("is whole without them until then", () => {
    for (const lang of ["en", "ar"] as const) {
      expect(html(lang, false)).toContain(DELIVERY_Q.a[lang]);
      expect(html(lang, false)).not.toMatch(/cities covered|المدن المشمولة/);
    }
  });
});
