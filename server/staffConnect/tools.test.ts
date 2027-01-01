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

  it("lose a number however it is written, in every kind of digits", () => {
    const n = ["079/123/4567", "079_123_4567", "079,123,4567", "079•123•4567", "079 | 123 | 4567", "079*123*4567", "0:7:9:1:2:3:4:5:6:7", "+962/79/123/4567", "00962,79,1234567", "79/123/4567", "9627/9123/4567", "(079) 123-4567", "079–123–4567", "07️⃣9️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣", "٠٧٩/١٢٣/٤٥٦٧", "۰۷۹_۱۲۳_۴۵۶۷", "٠٧٩،١٢٣،٤٥٦٧", "079ـ123ـ4567", "０７９１２３４５６７", "０７９／１２３／４５６７", "𝟎𝟕𝟗𝟏𝟐𝟑𝟒𝟓𝟔𝟕", "०७९/१२३/४५६७", "079\u200b123\u200d4567", "079\u{E0041}123\u{E0020}4567"];
    for (const x of n) for (const [a, b] of [["call ", " now"], ["اتصل بي ", " الآن"], ["Order 1042, ", ""]]) {
      const out = words(a + x + b);
      expect(out, x).toContain("[number hidden]");
      expect(out.replace("1042", ""), x).not.toMatch(/\p{N}/u);
    }
  });

  it("lose an email however it is written", () => {
    for (const x of ["ali@gmail.com", "ali @ gmail.com", "ali@ gmail.com", "ali  @  mail.co.jo", "ali＠gmail.com", "ali﹫gmail.com", "ali[at]gmail.com", "ali (at) gmail.com", "ali [AT] gmail [dot] com", "ali{at}gmail.com", "ali\u200b@\u200bgmail.com", "a\u{E0061}li@gmail.com", "علي@بسطة.co"]) for (const [a, b] of [["write to ", " now"], ["راسلني على ", " الآن"]]) {
      const out = words(a + x + b);
      expect(out, x).toContain("[email hidden]");
      expect(out, x).not.toMatch(/ali|gmail|علي/);
    }
    for (const x of ["Sale @ Amman", "خصم @ عمان. شكرا", "5 @ 2 JOD"]) expect(words(x)).toBe(x);
  });

  it("keep their dates, hours, prices and order numbers, and read as they did", () => {
    for (const x of ["Paid on 12/30/2026", "12/30/2026 and 1/2/2027", "Open 10:00 - 22:30", "Open 10:00-22:30", "مفتوح من ١٠:٠٠ إلى ٢٢:٣٠", "من 12/12/2026 10:30", "Total 1,250.500 JOD", "1,250,000 JOD", "المجموع ١٬٢٥٠٫٥٠٠ دينار", "Orders 1042, 1043, 1044", "Orders #1042/#1043", "Orders 1042,1043", "12,500/13,000 JOD", "الطلبات 998، 1002، 1010", "Order 123456", "50% - 30% - 20% - 10%", "عطور 🌹 ليان", "مَتجَر ليان", "Nour’s Candles ❤"]) expect(words(x), x).toBe(x);
    /* joined emoji and half-spaces only come apart, or together */
    expect(words("👩‍👧 خانه‌ها")).toBe("👩👧 خانهها");
    expect(words("Hi\u{E0049}\u{E0067}\u{E006E}\u{E006F}\u{E0072}\u{E0065} there\u{E0101}")).toBe("Hi there");
    expect(words(`${"x".repeat(199)}🌹`)).toBe("x".repeat(199));
  });

  it("are read in no time, however they were made to be slow", () => {
    const t = performance.now();
    for (const x of ["0/", "0     ", "a@", "a.", "@ ", "[at]", "1,", "1042/", "a @ b.", "٠_", "-", "+", "\u0640"]) words(x.repeat(3000));
    expect(performance.now() - t).toBeLessThan(500);
  });
});
