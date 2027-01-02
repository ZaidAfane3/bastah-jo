/* The guide an AI app reads (/SKILL.md): its addresses, tools and links are the real ones. */
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { GET } from "@/app/SKILL.md/route";
import { middleware } from "@/middleware";
import { AI_APP_SETUP } from "./aiApps";
import { AGENT_PROMPT, MCP_ADDRESS, SKILL_ADDRESS } from "./claudeConnect";
import { APP_PAGES } from "./safe";
import { SITE_HOST } from "./siteAddress";
import { GUIDE_TOOLS, SKILL_GUIDE } from "./skillGuide";
import { CLAUDE_PAGE, twinPageOf } from "./site/sitePages";

/* the names the server really has, read from its code */
const TOOLS = [...readFileSync("server/connect/tools.ts", "utf8").matchAll(/^ {4}name: "(\w+)",$/gm)].map((m) => m[1]);

describe("the guide's words", () => {
  it("starts with its name and what it is for", () => {
    expect(SKILL_GUIDE).toMatch(/^---\nname: [a-z-]+\ndescription: [^\n]{40,1024}\n---\n\n# Bastah\n/);
  });

  it("gives the address, the command and the five tools", () => {
    const g = SKILL_GUIDE;
    expect(g).toContain(`Enter this address and press Continue, then Add: ${MCP_ADDRESS}\n`);
    expect(g).toContain(`claude mcp add --transport http bastah ${MCP_ADDRESS}\n`);
    expect(TOOLS).toHaveLength(5);
    expect(Object.keys(GUIDE_TOOLS)).toEqual(TOOLS);
    for (const t of TOOLS) expect(g).toContain(`- ${t}: `);
    expect(g).not.toContain("opens soon");
  });

  it.each(["chatgpt", "perplexity"] as const)("gives the steps of %s and what its plan has to allow, as the website does", (app) => {
    const { open, plans, steps } = AI_APP_SETUP[app];
    for (const s of steps.en.slice(1)) expect(SKILL_GUIDE).toContain(`. ${s}\n`);
    for (const w of [open, plans.en]) expect(SKILL_GUIDE).toContain(w);
  });

  it("links only to Bastah's own open pages and the apps' pages where a store is connected, with no long dash", () => {
    expect(SKILL_GUIDE).not.toMatch(/[\u2013\u2014]/);
    const links = [...SKILL_GUIDE.matchAll(/https?:\/\/[^\s)`"]+/g)].map((m) => m[0].replace(/[.,:;]+$/, ""));
    expect(links.length).toBeGreaterThan(6);
    for (const l of links) {
      if ([MCP_ADDRESS, "https://claude.ai/customize/connectors", AI_APP_SETUP.chatgpt.open, AI_APP_SETUP.perplexity.open].includes(l)) continue;
      const u = new URL(l);
      expect(u.origin).toBe(`https://${SITE_HOST}`);
      const name = (twinPageOf(u.pathname) ?? u.pathname).slice(1);
      expect(name === "" || name === "llms.txt" || APP_PAGES.has(name) || u.pathname === CLAUDE_PAGE, l).toBe(true);
    }
  });

  it("is where the button's prompt and llms.txt point", () => {
    expect(AGENT_PROMPT.en).toContain(SKILL_ADDRESS);
    expect(AGENT_PROMPT.ar).toContain(SKILL_ADDRESS);
    expect(readFileSync("public/llms.txt", "utf8")).toContain("(https://bastah.co/SKILL.md)");
  });
});

describe("the address", () => {
  it("answers as markdown", async () => {
    const r = await GET();
    expect([r.status, r.headers.get("content-type"), r.headers.get("cache-control")]).toEqual([200, "text/markdown; charset=utf-8", "public, max-age=300"]);
    expect(await r.text()).toBe(SKILL_GUIDE);
  });

  it("goes past the store-link check as itself", async () => {
    const asked = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("not asked"));
    const r = await middleware(new NextRequest("https://bastah.co/SKILL.md"));
    expect([r.status, r.headers.get("x-middleware-next")]).toEqual([200, "1"]);
    expect(asked).not.toHaveBeenCalled();
    asked.mockRestore();
  });
});
