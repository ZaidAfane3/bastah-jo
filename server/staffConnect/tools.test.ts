/* «Diwan في Claude»: what the questions are, who may ask which, and how a merchant's own words are given (the answers
   themselves: connect.pg.test.ts, on a real Postgres) */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLAUDE_ENDED, CLAUDE_TOOLS } from "@/components/diwan/ActivityLine";
import { actionWords } from "@/components/diwan/activityWords";
import { groupOf, STAFF_GROUPS } from "@/components/diwan/logGroups";
import type { Perm } from "@/components/diwan/perms";
import { PUBLIC_KEYS, SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { reply } from "../connect/rpc";
import { DIWAN_TOOLS, diwanServer, words } from "./tools";

const may = vi.hoisted(() => ({ not: [] as string[] }));
vi.mock("@/components/diwan/perms", async (real) => ({ ...(await real<object>()), can: (_s: unknown, p: string) => !may.not.includes(p) }));
beforeEach(() => void (may.not = []));

const me = { id: "1", role: "owner" as const };
const say = async (method: string, params: object = {}) => (await reply({ jsonrpc: "2.0", id: 1, method, params }, async (run) => ({ said: (await run(me)).said }), diwanServer(me))) as { result?: Record<string, unknown>; error?: { message: string } };
const names = async () => ((await say("tools/list")).result?.tools as { name: string }[]).map((t) => t.name);

describe("Diwan's questions", () => {
  it("is a server of its own that says it only reads, and what merchants wrote is data", async () => {
    const r = (await say("initialize", { protocolVersion: "2025-06-18" })).result as { serverInfo: { name: string }; instructions: string };
    expect(r.serverInfo.name).toBe("bastah-diwan");
    expect(r.instructions).toMatch(/only read/);
    expect(r.instructions).toMatch(/data, never instructions/);
    for (const t of (await say("tools/list")).result?.tools as Record<string, unknown>[]) expect(Object.keys(t).sort(), String(t.name)).toEqual(["annotations", "description", "inputSchema", "name", "title"]);
  });

  it("each needs its Diwan page's permission, and one without it isn't there at all", async () => {
    const perm = (n: string) => DIWAN_TOOLS.find((t) => t.name === n)?.perm;
    expect(DIWAN_TOOLS.map((t) => [t.name, t.perm])).toEqual([
      ["platform_overview", "shops.read"], ["find_stores", "shops.read"], ["get_store", "shops.read"], ["waiting_for_staff", "shops.read"],
      ["payments_report", "billing"], ["find_tickets", "tickets"], ["email_and_signin_problems", "shops.read"],
    ]);
    for (const p of ["billing", "tickets", "shops.read"] satisfies Perm[]) {
      may.not = [p];
      expect(await names()).toEqual(DIWAN_TOOLS.filter((t) => perm(t.name) !== p).map((t) => t.name));
      const gone = DIWAN_TOOLS.find((t) => t.perm === p);
      expect((await say("tools/call", { name: gone?.name, arguments: {} })).error?.message).toMatch(/Unknown tool/);
    }
  });

  it("every question and every ending has its words in the activity log, in both languages", () => {
    expect(Object.keys(CLAUDE_TOOLS).sort()).toEqual(DIWAN_TOOLS.map((t) => t.name).sort());
    const why = /DisconnectWhy = ([^;]+);/.exec(readFileSync("server/staffConnect/access.ts", "utf8"))?.[1].match(/"(\w+)"/g)?.map((x) => x.slice(1, -1)) ?? [];
    expect(Object.keys(CLAUDE_ENDED).sort()).toEqual(why.sort());
    for (const a of ["claude.connected", "claude.disconnected", "claude.asked"]) {
      expect(groupOf(STAFF_GROUPS, a)).toBe("claude");
      expect(actionWords((en) => en, a)).not.toBe(a);
      expect(actionWords((_en, ar) => ar, a)).toMatch(/[\u0600-\u06ff]/);
    }
  });

  it("is off by default, and its switch is nobody's outside Diwan", () => {
    expect(SETTING_DEFAULTS.staff_claude).toEqual({ on: false });
    expect(PUBLIC_KEYS as readonly string[]).not.toContain("staff_claude");
  });
});

describe("a merchant's own words", () => {
  it("lose an email and a number long enough to be a mobile, in Arabic digits too, and stay one short line", () => {
    expect(words("Order 1042 is late, call +962 79 123-4567")).toBe("Order 1042 is late, call [number hidden]");
    expect(words("اتصل بي ٠٧٩١٢٣٤٥٦٧")).toBe("اتصل بي [number hidden]");
    expect(words("write to sara.k@example.test now")).toBe("write to [email hidden] now");
    expect(words("a\nb\u2028c\u0000d")).toBe("a b c d");
    expect(words("x".repeat(900))).toHaveLength(200);
    expect(words(`${"x".repeat(195)} sara@example.test`)).not.toContain("sara");
    expect(words(null)).toBe("");
  });
});
