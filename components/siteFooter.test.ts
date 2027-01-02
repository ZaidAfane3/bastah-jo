/* The footer's links stand in the group they belong to, and every page of the website it can lead to is there once. */
import { describe, expect, it } from "vitest";
import { SITE_DEFAULTS } from "./siteContent";

describe("the website's footer", () => {
  const { columns, legal } = SITE_DEFAULTS.footer;
  const of = (title: string) => columns.find((c) => c.title.en === title)?.links.map((l) => l.href);
  it("the account's column holds only the account, the legal pages and the file for AI apps have their own place", () => {
    expect(of("Your account")).toEqual(["/signup", "/signup?tab=login", "/demo"]);
    expect(legal.map((l) => l.href)).toEqual(["/privacy", "/usage-policy", "/terms", "/llms.txt"]);
  });
  it("the blog, questions, about and contact pages are under Resources", () => {
    expect(of("Resources")).toEqual(["/blog", "/faq", "/about", "/contact"]);
  });
  it("no link is there twice", () => {
    const all = [...columns.flatMap((c) => c.links), ...legal].map((l) => l.href);
    expect(new Set(all).size).toBe(all.length);
  });
});
