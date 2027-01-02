/* What a search engine or an AI app reads without running scripts: the server's own HTML of the website's pages
   names Bastah in Claude, ChatGPT and Perplexity, and saving support's contact in Diwan makes those pages again. */
import { createElement, type ComponentType } from "react";
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

const setting = vi.hoisted(() => ({ broken: false }));
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/server/settings", async () => {
  const { SETTING_DEFAULTS } = await import("./diwan/platformSettings");
  return {
    readSetting: async (key: keyof typeof SETTING_DEFAULTS) => {
      if (setting.broken) throw new Error("no database");
      return SETTING_DEFAULTS[key];
    },
  };
});
vi.mock("@/server/staff", () => ({ staffRoute: (_section: string, run: unknown) => run, audit: async () => {} }));
vi.mock("@/server/tickets", () => ({
  inTransaction: (run: (c: unknown) => unknown) => Promise.resolve(run({ query: async () => ({ rows: [] }) })),
}));

import { PUT } from "@/app/api/diwan/settings/route";
import ArFaq from "@/app/faq/page";
import ArHome from "@/app/page";
import ArPricing from "@/app/pricing/page";
import EnFaq from "@/app/en/faq/page";
import EnHome from "@/app/en/page";
import EnPricing from "@/app/en/pricing/page";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { PrefsProvider } from "./Prefs";
import { CLAUDE_Q } from "./site/faqContent";
import { enPath, SITE_PAGES } from "./site/sitePages";

const html = async (Page: ComponentType) => new Response((await prerender(createElement(PrefsProvider, null, createElement(Page)))).prelude).text();
beforeEach(() => {
  setting.broken = false;
  revalidatePath.mockClear();
});

describe("the server's HTML", () => {
  it.each([
    ["/pricing", ArPricing, "اسأل Claude أو ChatGPT أو Perplexity عن متجرك"],
    ["/en/pricing", EnPricing, "Ask Claude, ChatGPT or Perplexity about your store"],
  ] as const)("%s: the line is there, also when Diwan's settings can't be read", async (_path, Page, line) => {
    expect(await html(Page)).toContain(`${line}</li>`);
    setting.broken = true;
    expect(await html(Page)).toContain(`${line}</li>`);
  });

  it.each([
    ["/faq", ArFaq, CLAUDE_Q.q.ar],
    ["/en/faq", EnFaq, CLAUDE_Q.q.en.replace("'", "&#x27;")],
  ] as const)("%s: the question is there", async (_path, Page, question) => {
    expect(await html(Page)).toContain(question);
  });

  it.each([["/", ArHome], ["/en", EnHome]] as const)("%s: the button is there", async (_path, Page) => {
    expect(await html(Page)).toContain("agent-side");
  });
});

it("saving support's contact makes every website page again, in both languages", async () => {
  const req = new Request("http://localhost/api/diwan/settings", {
    method: "PUT",
    headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" },
    body: JSON.stringify({ key: "support_contact", value: { phone: "", whatsapp: "", email: "help@bastah.co" }, was: SETTING_DEFAULTS.support_contact }),
  });
  const res = await (PUT as unknown as (r: Request, me: { id: string; role: string }) => Promise<Response>)(req, { id: "1", role: "owner" });
  expect(res.status).toBe(200);
  const made = revalidatePath.mock.calls.map(([p]) => p);
  expect(made.sort()).toEqual(["/", ...SITE_PAGES.map((p) => p.path)].flatMap((p) => [p, enPath(p)]).sort());
});
