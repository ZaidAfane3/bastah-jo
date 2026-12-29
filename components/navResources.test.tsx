import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Nav } from "./Nav";
import { PrefsProvider } from "./Prefs";

vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), usePathname: () => "/", useRouter: () => ({ push() {}, prefetch() {} }) }));

/* Owner, 30 Dec 2026: «الموارد» went from the header when "Bastah in Claude" came in; both are there, Claude first */
describe("the header's Resources menu", () => {
  const html = renderToStaticMarkup(
    <PrefsProvider>
      <Nav />
    </PrefsProvider>,
  );
  const [bar, phone] = html.split('id="sheet"');
  it.each([["header", bar], ["phone menu", phone]])("is in the %s, after Bastah in Claude", (_, part) => {
    const claude = part.indexOf('/solutions/claude"');
    expect(claude).toBeGreaterThan(-1);
    for (const page of ["/blog", "/faq", "/about", "/contact"]) expect(part.indexOf(`${page}"`)).toBeGreaterThan(claude);
  });
});
