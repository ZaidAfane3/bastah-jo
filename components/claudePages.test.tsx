/* What a search engine or an AI app reads without running scripts: the server's own HTML of the website's pages follows
   Diwan's switch (claude_connect), and saving the switch makes those pages again. */
import { createElement, type ComponentType } from "react";
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

const setting = vi.hoisted(() => ({ on: false, broken: false }));
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/server/settings", async () => {
  const { SETTING_DEFAULTS } = await import("./diwan/platformSettings");
  return {
    readSetting: async (key: keyof typeof SETTING_DEFAULTS) => {
      if (setting.broken) throw new Error("no database");
      return key === "claude_connect" ? { on: setting.on } : SETTING_DEFAULTS[key];
    },
  };
});
vi.mock("@/server/staff", () => ({ staffRoute: (_section: string, run: unknown) => run, audit: async () => {} }));
vi.mock("@/server/tickets", () => ({
  inTransaction: (run: (c: unknown) => unknown) => Promise.resolve(run({ query: async () => ({ rows: [{ value: { on: false }, updated_by: null }] }) })),
}));

import { PUT } from "@/app/api/diwan/settings/route";
import ArFaq from "@/app/faq/page";
import ArHome from "@/app/page";
import ArPricing from "@/app/pricing/page";
import EnFaq from "@/app/en/faq/page";
import EnHome from "@/app/en/page";
import EnPricing from "@/app/en/pricing/page";
import { PrefsProvider } from "./Prefs";
import { CLAUDE_Q } from "./site/faqContent";
import { SiteSkeleton } from "./site/SiteSkeleton";
import { enPath, SITE_PAGES } from "./site/sitePages";

const html = async (Page: ComponentType) => new Response((await prerender(createElement(PrefsProvider, null, createElement(Page)))).prelude).text();
beforeEach(() => {
  Object.assign(setting, { on: false, broken: false });
  revalidatePath.mockClear();
});

describe("the server's HTML", () => {
  it.each([
    ["/pricing", ArPricing, "اسأل Claude عن متجرك", "(قريبًا)"],
    ["/en/pricing", EnPricing, "Ask Claude about your store", "(soon)"],
  ] as const)("%s: the line says soon only while the switch is off", async (_path, Page, line, soon) => {
    expect(await html(Page)).toContain(`${line} ${soon}</li>`);
    setting.on = true;
    expect(await html(Page)).toContain(`${line}</li>`);
    setting.broken = true;
    expect(await html(Page)).toContain(`${line} ${soon}</li>`);
  });

  /* it is in the page's HTML too, and is drawn before the switch is read */
  it.each([[undefined, "اسأل Claude"], ["en", "Ask Claude"]] as const)("the pricing page's loading screen says nothing about it (%s)", async (lang, line) => {
    expect(await html(() => createElement(SiteSkeleton, { page: "/pricing", lang }))).not.toContain(line);
  });

  it.each([
    ["/faq", ArFaq, CLAUDE_Q.q.ar],
    ["/en/faq", EnFaq, CLAUDE_Q.q.en.replace("'", "&#x27;")],
  ] as const)("%s: the question is there only while the switch is on", async (_path, Page, question) => {
    expect(await html(Page)).not.toContain(question);
    setting.on = true;
    expect(await html(Page)).toContain(question);
  });

  it.each([["/", ArHome], ["/en", EnHome]] as const)("%s: the button is there only while the switch is on", async (_path, Page) => {
    expect(await html(Page)).not.toContain("agent-side");
    setting.on = true;
    expect(await html(Page)).toContain("agent-side");
  });
});

it("saving the switch makes every website page again, in both languages", async () => {
  const req = new Request("http://localhost/api/diwan/settings", {
    method: "PUT",
    headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" },
    body: JSON.stringify({ key: "claude_connect", value: { on: true }, was: { on: false } }),
  });
  const res = await (PUT as unknown as (r: Request, me: { id: string; role: string }) => Promise<Response>)(req, { id: "1", role: "owner" });
  expect(res.status).toBe(200);
  const made = revalidatePath.mock.calls.map(([p]) => p);
  expect(made.sort()).toEqual(["/", ...SITE_PAGES.map((p) => p.path)].flatMap((p) => [p, enPath(p)]).sort());
});
