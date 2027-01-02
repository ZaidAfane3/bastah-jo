import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const lang = vi.hoisted(() => ({ now: "en" as "en" | "ar" }));
vi.mock("@/components/useSiteContent", async (real) => ({ ...(await real<typeof import("@/components/useSiteContent")>()), useSiteLang: () => lang.now }));

/* the top and the closing banner need the whole website around them */
vi.mock("./parts", () => ({ PageHero: () => null, PageCta: () => null, PageLinks: () => null }));

/* Owner, 30 Dec 2026: the website said "to be set soon" beside themes the theme store was already selling */
describe("what a theme costs on the website", () => {
  const draw = async (now: "en" | "ar", prices: Record<string, number>) => {
    lang.now = now;
    const { ThemeCards } = await import("./themeCards");
    return renderToStaticMarkup(<ThemeCards ids={["lamma", "wishah", "masar"]} prices={prices} />).replace(/<[^>]*>/g, "|");
  };
  it("is the price it is given, and free for 0", async () => {
    expect(await draw("en", { lamma: 39, wishah: 0, masar: 12.5 })).toMatch(/Price: 39(\.00)? JOD[\s\S]*Price: Free[\s\S]*Price: 12\.50 JOD/);
    expect(await draw("ar", { lamma: 39, wishah: 0, masar: 12.5 })).toMatch(/السعر: 39[\s\S]*السعر: مجاني[\s\S]*السعر: 12\.50/);
  });
  it("is not said on the themes page (owner, 2 Jan 2027)", async () => {
    for (const now of ["en", "ar"] as const) {
      lang.now = now;
      const { ThemesPage } = await import("./themes");
      const html = renderToStaticMarkup(<ThemesPage />);
      expect(html.match(/class="thp__card"/g)).toHaveLength(7);
      expect(html).not.toContain("thp__price");
    }
  });
  it("is not said for a theme that is not for sale", async () => {
    expect((await draw("en", { wishah: 0 })).match(/Price:/g)).toHaveLength(1);
  });
});
