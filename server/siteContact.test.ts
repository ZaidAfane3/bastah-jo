/* The form on Bastah's own Contact page (app/api/site-contact, server/siteContact.ts): what the team is emailed, and that a
   visitor is never told "sent" when it was not. Resend and the database are stand-ins: no email leaves the computer. */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const kept = vi.hoisted(() => ({ answers: new Map<string, { status: number; body: string }>(), support: null as null | Record<string, string>, sql: [] as string[] }));
vi.mock("./db", () => ({
  db: async () => ({
    query: async (sql: string, p: unknown[] = []) => {
      kept.sql.push(sql);
      if (sql.startsWith("SELECT status, body")) return { rows: kept.answers.has(String(p[0])) ? [kept.answers.get(String(p[0]))] : [] };
      if (sql.startsWith("INSERT INTO request_answers")) kept.answers.set(String(p[0]), { status: Number(p[1]), body: open(String(p[2])) });
      if (sql.includes("platform_settings")) return { rows: kept.support ? [{ value: kept.support }] : [] };
      return { rows: [] };
    },
  }),
}));
vi.mock("./resendPace", () => ({ resendTurn: async () => {} }));
import { POST } from "@/app/api/site-contact/route";
import { open } from "./crypto";

type Mail = { from: string; reply_to: string; to: string[]; subject: string; text: string; html: string; headers: Record<string, string> };
const mails: { body: Mail; key: string | null }[] = [];
const logs: string[] = [];
let resend: () => Promise<Response> = async () => new Response("{}");
let ip = 0;
let keys = 0;
let clock = Date.now();
const HOST = "localhost:3999";
const GOOD = { name: "Sara Test", email: "sara@example.test", message: "Hello,\nhow do I open a store?", lang: "en", website: "", took: 9000 };

