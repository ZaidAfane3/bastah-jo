/* The guide an AI app reads (/SKILL.md): its addresses, tools and links are the real ones, and it never says a store can
   be connected while Diwan's switch is off. */
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const setting = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/server/settings", () => ({ readSetting: setting.read }));

import { GET } from "@/app/SKILL.md/route";
import { middleware } from "@/middleware";
import { AGENT_PROMPT, MCP_ADDRESS, SKILL_ADDRESS } from "./claudeConnect";
import { APP_PAGES } from "./safe";
import { SITE_HOST } from "./siteAddress";
import { GUIDE_TOOLS, skillGuide } from "./skillGuide";
import { CLAUDE_PAGE } from "./site/sitePages";

/* the names the server really has, read from its code */
const TOOLS = [...readFileSync("server/connect/tools.ts", "utf8").matchAll(/^ {4}name: "(\w+)",$/gm)].map((m) => m[1]);

describe("the guide's words", () => {
  it("starts with its name and what it is for", () => {
    for (const on of [true, false]) expect(skillGuide(on)).toMatch(/^---\nname: [a-z-]+\ndescription: [^\n]{40,1024}\n---\n\n# Bastah\n/);
  });

  it("on: gives the address, the command and the five tools", () => {
    const g = skillGuide(true);
    expect(g).toContain(`Enter this address and press Continue, then Add: ${MCP_ADDRESS}\n`);
    expect(g).toContain(`claude mcp add --transport http bastah ${MCP_ADDRESS}\n`);
    expect(TOOLS).toHaveLength(5);
    expect(Object.keys(GUIDE_TOOLS)).toEqual(TOOLS);
    for (const t of TOOLS) expect(g).toContain(`- ${t}: `);
    expect(g).not.toContain("opens soon");
  });

  it("off: says connecting opens soon and gives nothing to connect with", () => {
    const g = skillGuide(false);
    expect(g).toContain("It opens soon");
    expect(g).not.toContain(MCP_ADDRESS);
    expect(g).not.toContain("mcp add");
    for (const t of TOOLS) expect(g).not.toContain(t);
  });

  it("links only to Bastah's own open pages and Claude's connectors page, with no long dash", () => {
    for (const on of [true, false]) {
      const g = skillGuide(on);
      expect(g).not.toMatch(/[\u2013\u2014]/);
      const links = [...g.matchAll(/https?:\/\/[^\s)`"]+/g)].map((m) => m[0].replace(/[.,:;]+$/, ""));
      expect(links.length).toBeGreaterThan(6);
      for (const l of links) {
        if (l === "https://claude.ai/customize/connectors" || l === MCP_ADDRESS) continue;
        const u = new URL(l);
        expect(u.origin).toBe(`https://${SITE_HOST}`);
        const name = u.pathname.slice(1);
        expect(name === "" || name === "llms.txt" || APP_PAGES.has(name) || (on && u.pathname === CLAUDE_PAGE), l).toBe(true);
      }
    }
  });

  it("is where the button's prompt and llms.txt point", () => {
    expect(AGENT_PROMPT.en).toContain(SKILL_ADDRESS);
    expect(AGENT_PROMPT.ar).toContain(SKILL_ADDRESS);
    expect(readFileSync("public/llms.txt", "utf8")).toContain("(https://bastah.co/SKILL.md)");
  });
});

describe("the address", () => {
  beforeEach(() => {
    setting.read.mockReset();
  });

  it("answers as markdown, by the switch", async () => {
    for (const on of [true, false]) {
      setting.read.mockResolvedValue({ on });
      const r = await GET();
      expect([r.status, r.headers.get("content-type"), r.headers.get("cache-control")]).toEqual([200, "text/markdown; charset=utf-8", "public, max-age=300"]);
      expect(await r.text()).toBe(skillGuide(on));
    }
    expect(setting.read).toHaveBeenCalledWith("claude_connect");
  });

  it("the switch can't be read: the guide as when it is off, kept by no cache", async () => {
    setting.read.mockRejectedValue(new Error("no database"));
    const r = await GET();
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.text()).toBe(skillGuide(false));
  });

  it("goes past the store-link check as itself", async () => {
    const asked = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("not asked"));
    const r = await middleware(new NextRequest("https://bastah.co/SKILL.md"));
    expect([r.status, r.headers.get("x-middleware-next")]).toEqual([200, "1"]);
    expect(asked).not.toHaveBeenCalled();
    asked.mockRestore();
  });
});
