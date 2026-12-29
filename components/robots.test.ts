/* robots.txt (app/robots.ts): the guide for AI apps is open before the launch too, or Claude refuses to read it when the
   landing page's button sends it there (owner, 29 Dec 2026); nothing else is until SEARCH_INDEXING=on */
import { afterEach, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import { GET } from "@/app/SKILL.md/route";

afterEach(() => vi.unstubAllEnvs());

it("before the launch: only the guide", () => {
  vi.stubEnv("SEARCH_INDEXING", "");
  expect(robots()).toEqual({ rules: [{ userAgent: "*", allow: "/SKILL.md", disallow: "/" }] });
});
it("launched: open, with the private pages closed", () => {
  vi.stubEnv("SEARCH_INDEXING", "on");
  const rules = robots().rules as { allow: string[]; disallow: string[] }[];
  expect(rules.every((r) => r.allow.includes("/") && r.allow.includes("/themes/*.webp$") && !r.disallow.includes("/") && r.disallow.includes("/settings/"))).toBe(true);
});
it("the guide itself is never a search result", async () => {
  expect((await GET()).headers.get("X-Robots-Tag")).toBe("noindex");
});