/* each call is another visitor with another request, unless it says so */
async function send(body: unknown, o: { ip?: string; key?: string; origin?: string } = {}) {
  const req = new NextRequest(`http://${HOST}/api/site-contact`, {
    method: "POST",
    headers: { host: HOST, origin: o.origin ?? `http://${HOST}`, "content-type": "application/json", "x-forwarded-for": o.ip ?? `10.77.${Math.floor(++ip / 250)}.${ip % 250}`, "x-request-key": o.key ?? `key-${++keys}-abcdef` },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const r = await POST(req);
  return { status: r.status, body: (await r.json()) as { result: string; fields?: string[] } };
}

beforeEach(() => {
  /* an hour and more later: the last test's messages no longer count */
  vi.useFakeTimers({ toFake: ["Date"], now: (clock += 3 * 3600_000) });
  mails.length = 0;
  logs.length = 0;
  kept.answers.clear();
  kept.sql.length = 0;
  kept.support = null;
  resend = async () => new Response("{}");
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("EMAIL_FROM", "Bastah <noreply@bastah.co>");
  vi.stubGlobal("fetch", async (_url: string, o: { body: string; headers: Record<string, string> }) => {
    mails.push({ body: JSON.parse(o.body), key: o.headers["Idempotency-Key"] ?? null });
    return resend();
  });
  vi.spyOn(console, "error").mockImplementation((...a) => void logs.push(a.map(String).join(" ")));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a visitor's message", () => {
  it("reaches the support address staff set in Diwan, and a reply goes to the visitor", async () => {
    kept.support = { phone: "", whatsapp: "", email: "team@example.test" };
    expect(await send({ ...GOOD, email: " Sara@Example.test " })).toEqual({ status: 200, body: { result: "ok" } });
    expect(mails).toHaveLength(1);
    expect(mails[0].body).toMatchObject({ from: "Bastah <noreply@bastah.co>", to: ["team@example.test"], reply_to: "sara@example.test", subject: "New message from Bastah's website" });
    for (const part of ["Sara Test", "sara@example.test", "Hello,\nhow do I open a store?"]) {
      expect(mails[0].body.text).toContain(part);
      expect(mails[0].body.html).toContain(part);
    }
  });

  it.each([null, { phone: "", whatsapp: "", email: "" }])("goes to hello@bastah.co when Diwan has no address (%j)", async (support) => {
    kept.support = support;
    expect((await send(GOOD)).status).toBe(200);
    expect(mails[0].body.to).toEqual(["hello@bastah.co"]);
  });

  it("in Arabic: the email is in Arabic, right to left, with his words as written", async () => {
    expect((await send({ ...GOOD, name: "سارة", message: "مرحبًا 👋\nكيف أفتح متجرًا؟", lang: "ar" })).status).toBe(200);
    expect(mails[0].body.subject).toBe("رسالة جديدة من موقع بسطة");
    expect(mails[0].body.html).toContain('dir="rtl"');
    expect(mails[0].body.html).toContain("مرحبًا 👋\nكيف أفتح متجرًا؟");
  });

  it("the name has its capitals however it was typed; the message and the subject stay as they are", async () => {
    for (const name of ["sara AL-MASRI", "SARA al-masri"]) await send({ ...GOOD, name, message: "hello, i am sara AL-MASRI" }, { key: `typed-${name.length}` });
    for (const m of mails) {
      expect(m.body.text).toContain("Name: Sara Al-Masri\n");
      expect(m.body.html).toContain(">Sara Al-Masri</td>");
      expect(m.body.text).toContain("hello, i am sara AL-MASRI");
      expect(m.body.subject).toBe("New message from Bastah's website");
    }
    expect(mails.length).toBeGreaterThan(0);
  });

  it("the longest message of Arabic letters and emoji still fits", async () => {
    for (const message of ["ب".repeat(1500), "👋".repeat(750)]) {
      expect((await send({ ...GOOD, name: "س".repeat(80), message })).status).toBe(200);
      expect(mails[mails.length - 1].body.text).toContain(message);
    }
  });

  it("nothing of it is kept in the database or logged", async () => {
    await send(GOOD);
    expect(kept.sql.filter((s) => /INSERT|UPDATE/.test(s)).every((s) => s.startsWith("INSERT INTO request_answers"))).toBe(true);
    expect([...kept.answers.values()]).toEqual([{ status: 200, body: '{"result":"ok"}' }]);
    resend = async () => new Response("{}", { status: 500 });
    await send(GOOD);
    expect(logs).toHaveLength(1);
    expect(logs.join()).not.toMatch(/Sara|sara@|open a store/);
  });
});

describe("what is refused", () => {
  it.each([
    [{ ...GOOD, name: "  " }, ["name"]],
    [{ ...GOOD, email: "" }, ["email"]],
    [{ ...GOOD, email: "sara@example" }, ["email"]],
    [{ ...GOOD, email: `${"a".repeat(130)}@example.test` }, ["email"]],
    [{ ...GOOD, message: "\n \u200b" }, ["message"]],
    [{}, ["name", "email", "message"]],
    [{ ...GOOD, name: 5, message: ["x"] }, ["name", "message"]],
  ])("%j", async (body, fields) => {
    expect(await send(body)).toEqual({ status: 400, body: { result: "invalid", fields } });
    expect(mails).toHaveLength(0);
  });

  it("not JSON, too big, or from another site", async () => {
    expect((await send("{")).body.result).toBe("invalid");
    expect((await send({ ...GOOD, message: "x".repeat(7000) })).status).toBe(413);
    expect((await send(GOOD, { origin: "https://evil.example" })).status).toBe(403);
    expect(mails).toHaveLength(0);
  });

  it("a script (the hidden box filled, or sent at once) is answered as sent, and nothing goes", async () => {
    for (const body of [{ ...GOOD, website: "http://spam.example" }, { ...GOOD, took: 200 }, { ...GOOD, took: undefined }]) expect(await send(body)).toEqual({ status: 200, body: { result: "ok" } });
    expect(mails).toHaveLength(0);
  });

  it.each(["sara@example.test\r\nBcc: all@example.test", "sara@example.test, all@example.test", "Sara <sara@example.test>", "sara@example.test\u0000"])("an address that adds to the email's headers: %j", async (email) => {
    expect((await send({ ...GOOD, email })).body).toEqual({ result: "invalid", fields: ["email"] });
    expect(mails).toHaveLength(0);
  });
});

it("line breaks in the name and HTML in either box stay plain text", async () => {
  await send({ ...GOOD, name: 'Sara\r\nBcc: all@example.test "x" & <b>', message: '<img src=x onerror=alert(1)> <a href="https://evil.example">press</a> &amp;' });
  const m = mails[0].body;
  expect(m.subject).toBe("New message from Bastah's website");
  expect(Object.keys(m.headers)).toEqual(["X-Entity-Ref-ID"]);
  expect(m.reply_to).toBe("sara@example.test");
  expect(m.to).toEqual(["hello@bastah.co"]);
  expect(m.html).toContain("Sara Bcc: all@example.test &quot;X&quot; &amp; B<");
  expect(m.html).not.toMatch(/<img src=x|<a href="https:\/\/evil|<b>/);
  expect(m.html).toContain("&amp;amp;");
});

describe("never said to be sent when it was not", () => {
  it.each([["refused", async () => new Response("{}", { status: 422 })], ["too many", async () => new Response("{}", { status: 429 })], ["no answer", async () => Promise.reject(new Error("timed out"))]] as [string, typeof resend][])("Resend: %s", async (_what, answer) => {
    resend = answer;
    expect(await send(GOOD)).toEqual({ status: 503, body: { result: "not-sent" } });
    expect(kept.answers.size).toBe(0);
  });

  it("email is off", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await send(GOOD)).toEqual({ status: 503, body: { result: "not-sent" } });
    expect(mails).toHaveLength(0);
  });

  it("sent again after that, it goes, under the same key at Resend, so the team gets it once", async () => {
    resend = async () => Promise.reject(new Error("timed out"));
    await send(GOOD, { key: "same-key-1" });
    resend = async () => new Response("{}");
    expect((await send(GOOD, { key: "same-key-1" })).body.result).toBe("ok");
    expect(mails).toHaveLength(2);
    expect(mails[0].key).toMatch(/^site-contact:[0-9a-f]{64}$/);
    expect(mails[1].key).toBe(mails[0].key);
    /* other words, or another visitor's same words, are another message */
    await send({ ...GOOD, message: "Another" }, { key: "same-key-1" });
    await send(GOOD);
    expect(new Set(mails.map((m) => m.key)).size).toBe(3);
  });
});

it("two presses at the same moment, or the same request again later: one email, and both hear it was sent", async () => {
  const two = await Promise.all([send(GOOD, { key: "press-key-1" }), send(GOOD, { key: "press-key-1" })]);
  expect([...two, await send(GOOD, { key: "press-key-1" })].map((r) => r.body.result)).toEqual(["ok", "ok", "ok"]);
  expect(mails).toHaveLength(1);
});

describe("limits", () => {
  it("5 messages an hour from one visitor; refused ones and ones not sent don't count", async () => {
    const at = { ip: "10.9.9.9" };
    await send({ ...GOOD, name: "" }, at);
    resend = async () => new Response("{}", { status: 500 });
    await send(GOOD, at);
    resend = async () => new Response("{}");
    mails.length = 0;
    for (let i = 0; i < 5; i++) expect((await send(GOOD, at)).status).toBe(200);
    expect(await send(GOOD, at)).toEqual({ status: 429, body: { result: "slow-down" } });
    expect(mails).toHaveLength(5);
    expect((await send(GOOD)).status).toBe(200);
  });

  it("30 an hour from everyone together, also when they come at once", async () => {
    const all = await Promise.all(Array.from({ length: 40 }, () => send(GOOD)));
    expect(all.filter((r) => r.status === 200)).toHaveLength(30);
    expect(all.filter((r) => r.status === 429)).toHaveLength(10);
    expect(mails).toHaveLength(30);
  });
});
