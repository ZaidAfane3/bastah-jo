import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const lang = vi.hoisted(() => ({ now: "en" as "en" | "ar" }));
vi.mock("@/components/useSiteContent", async (real) => ({ ...(await real<typeof import("@/components/useSiteContent")>()), useSiteLang: () => lang.now }));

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
  it("is not said for a theme that is not for sale", async () => {
    expect((await draw("en", { wishah: 0 })).match(/Price:/g)).toHaveLength(1);
  });
});
